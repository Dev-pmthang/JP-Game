import type { SideId } from '../battle/side';
import type { HitInfo } from '../battle/types';
import { tierOf } from '../character/moveTier';
import { ELEMENTS, type ElementType } from '../schemas/character';

/** Every sound effect the game can ask for. */
export const SOUND_CUES = [
  'select',
  'correct',
  'wrong',
  'swing',
  'hit',
  'skill',
  'skillHit',
  'ultimateCharge',
  'ultimateHit',
  'finisherCharge',
  'finisherHit',
  'victory',
  'defeat',
] as const;
export type SoundCue = (typeof SOUND_CUES)[number];

/** What a blow sounds like it is made of. The names are those of the elements. */
export type SoundColour = ElementType;

export interface PlannedSound {
  cue: SoundCue;
  /** When to play it, in ms from now. */
  atMs: number;
  colour: SoundColour;
  /** For sounds that build up to something: how long they have, in ms. */
  lengthMs?: number;
}

const LAUNCH = { normal: 'swing', special: 'skill', ultimate: 'ultimateCharge', finisher: 'finisherCharge' } as const;
const IMPACT = { normal: 'hit', special: 'skillHit', ultimate: 'ultimateHit', finisher: 'finisherHit' } as const;

/** A build-up shorter than this cannot be heard as one, so it is left out. */
const SHORTEST_BUILD_UP_MS = 150;

const isColour = (name: string | undefined): name is SoundColour => (ELEMENTS as readonly string[]).includes(name ?? '');

/** The colour of a move's sound: the one it names in `sound`, otherwise its element. */
export function colourOf(hit: Pick<HitInfo, 'skill'>): SoundColour {
  const skill = hit.skill;
  if (!skill) return 'slash';
  return isColour(skill.sound) ? skill.sound : skill.element;
}

/**
 * The sounds of one blow, in the order they are heard: a chime for the answer
 * of the listener, the move setting off, and the blow landing when the stage
 * shows it landing. Nothing here decides anything: it only describes what the
 * battle has already decided.
 *
 * @param landsInMs how long the stage takes to show the blow landing.
 * @param listener whose answers are chimed; null when nobody is answering.
 */
export function soundsForHit(hit: HitInfo, landsInMs: number, listener: SideId | null = 'left'): PlannedSound[] {
  const colour = colourOf(hit);
  const tier = hit.skill ? tierOf(hit.skill) : 'normal';
  const lands = Math.max(0, landsInMs);
  const sounds: PlannedSound[] = [];

  if (listener) {
    if (hit.kind === 'attack' && hit.attacker === listener) sounds.push({ cue: 'correct', atMs: 0, colour });
    if (hit.kind === 'penalty' && hit.target === listener) sounds.push({ cue: 'wrong', atMs: 0, colour });
  }

  const launch = LAUNCH[tier];
  const buildsUp = tier === 'ultimate' || tier === 'finisher';
  if (!buildsUp) sounds.push({ cue: launch, atMs: 0, colour });
  else if (lands >= SHORTEST_BUILD_UP_MS) sounds.push({ cue: launch, atMs: 0, colour, lengthMs: lands });

  sounds.push({ cue: IMPACT[tier], atMs: lands, colour });
  return sounds;
}

/** The jingle at the end of a battle, from the listener's side. A draw has none. */
export function soundForResult(winner: SideId | null, listener: SideId = 'left'): SoundCue | null {
  if (winner === null) return null;
  return winner === listener ? 'victory' : 'defeat';
}
