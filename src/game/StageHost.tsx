import { useEffect, useRef, useState } from 'react';
import type { SideId } from '../core/battle/side';
import type { CharacterVisual } from '../core/schemas/character';
import type { StageHandle } from './StageHandle';

export type StageStatus = 'loading' | 'ready' | 'error';

/** A stage that has not reported ready by now is treated as failed, so the battle can start without it. */
export const STAGE_START_TIMEOUT_MS = 8000;

export interface StageHostProps {
  left: CharacterVisual;
  right: CharacterVisual;
  /** Accessible description of what the canvas shows. */
  label: string;
  loadingText: string;
  errorText: string;
  className?: string;
  /** How much of the stage's height, from the top, the page covers with its own elements: 0 to 0.5. */
  headroom?: number;
  /**
   * Reports the stage once it is ready (with its handle), if it failed
   * (`null`, status "error"), and when it is torn down (`null`, "loading").
   */
  onStatusChange?(status: StageStatus, stage: StageHandle | null): void;
  /** Called each time the animation for an answer has finished. */
  onAttackAnimationComplete?(): void;
}

/**
 * Hosts the stage inside React. The renderer is imported on demand, so the
 * menus load without it. The element exposes `data-stage` for tests.
 */
export function StageHost({
  left,
  right,
  label,
  loadingText,
  errorText,
  className,
  headroom,
  onStatusChange,
  onAttackAnimationComplete,
}: StageHostProps) {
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
    let settled = false;
    let startedEarly = false;
    const report = (next: StageStatus): void => {
      settled = next !== 'loading';
      setStatus(next);
      callbacks.current.onStatusChange?.(next, next === 'ready' ? stage : null);
    };

    // Covers a stage that neither starts nor fails, such as a graphics context that never comes up.
    const watchdog = window.setTimeout(() => {
      if (cancelled || settled) return;
      console.error('The stage did not start in time; continuing without it.');
      report('error');
    }, STAGE_START_TIMEOUT_MS);

    import('./createStage')
      .then(({ createStage }) =>
        createStage(host, {
          fighters,
          headroom,
          reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
          onReady: () => {
            // After a timeout the page has moved on without the stage; a late start is ignored.
            if (cancelled || settled) return;
            // A stage may be ready before its handle has been handed over; the report waits for the handle.
            if (stage) report('ready');
            else startedEarly = true;
          },
          onAttackAnimationComplete: () => callbacks.current.onAttackAnimationComplete?.(),
        }),
      )
      .then((created) => {
        // The page may have gone while the renderer was being downloaded.
        if (cancelled) created.destroy();
        else {
          stage = created;
          if (startedEarly && !settled) report('ready');
        }
      })
      .catch((cause: unknown) => {
        console.error('The stage could not be created.', cause);
        if (!cancelled && !settled) report('error');
      });

    return () => {
      cancelled = true;
      window.clearTimeout(watchdog);
      stage?.destroy();
      report('loading');
    };
  }, [left, right, headroom]);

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
