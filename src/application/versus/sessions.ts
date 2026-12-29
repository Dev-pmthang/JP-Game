import type { BattleManager } from '../../core/battle/BattleManager';
import { isTerminal } from '../../core/battle/stateMachine';
import type { BattleEvent, BattleResult, BattleSnapshot } from '../../core/battle/types';
import type { AnswerId } from '../../core/schemas/question';
import { Emitter } from '../../core/util/emitter';
import { mirrorHit, mirrorSnapshot, withoutSecrets } from '../../core/versus/mirror';
import { PROTOCOL_VERSION, readGuestMessage, readHostMessage, type HostMessage, type RejectReason, type StageCue } from '../../core/versus/protocol';
import type { PeerChannel } from '../ports/PeerLink';
import type { Ticker } from '../services/ticker';

/** How long the ending stays on the stage before the results screen. */
export const VERSUS_RESULT_DELAY_MS = 2000;
/** How often the host sends the clocks to the guest. Events are sent at once. */
export const STATE_INTERVAL_MS = 100;
/** Each side says it is still there this often… */
export const PING_INTERVAL_MS = 1000;
/** …and a side that has been silent for this long is taken to be gone. A closed window does not always announce itself. */
export const SILENCE_LIMIT_MS = 8000;

export type VersusStatus =
  /** Connected; waiting until both arenas are ready. */
  | 'waiting'
  | 'running'
  | 'finished'
  /** The other player left, or the connection was lost, before the battle ended. */
  | 'disconnected';

/**
 * One player's end of a two-player battle. Whichever machine it runs on, the
 * snapshot shows this player on the left.
 */
export interface VersusSession {
  getSnapshot(): BattleSnapshot;
  getStatus(): VersusStatus;
  /** Called whenever the snapshot or the status has changed. */
  subscribe(listener: () => void): () => void;
  /** Blows and the ending, for the stage. */
  onCue(listener: (cue: StageCue) => void): () => void;
  /** Called once, a moment after the battle ends with a result. */
  onFinished(listener: (result: BattleResult) => void): () => void;
  /** This player's arena is ready (or has failed and is being done without). */
  stageReady(): void;
  answer(answerId: AnswerId): void;
  /** This player has read the feedback. The battle moves on when both have, or when its time is up. */
  continue(): void;
  /** The stage has finished drawing a blow. */
  animationComplete(): void;
  /** Ends this player's part and closes the connection. */
  leave(): void;
}

abstract class SessionBase {
  protected status: VersusStatus = 'waiting';
  protected readonly changes = new Emitter<undefined>();
  protected readonly cues = new Emitter<StageCue>();
  protected readonly finishes = new Emitter<BattleResult>();
  protected readonly cleanups: (() => void)[] = [];
  private sinceEnd = 0;
  private reported = false;
  private left = false;
  private sincePing = 0;
  private sinceHeard = 0;

  constructor(
    protected readonly channel: PeerChannel,
    ticker: Ticker,
  ) {
    this.cleanups.push(
      channel.onClose(() => this.lost()),
      channel.onMessage(() => {
        this.sinceHeard = 0;
      }),
      ticker((elapsedMs) => {
        if (this.status === 'disconnected' || this.left) return;
        // After a stall (a sleeping tab), messages that were waiting must get their chance first.
        const step = Math.min(elapsedMs, PING_INTERVAL_MS);
        this.sincePing += step;
        this.sinceHeard += step;
        if (this.sincePing >= PING_INTERVAL_MS) {
          this.sincePing = 0;
          this.channel.send({ t: 'ping' });
        }
        if (this.sinceHeard >= SILENCE_LIMIT_MS) {
          this.lost();
          this.channel.close();
        }
      }),
    );
  }

  private lost(): void {
    // A connection that ends after the result is in is the normal end of a battle.
    if (this.left || this.status === 'disconnected' || this.getSnapshot().result) return;
    this.onDisconnected();
    this.status = 'disconnected';
    this.changes.emit(undefined);
  }

  abstract getSnapshot(): BattleSnapshot;
  protected abstract onDisconnected(): void;

  getStatus(): VersusStatus {
    return this.status;
  }
  subscribe(listener: () => void): () => void {
    return this.changes.on(listener);
  }
  onCue(listener: (cue: StageCue) => void): () => void {
    return this.cues.on(listener);
  }
  onFinished(listener: (result: BattleResult) => void): () => void {
    return this.finishes.on(listener);
  }

