import { PeerLinkError, type PeerChannel, type PeerLink, type PeerRoom } from '../../src/application/ports/PeerLink';
import type { Ticker } from '../../src/application/services/ticker';

/** One end of a pair of channels joined inside the test. */
export interface TestChannel extends PeerChannel {
  /** Everything this end has sent, as it went over the "wire". */
  sent: unknown[];
  /** Ends the connection as a lost network would: the other end is told, nobody called close(). */
  drop(): void;
}

/**
 * Two connected channels. A message is delivered at once, after a trip through
 * JSON, so anything that would not survive a real connection is lost here too.
 */
export function channelPair(): [TestChannel, TestChannel] {
  const make = () => ({ messages: new Set<(message: unknown) => void>(), closes: new Set<() => void>(), sent: [] as unknown[], open: true });
  const ends = [make(), make()] as const;

  const channel = (mine: 0 | 1): TestChannel => {
    const me = ends[mine];
    const other = ends[mine === 0 ? 1 : 0];
    const end = (tellMe: boolean): void => {
      if (!me.open) return;
      me.open = false;
      other.open = false;
      for (const listener of [...other.closes]) listener();
      if (tellMe) for (const listener of [...me.closes]) listener();
    };
    return {
      sent: me.sent,
      send(message) {
        if (!me.open) return;
        const wire = JSON.parse(JSON.stringify(message)) as unknown;
        me.sent.push(wire);
        for (const listener of [...other.messages]) listener(wire);
      },
      onMessage(listener) {
        me.messages.add(listener);
        return () => me.messages.delete(listener);
      },
      onClose(listener) {
        me.closes.add(listener);
        return () => me.closes.delete(listener);
      },
      close: () => end(false),
      drop: () => end(true),
    };
  };
  return [channel(0), channel(1)];
}

export interface MemoryLink extends PeerLink {
  /** Codes of the rooms that are open. */
  rooms(): string[];
  /** The host's end of every connection made so far. */
  hostChannels: TestChannel[];
}

/** Rooms that exist only inside the test process. */
export function memoryLink(): MemoryLink {
  const rooms = new Map<string, Set<(channel: PeerChannel) => void>>();
  const hostChannels: TestChannel[] = [];
  return {
    hostChannels,
    rooms: () => [...rooms.keys()],
    host(code) {
      if (rooms.has(code)) return Promise.reject(new PeerLinkError('codeTaken'));
      const listeners = new Set<(channel: PeerChannel) => void>();
      rooms.set(code, listeners);
      const room: PeerRoom = {
        onGuest(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        close: () => void rooms.delete(code),
      };
      return Promise.resolve(room);
    },
    join(code) {
      const listeners = rooms.get(code);
      if (!listeners) return Promise.reject(new PeerLinkError('roomNotFound'));
      const [hostEnd, guestEnd] = channelPair();
      hostChannels.push(hostEnd);
      for (const listener of [...listeners]) listener(hostEnd);
      return Promise.resolve(guestEnd);
    },
  };
}

/** A clock the test moves by hand, without React. */
export function handTicker(): { ticker: Ticker; advance(ms: number, stepMs?: number): void } {
  const listeners = new Set<(elapsedMs: number) => void>();
  return {
    ticker: (onTick) => {
      listeners.add(onTick);
      return () => listeners.delete(onTick);
    },
    advance(ms, stepMs = 50) {
      for (let left = ms; left > 0; left -= stepMs) {
        for (const listener of [...listeners]) listener(Math.min(stepMs, left));
      }
    },
  };
}
