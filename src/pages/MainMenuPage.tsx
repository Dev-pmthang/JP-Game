import { useContent } from '../app/providers/ContentProvider';
import { usePlayerData } from '../app/providers/PlayerDataProvider';
import { LanguageSwitch } from '../components/common/LanguageSwitch';
import { NeonLink } from '../components/common/NeonButton';
import { StorageNotice } from '../components/common/StorageNotice';
import { usePageHeading } from '../components/common/usePageHeading';
import { useT } from '../localization/useT';

export function MainMenuPage() {
  const { t } = useT();
  const content = useContent();
  const { importedPacks } = usePlayerData();
  const heading = usePageHeading();
  const questionCount = [...content.questionPacks, ...importedPacks].reduce((total, pack) => total + pack.questions.length, 0);

  return (
    <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center px-4 py-6 text-center">
      <div className="self-end">
        <LanguageSwitch />
      </div>

      <main className="flex flex-1 flex-col items-center justify-center gap-8 py-8">
        <StorageNotice />
        <header>
          <p lang="ja" className="neon-title text-[clamp(2.2rem,9vw,4.75rem)] font-black leading-tight text-white">
            日本語クイズバトル
          </p>
          <h1 ref={heading} tabIndex={-1} className="mt-2 text-[clamp(1rem,3.4vw,1.6rem)] font-bold uppercase tracking-[0.35em] text-neon-cyan">
            Japanese Quiz Battle
          </h1>
        </header>

        <p className="max-w-xl text-lg text-slate-200">{t.menu.tagline}</p>

        <nav className="flex w-full max-w-xs flex-col gap-4">
          <NeonLink to="/select">{t.menu.start}</NeonLink>
          <NeonLink to="/versus" variant="secondary">
            {t.menu.versus}
          </NeonLink>
          <NeonLink to="/fighters" variant="secondary">
            {t.menu.fighters}
          </NeonLink>
          <NeonLink to="/practice" variant="secondary">
            {t.menu.practice}
          </NeonLink>
          <NeonLink to="/review" variant="secondary">
            {t.menu.review}
          </NeonLink>
          <NeonLink to="/progress" variant="secondary">
            {t.menu.progress}
          </NeonLink>
          <NeonLink to="/packs" variant="secondary">
            {t.menu.packs}
          </NeonLink>
          <NeonLink to="/settings" variant="secondary">
            {t.menu.settings}
          </NeonLink>
          <NeonLink to="/about" variant="secondary">
            {t.menu.about}
          </NeonLink>
        </nav>
      </main>

      <footer className="text-sm text-slate-400">{t.menu.contentInfo(questionCount, content.characters.length)}</footer>
    </div>
  );
}
