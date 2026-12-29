import type { Rng } from '../util/rng';

/** Letters and digits that are not mistaken for one another when read aloud or typed (no 0/O, 1/I/L). */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

export function makeRoomCode(rng: Rng): string {
  let code = '';
  for (let index = 0; index < ROOM_CODE_LENGTH; index++) {
    code += ALPHABET[Math.floor(rng() * ALPHABET.length) % ALPHABET.length];
  }
  return code;
}

/** What the player typed, as a room code: upper case, without spaces or dashes. Null if it cannot be one. */
export function readRoomCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, '');
  return code.length === ROOM_CODE_LENGTH && [...code].every((letter) => ALPHABET.includes(letter)) ? code : null;
}
