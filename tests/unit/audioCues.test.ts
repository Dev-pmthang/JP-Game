import { describe, expect, it } from 'vitest';
import { colourOf, soundForResult, soundsForHit, SOUND_CUES } from '../../src/core/audio/cues';
import { hertz, MUSIC_TRACKS, stepSeconds, TRACKS } from '../../src/core/audio/tracks';
import type { HitInfo } from '../../src/core/battle/types';
import { SkillSchema, type Skill } from '../../src/core/schemas/character';

const skill = (trigger: Skill['trigger'], extra: Record<string, unknown> = {}): Skill =>
  SkillSchema.parse({ id: trigger, name: 'Move', element: 'fire', trigger, ...extra });
const hit = (extra: Partial<HitInfo> = {}): HitInfo => ({
  kind: 'attack',
  attacker: 'left',
  target: 'right',
  damage: 100,
  hpLost: 100,
  critical: false,
  combo: 1,
  skill: skill('normal'),
  targetHpBefore: 500,
  targetHp: 400,
  ko: false,
  ...extra,
});
const brief = (sounds: ReturnType<typeof soundsForHit>) => sounds.map((sound) => [sound.cue, sound.atMs]);

describe('the sounds of a blow', () => {
  it('chimes the right answer, swings at once and lands when the stage shows the blow landing', () => {
    expect(brief(soundsForHit(hit(), 565))).toEqual([['correct', 0], ['swing', 0], ['hit', 565]]);
  });

  it('gives each tier of move its own pair of sounds', () => {
    expect(brief(soundsForHit(hit({ skill: skill('critical') }), 565, null))).toEqual([['skill', 0], ['skillHit', 565]]);
    expect(brief(soundsForHit(hit({ skill: skill('ultimate') }), 1665, null))).toEqual([['ultimateCharge', 0], ['ultimateHit', 1665]]);
    expect(brief(soundsForHit(hit({ skill: skill('finisher'), ko: true }), 2400, null))).toEqual([['finisherCharge', 0], ['finisherHit', 2400]]);
  });

  it('lets a build-up last exactly until the blow lands', () => {
    const [charge] = soundsForHit(hit({ skill: skill('ultimate') }), 1665, null);
    expect(charge?.lengthMs).toBe(1665);
  });

  it('leaves the build-up out when the blow lands at once, as it does without a stage', () => {
    expect(brief(soundsForHit(hit({ skill: skill('ultimate') }), 0, null))).toEqual([['ultimateHit', 0]]);
    expect(brief(soundsForHit(hit({ skill: skill('finisher') }), 100, null))).toEqual([['finisherHit', 100]]);
  });

  it('buzzes when the listener is punished for a mistake, and stays quiet about the other side\'s answers', () => {
    const penalty = hit({ kind: 'penalty', attacker: 'right', target: 'left', combo: 0 });
    expect(brief(soundsForHit(penalty, 565))).toEqual([['wrong', 0], ['swing', 0], ['hit', 565]]);
    // The opponent of a two-player battle answered right: no chime for the listener.
    const theirs = hit({ attacker: 'right', target: 'left' });
    expect(brief(soundsForHit(theirs, 565))).toEqual([['swing', 0], ['hit', 565]]);
    // And from the other seat it is the listener's own.
    expect(brief(soundsForHit(theirs, 565, 'right'))[0]).toEqual(['correct', 0]);
  });

  it('never schedules a sound in the past', () => {
    expect(brief(soundsForHit(hit(), -50, null))).toEqual([['swing', 0], ['hit', 0]]);
  });

  it('colours the sound by the move\'s element, unless the move names another colour', () => {
    expect(colourOf(hit())).toBe('fire');
    expect(colourOf(hit({ skill: skill('normal', { sound: 'ice' }) }))).toBe('ice');
    // A name that is not a colour is ignored.
    expect(colourOf(hit({ skill: skill('normal', { sound: 'boom.mp3' }) }))).toBe('fire');
    expect(colourOf(hit({ skill: null }))).toBe('slash');
    expect(soundsForHit(hit({ skill: skill('critical', { element: 'lightning' }) }), 300, null).every((sound) => sound.colour === 'lightning')).toBe(true);
  });

  it('only uses sounds the player knows', () => {
    for (const trigger of ['normal', 'critical', 'combo', 'ultimate', 'finisher'] as const) {
      for (const sound of soundsForHit(hit({ skill: skill(trigger) }), 800)) expect(SOUND_CUES).toContain(sound.cue);
    }
  });
});

describe('the jingle at the end', () => {
  it('is a victory for the winner, a defeat for the loser, and nothing for a draw', () => {
    expect(soundForResult('left')).toBe('victory');
    expect(soundForResult('right')).toBe('defeat');
    expect(soundForResult('right', 'right')).toBe('victory');
    expect(soundForResult(null)).toBeNull();
  });
});

describe('the music', () => {
  it.each(MUSIC_TRACKS)('%s is a loop of whole bars with notes an instrument can play', (name) => {
    const track = TRACKS[name];
    expect(track.lead.length % 8).toBe(0);
    expect(track.lead.length).toBeGreaterThanOrEqual(32);
    expect(track.lead.length % Math.max(1, track.bass.length)).toBe(0);
    expect(track.lead.length % Math.max(1, track.drums.length)).toBe(0);
    expect((track.lead.length / 8) % track.pad.length).toBe(0);
    for (const note of [...track.lead, ...track.bass, ...track.pad.flat()]) {
      expect(Number.isInteger(note)).toBe(true);
      if (note !== 0) {
        expect(note).toBeGreaterThanOrEqual(33);
        expect(note).toBeLessThanOrEqual(88);
      }
    }
    expect(track.drums).toMatch(/^[ksh.]*$/);
    expect(track.lead.some((note) => note > 0)).toBe(true);
    expect(stepSeconds(track)).toBeCloseTo(30 / track.bpm);
  });

  it('gives the battle a faster tune with drums, and the menus a calm one without', () => {
    expect(TRACKS.battle.bpm).toBeGreaterThan(TRACKS.menu.bpm);
    expect(TRACKS.battle.drums).toContain('k');
    expect(TRACKS.menu.drums).toBe('');
  });

  it('tunes notes to concert pitch', () => {
    expect(hertz(69)).toBe(440);
    expect(hertz(81)).toBeCloseTo(880);
    expect(hertz(57)).toBeCloseTo(220);
  });
});
