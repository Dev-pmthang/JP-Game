import { z } from 'zod';
import type { BattleResult, BattleSnapshot, HitInfo } from '../battle/types';

/** Both players must run the same protocol version. */
export const PROTOCOL_VERSION = 1;

/** What the stage needs to draw the other machine's battle. */
export type StageCue = { type: 'answerResolved'; resolution: { hit: HitInfo } } | { type: 'battleEnded'; result: Pick<BattleResult, 'winner' | 'reason'> };

export type RejectReason = 'version' | 'character' | 'busy';

// ── Guest → host ──────────────────────────────────────────────────────────
// Checked field by field: the host must never act on a malformed command.
const GuestMessageSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('hello'), v: z.number().int(), characterId: z.string().min(1).max(100) }),
  z.object({ t: z.literal('ready') }),
  z.object({ t: z.literal('ping') }),
  z.object({ t: z.literal('answer'), round: z.number().int().positive(), answerId: z.enum(['A', 'B', 'C', 'D']) }),
  z.object({ t: z.literal('continue'), round: z.number().int().positive() }),
]);
export type GuestMessage = z.infer<typeof GuestMessageSchema>;

export function readGuestMessage(value: unknown): GuestMessage | null {
  const parsed = GuestMessageSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

// ── Host → guest ──────────────────────────────────────────────────────────
// Every snapshot is already mirrored and stripped of secrets for the guest.
export type HostMessage =
  | { t: 'start'; v: number; hostCharacterId: string; guestCharacterId: string; showExplanations: boolean; snapshot: BattleSnapshot }
  | { t: 'reject'; reason: RejectReason }
  | { t: 'state'; snapshot: BattleSnapshot }
  | { t: 'cue'; cue: StageCue }
  /** Sent regularly by both sides, so that silence means the other machine is gone. */
  | { t: 'ping' };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const looksLikeSnapshot = (value: unknown): value is BattleSnapshot =>
  isRecord(value) && typeof value.state === 'string' && typeof value.round === 'number' && isRecord(value.sides) && isRecord(value.roundResolutions);

/**
 * The guest trusts the host with the rules, so this checks the shape of a
 * message, not every field of the battle inside it.
 */
export function readHostMessage(value: unknown): HostMessage | null {
  if (!isRecord(value)) return null;
  switch (value.t) {
    case 'start':
      return typeof value.v === 'number' &&
        typeof value.hostCharacterId === 'string' &&
        typeof value.guestCharacterId === 'string' &&
        typeof value.showExplanations === 'boolean' &&
        looksLikeSnapshot(value.snapshot)
        ? (value as HostMessage)
        : null;
    case 'reject':
      return value.reason === 'version' || value.reason === 'character' || value.reason === 'busy' ? (value as HostMessage) : null;
    case 'state':
      return looksLikeSnapshot(value.snapshot) ? (value as HostMessage) : null;
    case 'ping':
      return { t: 'ping' };
    case 'cue':
      return isRecord(value.cue) && (value.cue.type === 'answerResolved' || value.cue.type === 'battleEnded') ? (value as HostMessage) : null;
    default:
      return null;
  }
}
