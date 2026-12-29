import { useEffect, useRef, useState } from 'react';
import type { SideId } from '../core/battle/side';
import type { CharacterVisual } from '../core/schemas/character';
import type { StageHandle } from './createStage';

type StageStatus = 'loading' | 'ready' | 'error';

interface PhaserStageProps {
  left: CharacterVisual;
  right: CharacterVisual;
  /** Accessible description of what the canvas shows. */
  label: string;
  loadingText: string;
  errorText: string;
  className?: string;
}

/**
 * Hosts the Phaser stage inside React. Phaser is imported on demand, so the
 * menus load without it. The element exposes `data-stage` for tests.
 */
export function PhaserStage({ left, right, label, loadingText, errorText, className }: PhaserStageProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<StageStatus>('loading');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let stage: StageHandle | null = null;
    const fighters: Record<SideId, CharacterVisual> = { left, right };

    import('./createStage')
      .then(({ createStage }) => {
        if (cancelled) return;
        stage = createStage(host, {
          fighters,
          onReady: () => {
            if (!cancelled) setStatus('ready');
          },
        });
      })
      .catch((cause: unknown) => {
        console.error('The stage could not be created.', cause);
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
      stage?.destroy();
      setStatus('loading');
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
