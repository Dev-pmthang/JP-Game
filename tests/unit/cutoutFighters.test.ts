import { describe, expect, it } from 'vitest';
import { groupFighters } from '../../src/core/character/groups';
import { CharacterSchema, CharacterVisualSchema, type Character } from '../../src/core/schemas/character';
import { planArena } from '../../src/game/arena/plan';

const palette = { primary: '#ff0000', secondary: '#00ff00', glow: '#0000ff' };
const cutout = { way: 'shot', foot: 320, facing: 'left', shape: 'rain', bit: 'star', colours: ['#6a35c9', '#ffdf8f'] };
const piece = (extra: Record<string, unknown> = {}) => ({
  palette,
  arenaLayers: 'backgrounds/shrine/',
  rig: { key: 'cutout', layers: 'a/full.webp', relief: 'a/relief.webp', cutout, ...extra },
});

describe('a fighter painted in one piece', () => {
  it('is described in data: how it stands, how it fights and what its moves look like', () => {
    const visual = CharacterVisualSchema.parse(piece());
    expect(visual.rig?.cutout).toEqual(cutout);
  });

  it('is refused without its description, or with one the arena cannot draw', () => {
    expect(CharacterVisualSchema.safeParse(piece({ cutout: undefined })).success).toBe(false);
    for (const wrong of [{ way: 'kick' }, { shape: 'spiral' }, { bit: 'confetti' }, { facing: 'up' }, { foot: -1 }, { colours: ['red', 'blue'] }, { colours: ['#ffffff'] }]) {
      expect(CharacterVisualSchema.safeParse(piece({ cutout: { ...cutout, ...wrong } })).success, JSON.stringify(wrong)).toBe(false);
    }
  });

  it('does not ask a jointed rig for that description', () => {
    const jointed = { palette, rig: { key: 'momo', layers: 'm/layers.webp', relief: 'm/relief.webp' } };
    expect(CharacterVisualSchema.safeParse(jointed).success).toBe(true);
  });

  it('is planned for the arena with the movements of the rig that fights the same way', () => {
    const thrower = CharacterVisualSchema.parse(piece());
    const striker = CharacterVisualSchema.parse(piece({ cutout: { ...cutout, way: 'slash' } }));
    const plan = planArena({ left: thrower, right: striker });
    expect(plan?.layers).toBe('backgrounds/shrine');
    expect(plan?.fighters.left).toEqual({ rig: 1, layers: 'a/full.webp', relief: 'a/relief.webp', cutout });
    expect(plan?.fighters.right.rig).toBe(0);
    expect(plan?.fighters.right.cutout?.way).toBe('slash');
  });

  it('stands with a jointed fighter, and leaves that one as it was', () => {
    const jointed = CharacterVisualSchema.parse({ palette, rig: { key: 'yuki', layers: 'y/layers.webp', relief: 'y/relief.webp' } });
    const plan = planArena({ left: CharacterVisualSchema.parse(piece()), right: jointed });
    expect(plan?.fighters.right).toEqual({ rig: 1, layers: 'y/layers.webp', relief: 'y/relief.webp' });
  });

  it('cannot be planned from a rig the arena does not know', () => {
    const unknown = CharacterVisualSchema.parse({ palette, arenaLayers: 'x', rig: { key: 'robot', layers: 'r.webp', relief: 'r2.webp' } });
    expect(planArena({ left: unknown, right: unknown })).toBeNull();
  });

  it('keeps the paintings of its moves, with the ultimate centred unless told otherwise', () => {
    const visual = CharacterVisualSchema.parse({ ...piece(), cutIns: { skill: 'a/skill.webp', ultimate: 'a/ultimate.webp' } });
    expect(visual.cutIns).toEqual({ skill: 'a/skill.webp', ultimate: 'a/ultimate.webp', ultimateFocus: 50 });
    expect(CharacterVisualSchema.safeParse({ ...piece(), cutIns: { ultimateFocus: 120 } }).success).toBe(false);
  });
});

describe('grouping fighters', () => {
  const fighter = (id: string, group?: Record<string, string>): Character =>
    CharacterSchema.parse({
      schemaVersion: 1,
      id,
      name: id,
      level: 'N5',
      group,
      questionSetIds: ['pack'],
      skills: [{ id: 'hit', name: 'Hit', element: 'slash' }],
      visual: { palette },
    });

  it('keeps the order in which groups and fighters first appear', () => {
    const garden = { vi: 'Vườn', en: 'Garden' };
    const harbour = { vi: 'Bến', en: 'Harbour' };
    const groups = groupFighters([fighter('a', garden), fighter('b', harbour), fighter('c', garden), fighter('d')]);
    expect(groups.map((group) => group.fighters.map((one) => one.id))).toEqual([['a', 'c'], ['b'], ['d']]);
    expect(groups.map((group) => group.name)).toEqual([garden, harbour, undefined]);
  });

  it('returns nothing for no fighters', () => {
    expect(groupFighters([])).toEqual([]);
  });
});
