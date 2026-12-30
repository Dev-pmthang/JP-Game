import { lazy, Suspense } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from '../../components/common/ErrorBoundary';
import { NeonLink } from '../../components/common/NeonButton';
import { PageShell } from '../../components/common/PageShell';
import { useT } from '../../localization/useT';
import { BattlePage } from '../../pages/BattlePage';
import { FighterSelectPage } from '../../pages/FighterSelectPage';
import { MainMenuPage } from '../../pages/MainMenuPage';
import { ResultPage } from '../../pages/ResultPage';

// The question pack screens are loaded when first opened: most visits never need them.
const PacksPage = lazy(() => import('../../pages/PacksPage').then((module) => ({ default: module.PacksPage })));
const VersusPage = lazy(() => import('../../pages/VersusPage').then((module) => ({ default: module.VersusPage })));
const FightersPage = lazy(() => import('../../pages/FightersPage').then((module) => ({ default: module.FightersPage })));
// Side screens, opened from the menu: not needed to start a battle.
const AboutPage = lazy(() => import('../../pages/AboutPage').then((module) => ({ default: module.AboutPage })));
const PracticePage = lazy(() => import('../../pages/PracticePage').then((module) => ({ default: module.PracticePage })));
const ProgressPage = lazy(() => import('../../pages/ProgressPage').then((module) => ({ default: module.ProgressPage })));
const ReviewPage = lazy(() => import('../../pages/ReviewPage').then((module) => ({ default: module.ReviewPage })));
const SettingsPage = lazy(() => import('../../pages/SettingsPage').then((module) => ({ default: module.SettingsPage })));
const ImportPage = lazy(() => import('../../pages/ImportPage').then((module) => ({ default: module.ImportPage })));

function PageLoading() {
  const { t } = useT();
  return (
    <p role="status" className="grid min-h-full place-items-center text-lg text-slate-300">
      {t.common.loading}
    </p>
  );
}

function NotFoundPage() {
  const { t } = useT();
  return (
    <PageShell title={t.error.notFoundTitle}>
      <NeonLink to="/" className="self-start">
        {t.common.menu}
      </NeonLink>
    </PageShell>
  );
}

/** Route table. Kept apart from the router itself so tests can mount it in a memory router. */
export function AppRoutes() {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary resetKey={pathname}>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/" element={<MainMenuPage />} />
          <Route path="/select" element={<FighterSelectPage />} />
          <Route path="/battle" element={<BattlePage />} />
          <Route path="/versus" element={<VersusPage />} />
          <Route path="/fighters" element={<FightersPage />} />
          <Route path="/result" element={<ResultPage />} />
          <Route path="/practice" element={<PracticePage />} />
          <Route path="/review" element={<ReviewPage />} />
          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/packs" element={<PacksPage />} />
          <Route path="/packs/import" element={<ImportPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
