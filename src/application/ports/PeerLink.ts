/** An open two-way connection to the other player's machine. Messages are plain JSON values. */
export interface PeerChannel {
  send(message: unknown): void;
  onMessage(listener: (message: unknown) => void): () => void;
  /** Called once, when the connection ends for any reason other than `close()` here. */
  onClose(listener: () => void): () => void;
  close(): void;
}

/** A room that is waiting for the other player. */
export interface PeerRoom {
  /** Called for every player who connects with the room's code. */
  onGuest(listener: (channel: PeerChannel) => void): () => void;
  close(): void;
}

export type PeerLinkErrorCode =
  /** Nobody is hosting a room with this code. */
  | 'roomNotFound'
  /** Another room already uses this code. */
  | 'codeTaken'
  /** The matchmaking service or the network could not be reached. */
  | 'network'
  /** The two machines found each other but could not connect directly. */
  | 'connection'
  /** This browser cannot make direct connections. */
  | 'unsupported';

export class PeerLinkError extends Error {
  constructor(
    readonly code: PeerLinkErrorCode,
    detail?: string,
  ) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'PeerLinkError';
  }
}

/** Connects two machines by a room code. Both calls reject with a `PeerLinkError`. */
export interface PeerLink {
  host(code: string): Promise<PeerRoom>;
  join(code: string): Promise<PeerChannel>;
}
