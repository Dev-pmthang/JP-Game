import type { DataConnection, Peer } from 'peerjs';
import { PeerLinkError, type PeerChannel, type PeerLink, type PeerLinkErrorCode, type PeerRoom } from '../../application/ports/PeerLink';
import { Emitter } from '../../core/util/emitter';

/**
 * Two machines find each other through the public PeerJS matchmaking server
 * and then talk directly over WebRTC. Only the room's identifier goes to that
 * server; nothing of the battle does.
 */

/** Keeps this game's rooms apart from every other user of the public server. */
const ID_PREFIX = 'jqb1-room-';
/** How long joining may take before it is given up. */
export const JOIN_TIMEOUT_MS = 20_000;

const ERROR_CODES: Record<string, PeerLinkErrorCode> = {
  'peer-unavailable': 'roomNotFound',
  'unavailable-id': 'codeTaken',
  'browser-incompatible': 'unsupported',
  network: 'network',
  'server-error': 'network',
  'socket-error': 'network',
  'socket-closed': 'network',
  disconnected: 'network',
};

function toError(cause: unknown): PeerLinkError {
  const type = typeof cause === 'object' && cause !== null && 'type' in cause ? String(cause.type) : '';
  return new PeerLinkError(ERROR_CODES[type] ?? 'connection', cause instanceof Error ? cause.message : type);
}

function toChannel(connection: DataConnection, onClosed: () => void): PeerChannel {
  const messages = new Emitter<unknown>();
  const closes = new Emitter<undefined>();
  let ended = false;
  const end = (notify: boolean): void => {
    if (ended) return;
    ended = true;
    if (notify) closes.emit(undefined);
    onClosed();
  };

  connection.on('data', (data) => messages.emit(data));
  connection.on('close', () => end(true));
  connection.on('error', () => end(true));
  connection.on('iceStateChanged', (state) => {
    if (state === 'failed' || state === 'closed') end(true);
  });

  return {
    send(message) {
      if (!ended && connection.open) void connection.send(message);
    },
    onMessage: (listener) => messages.on(listener),
    onClose: (listener) => closes.on(listener),
    close() {
      end(false);
      connection.close();
    },
  };
}

export function createPeerjsLink(): PeerLink {
  // The library is loaded only when a two-player room is opened.
  const load = async (): Promise<typeof Peer> => (await import('peerjs')).Peer;

  return {
    async host(code): Promise<PeerRoom> {
      const PeerClass = await load();
      return new Promise((resolve, reject) => {
        const guests = new Emitter<PeerChannel>();
        const peer = new PeerClass(ID_PREFIX + code);
        let opened = false;

        peer.on('open', () => {
          opened = true;
          resolve({
            onGuest: (listener) => guests.on(listener),
            close: () => peer.destroy(),
          });
        });
        peer.on('connection', (connection) => {
          connection.on('open', () => guests.emit(toChannel(connection, () => undefined)));
        });
        peer.on('error', (cause) => {
          // Once the room is open, a failure shows as the guest's connection closing.
          if (opened) return;
          peer.destroy();
          reject(toError(cause));
        });
      });
    },

    async join(code): Promise<PeerChannel> {
      const PeerClass = await load();
      return new Promise((resolve, reject) => {
        const peer = new PeerClass();
        let settled = false;
        const fail = (error: PeerLinkError): void => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          peer.destroy();
          reject(error);
        };
        const timer = setTimeout(() => fail(new PeerLinkError('connection', 'timed out')), JOIN_TIMEOUT_MS);

        peer.on('open', () => {
          const connection = peer.connect(ID_PREFIX + code, { reliable: true, serialization: 'json' });
          connection.on('open', () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(toChannel(connection, () => peer.destroy()));
          });
          connection.on('error', (cause) => fail(toError(cause)));
        });
        peer.on('error', (cause) => fail(toError(cause)));
      });
    },
  };
}
