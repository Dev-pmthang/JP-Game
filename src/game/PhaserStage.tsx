import { useEffect, useRef, useState } from 'react';
import type { SideId } from '../core/battle/side';
import type { CharacterVisual } from '../core/schemas/character';
import type { StageHandle } from './StageHandle';

export type StageStatus = 'loading' | 'ready' | 'error';

export interface PhaserStageProps {
  left: CharacterVisual;
  right: CharacterVisual;
  /** Accessible description of what the canvas shows. */
  label: string;
  loadingText: string;
  errorText: string;
  className?: string;
  /**
   * Reports the stage once it is ready (with its handle), if it failed
   * (`null`, status "error"), and when it is torn down (`null`, "loading").
   */
  onStatusChange?(status: StageStatus, stage: StageHandle | null): void;
  /** Called each time the animation for an answer has finished. */
  onAttackAnimationComplete?(): void;
}

/**
 * Hosts the Phaser stage inside React. Phaser is imported on demand, so the
 * menus load without it. The element exposes `data-stage` for tests.
 */
export function PhaserStage({
  left,
  right,
  label,
  loadingText,
  errorText,
  className,
  onStatusChange,
  onAttackAnimationComplete,
}: PhaserStageProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<StageStatus>('loading');

  // The callbacks may change identity on every render; the stage must not be rebuilt for that.
  const callbacks = useRef({ onStatusChange, onAttackAnimationComplete });
  useEffect(() => {
    callbacks.current = { onStatusChange, onAttackAnimationComplete };
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let stage: StageHandle | null = null;
    const fighters: Record<SideId, CharacterVisual> = { left, right };
    const report = (next: StageStatus): void => {
      setStatus(next);
      callbacks.current.onStatusChange?.(next, next === 'ready' ? stage : null);
    };

    import('./createStage')
      .then(({ createStage }) => {
        if (cancelled) return;
        stage = createStage(host, {
          fighters,
          onReady: () => {
            if (!cancelled) report('ready');
          },
          onAttackAnimationComplete: () => callbacks.current.onAttackAnimationComplete?.(),
        });
      })
      .catch((cause: unknown) => {
        console.error('The stage could not be created.', cause);
        if (!cancelled) report('error');
      });

    return () => {
      cancelled = true;
      stage?.destroy();
      report('loading');
    };
  }, [left, right]);

  return (
    <div className={`relative overflow-hidden ${className ?? ''}`} data-stage={status}>
      <div ref={hostRef} role="img" aria-label={label} className="absolute inset-0" />
      {status !== 'ready' && (
        <p className="absolute inset-0 grid place-items-center text-sm text-slate-300" role="status">
          {status === 'loading' ? loadingText : errorText}
        </p>
      )}
    </div>
  );
}
