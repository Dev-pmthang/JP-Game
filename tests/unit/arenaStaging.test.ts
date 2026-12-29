import { describe, expect, it } from 'vitest';
import type { HitInfo } from '../../src/core/battle/types';
import { CharacterVisualSchema, type CharacterVisual, type Skill } from '../../src/core/schemas/character';
import { CLIP_OF_TIER, stageMove } from '../../src/game/arena/moves';
import { planArena, RIGS } from '../../src/game/arena/plan';

const skill = (trigger: Skill['trigger']): Skill => ({ id: trigger, name: trigger, element: 'slash', effect: '', damageMultiplier: 1, trigger });
const hit = (trigger: Skill['trigger'] | null, attacker: HitInfo['attacker'] = 'left'): Pick<HitInfo, 'attacker' | 'skill'> => ({
  attacker,
  skill: trigger ? skill(trigger) : null,
});

describe('staging a blow on the arena', () => {
  it('takes the tier from the skill the battle names, and nothing else', () => {
    expect(stageMove(hit('normal'), false).tier).toBe(0);
    expect(stageMove(hit('combo'), false).tier).toBe(0);
    expect(stageMove(hit(null), false).tier).toBe(0);
    expect(stageMove(hit('critical'), false).tier).toBe(1);
    expect(stageMove(hit('ultimate'), false).tier).toBe(2);
    expect(stageMove(hit('finisher'), false).tier).toBe(3);
    expect(CLIP_OF_TIER).toEqual({ 0: 'Attack', 1: 'Attack2', 2: 'Critical', 3: 'Finish' });
  });

  it('seats the attacker on the side the battle gives', () => {
    expect(stageMove(hit('normal', 'left'), false).attacker).toBe(0);
    expect(stageMove(hit('normal', 'right'), false).attacker).toBe(1);
  });

  it('gives the big moves a cut-in and lands the finisher later than every other blow', () => {
    const [blow, special, ultimate, finisher] = (['normal', 'critical', 'ultimate', 'finisher'] as const).map((trigger) => stageMove(hit(trigger), false));
    expect([blow?.lead, special?.lead]).toEqual([0, 0]);
    expect(ultimate?.lead).toBeGreaterThan(0);
    expect(finisher?.lead).toBe(ultimate?.lead);
    expect([blow?.at, special?.at, ultimate?.at]).toEqual([0.565, 0.565, 0.565]);
    expect(finisher?.at).toBeGreaterThan(0.565);
  });

  it('lets the battle go on only after the blow has landed, and never after the staging is over', () => {
    for (const calm of [false, true]) {
      for (const trigger of ['normal', 'critical', 'ultimate', 'finisher'] as const) {
        const move = stageMove(hit(trigger), calm);
        const landsMs = (move.lead + move.at) * 1000;
        expect(move.doneMs, `${trigger} ${calm}`).toBeGreaterThan(landsMs);
        expect(move.doneMs, `${trigger} ${calm}`).toBeLessThanOrEqual(move.showMs);
      }
    }
  });

  it('fits inside the longest wait the battle allows for a staged move', () => {
    // The default of battle.stagedMoveDuration, in ms.
    for (const trigger of ['critical', 'ultimate', 'finisher'] as const) expect(stageMove(hit(trigger), false).doneMs).toBeLessThanOrEqual(4500);
  });

  it('with reduced motion has no cut-in and plays nothing above the ultimate\'s clip', () => {
    const calm = (['normal', 'critical', 'ultimate', 'finisher'] as const).map((trigger) => stageMove(hit(trigger), true));
    expect(calm.map((move) => move.tier)).toEqual([0, 1, 2, 2]);
    expect(calm.map((move) => move.lead)).toEqual([0, 0, 0, 0]);
    expect(calm.map((move) => move.at)).toEqual([0.565, 0.565, 0.565, 0.565]);
  });
});

describe('choosing the jointed arena', () => {
  const visual = (extra: Record<string, unknown>): CharacterVisual =>
    CharacterVisualSchema.parse({ palette: { primary: '#ff0000', secondary: '#00ff00', glow: '#0000ff' }, ...extra });
  const rig = (key: string) => ({ key, layers: `characters/${key}/layers.webp`, relief: `characters/${key}/relief.webp` });
  const momo = visual({ rig: rig('momo'), arenaLayers: 'backgrounds/shrine/' });
  const yuki = visual({ rig: rig('yuki'), arenaLayers: 'backgrounds/other' });

  it('knows a blade rig and a staff rig', () => {
    expect([...RIGS]).toEqual([['momo', 0], ['yuki', 1]]);
  });

  it('plans both fighters and uses the arena of the fighter on the left', () => {
    expect(planArena({ left: momo, right: yuki })).toEqual({
      layers: 'backgrounds/shrine',
      fighters: {
        left: { rig: 0, layers: 'characters/momo/layers.webp', relief: 'characters/momo/relief.webp' },
        right: { rig: 1, layers: 'characters/yuki/layers.webp', relief: 'characters/yuki/relief.webp' },
      },
    });
    expect(planArena({ left: yuki, right: momo })?.layers).toBe('backgrounds/other');
    expect(planArena({ left: visual({ rig: rig('momo') }), right: yuki })?.layers).toBe('backgrounds/other');
  });

  it('is not used when a fighter has no painting, an unknown rig, or there are no layers', () => {
    const plain = visual({});
    expect(planArena({ left: momo, right: plain })).toBeNull();
    expect(planArena({ left: plain, right: yuki })).toBeNull();
    expect(planArena({ left: momo, right: visual({ rig: rig('nobody'), arenaLayers: 'x' }) })).toBeNull();
    // A key that happens to be the name of something every object has is still unknown.
    expect(planArena({ left: momo, right: visual({ rig: rig('constructor'), arenaLayers: 'x' }) })).toBeNull();
    expect(planArena({ left: visual({ rig: rig('momo') }), right: visual({ rig: rig('yuki') }) })).toBeNull();
  });
});