  /** Counts the pause between the ending and the results screen. */
  protected countTowardsResult(elapsedMs: number): void {
    const { result } = this.getSnapshot();
    if (!result || result.reason === 'cancelled' || this.reported) return;
    this.status = 'finished';
    this.sinceEnd += elapsedMs;
    if (this.sinceEnd >= VERSUS_RESULT_DELAY_MS) {
      this.reported = true;
      this.finishes.emit(result);
    }
  }

  leave(): void {
    if (this.left) return;
    this.left = true;
    for (const cleanup of this.cleanups.splice(0)) cleanup();
    this.channel.close();
  }
}

/**
 * The host's end. The battle runs here and nowhere else: the guest's answers
 * arrive as commands, and the guest is sent what it may see.
 */
export class HostSession extends SessionBase implements VersusSession {
  private readonly ready = { host: false, guest: false };
  private readonly continued = { host: 0, guest: 0 };
  private sinceState = 0;

  constructor(
    channel: PeerChannel,
    private readonly battle: BattleManager,
    private readonly ticker: Ticker,
  ) {
    super(channel, ticker);
    this.cleanups.push(
      channel.onMessage((raw) => this.receive(raw)),
      battle.on((event) => this.relay(event)),
    );
  }

  /** The first message to the guest: who fights, and the battle before it starts. */
  startMessage(hostCharacterId: string, guestCharacterId: string, showExplanations: boolean): HostMessage {
    return { t: 'start', v: PROTOCOL_VERSION, hostCharacterId, guestCharacterId, showExplanations, snapshot: this.guestView() };
  }

  getSnapshot(): BattleSnapshot {
    return this.battle.getSnapshot();
  }

  stageReady(): void {
    this.ready.host = true;
    this.startWhenReady();
  }

  answer(answerId: AnswerId): void {
    this.battle.submitAnswer('left', answerId);
  }

  continue(): void {
    this.continued.host = this.battle.getSnapshot().round;
    this.skipWhenBothContinued();
  }

  animationComplete(): void {
    this.battle.completeAnimation();
  }

  protected onDisconnected(): void {
    this.battle.cancel();
  }

  private guestView(): BattleSnapshot {
    return withoutSecrets(mirrorSnapshot(this.battle.getSnapshot()));
  }

  private sendState(): void {
    this.sinceState = 0;
    this.channel.send({ t: 'state', snapshot: this.guestView() } satisfies HostMessage);
  }

  private receive(raw: unknown): void {
    const message = readGuestMessage(raw);
    if (!message) return;
    const { round } = this.battle.getSnapshot();
    if (message.t === 'ready') {
      this.ready.guest = true;
      this.startWhenReady();
    } else if (message.t === 'answer') {
      // An answer that was on its way while the question changed must not count for the next one.
      if (message.round === round) this.battle.submitAnswer('right', message.answerId);
    } else if (message.t === 'continue') {
      if (message.round === round) {
        this.continued.guest = round;
        this.skipWhenBothContinued();
      }
    }
  }

  private skipWhenBothContinued(): void {
    const { round } = this.battle.getSnapshot();
    if (this.continued.host === round && this.continued.guest === round) this.battle.skipFeedback();
  }

  private startWhenReady(): void {
    if (!this.ready.host || !this.ready.guest || this.status !== 'waiting') return;
    this.status = 'running';
    this.cleanups.push(
      this.ticker((elapsedMs) => {
        this.battle.update(elapsedMs);
        this.countTowardsResult(elapsedMs);
        this.sinceState += elapsedMs;
        if (this.sinceState < STATE_INTERVAL_MS) return;
        if (isTerminal(this.battle.getSnapshot().state)) this.sinceState = 0;
        else this.sendState();
        this.changes.emit(undefined);
      }),
    );
    this.battle.start();
  }

