import { useEffect, useRef } from 'react';
import { useT } from '../../localization/useT';
import { NeonButton } from '../common/NeonButton';

interface PauseOverlayProps {
  onResume(): void;
  onQuit(): void;
}

/** Shown while the battle is paused. It covers the question, so pausing gives no extra thinking time. */
export function PauseOverlay({ onResume, onQuit }: PauseOverlayProps) {
  const { t } = useT();
  const resumeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    resumeRef.current?.focus();
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      className="fixed inset-0 z-50 grid place-items-center bg-ink/95 p-6 backdrop-blur-md"
    >
      <div className="panel w-full max-w-sm rounded-xl p-6 text-center">
        <h2 id="pause-title" className="text-3xl font-black text-neon-yellow">
          {t.battle.pausedTitle}
        </h2>
        <p className="mt-2 text-slate-300">{t.battle.pausedHint}</p>
        <div className="mt-6 flex flex-col gap-3">
          <NeonButton ref={resumeRef} onClick={onResume}>
            {t.battle.resume}
          </NeonButton>
          <NeonButton variant="secondary" onClick={onQuit}>
            {t.battle.quit}
          </NeonButton>
        </div>
      </div>
    </div>
  );
}
