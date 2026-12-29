/** The two positions on the stage. The player is on the left in Solo mode. */
export type SideId = 'left' | 'right';

export const SIDES: readonly SideId[] = ['left', 'right'];

export function opponentOf(side: SideId): SideId {
  return side === 'left' ? 'right' : 'left';
}