  private relay(event: BattleEvent): void {
    if (event.type === 'answerResolved') {
      const { hit } = event.resolution;
      this.cues.emit({ type: 'answerResolved', resolution: { hit } });
      this.channel.send({ t: 'cue', cue: { type: 'answerResolved', resolution: { hit: mirrorHit(hit) } } } satisfies HostMessage);
    } else if (event.type === 'battleEnded') {
      const { winner, reason } = event.result;
      this.cues.emit({ type: 'battleEnded', result: { winner, reason } });
      const mirrored = winner === null ? null : winner === 'left' ? 'right' : 'left';
      this.channel.send({ t: 'cue', cue: { type: 'battleEnded', result: { winner: mirrored, reason } } } satisfies HostMessage);
    }
    this.sendState();
    this.changes.emit(undefined);
  }
}

/** The guest's end. It shows what the host sends and sends back this player's commands. */
export class GuestSession extends SessionBase implements VersusSession {
  private sincePublish = 0;

  constructor(
    channel: PeerChannel,
    private snapshot: BattleSnapshot,
    ticker: Ticker,
  ) {
    super(channel, ticker);
    this.cleanups.push(
      channel.onMessage((raw) => this.receive(raw)),
      ticker((elapsedMs) => {
        // Between two messages the question clock keeps moving on its own, so it does not stutter.
        if (this.snapshot.state === 'questionActive') {
          this.snapshot = { ...this.snapshot, questionRemainingMs: Math.max(0, this.snapshot.questionRemainingMs - elapsedMs) };
        }
        this.countTowardsResult(elapsedMs);
        this.sincePublish += elapsedMs;
        if (this.sincePublish >= STATE_INTERVAL_MS) {
          this.sincePublish = 0;
          this.changes.emit(undefined);
        }
      }),
    );
  }

  getSnapshot(): BattleSnapshot {
    return this.snapshot;
  }

  stageReady(): void {
    this.channel.send({ t: 'ready' });
  }

  answer(answerId: AnswerId): void {
    if (this.snapshot.state !== 'questionActive' || this.snapshot.roundResolutions.left) return;
    this.channel.send({ t: 'answer', round: this.snapshot.round, answerId });
  }

  continue(): void {
    this.channel.send({ t: 'continue', round: this.snapshot.round });
  }

  animationComplete(): void {
    // The host's clock decides when a blow is over.
  }

  protected onDisconnected(): void {
    // Nothing to stop: the battle was running on the other machine.
  }

  private receive(raw: unknown): void {
    const message = readHostMessage(raw);
    if (!message) return;
    if (message.t === 'state') {
      this.snapshot = message.snapshot;
      if (this.status === 'waiting' && message.snapshot.state !== 'idle') this.status = 'running';
      this.changes.emit(undefined);
    } else if (message.t === 'cue') {
      this.cues.emit(message.cue);
    }
  }
}

// ── Meeting ───────────────────────────────────────────────────────────────

export class VersusRejected extends Error {
  constructor(readonly reason: RejectReason | 'closed') {
    super(reason);
    this.name = 'VersusRejected';
  }
}

/** Host: waits for the guest to say which fighter they chose. Rejects if the connection closes first. */
export function awaitHello(channel: PeerChannel): Promise<{ version: number; characterId: string }> {
  return new Promise((resolve, reject) => {
    const stop = [
      channel.onMessage((raw) => {
        const message = readGuestMessage(raw);
        if (message?.t !== 'hello') return;
        for (const off of stop) off();
        resolve({ version: message.v, characterId: message.characterId });
      }),
      channel.onClose(() => {
        for (const off of stop) off();
        reject(new VersusRejected('closed'));
      }),
    ];
  });
}

/** Guest: announces its fighter and waits for the host to start the battle or turn it away. */
export function requestStart(channel: PeerChannel, characterId: string): Promise<Extract<HostMessage, { t: 'start' }>> {
  return new Promise((resolve, reject) => {
    const stop = [
      channel.onMessage((raw) => {
        const message = readHostMessage(raw);
        if (message?.t !== 'start' && message?.t !== 'reject') return;
        for (const off of stop) off();
        if (message.t === 'reject') reject(new VersusRejected(message.reason));
        else if (message.v !== PROTOCOL_VERSION) reject(new VersusRejected('version'));
        else resolve(message);
      }),
      channel.onClose(() => {
        for (const off of stop) off();
        reject(new VersusRejected('closed'));
      }),
    ];
    channel.send({ t: 'hello', v: PROTOCOL_VERSION, characterId });
  });
}
