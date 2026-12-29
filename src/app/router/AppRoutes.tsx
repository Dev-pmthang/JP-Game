import { Route, Routes } from 'react-router-dom';
import { NeonLink } from '../../components/common/NeonButton';
import { PageShell } from '../../components/common/PageShell';
import { useT } from '../../localization/useT';
import { AboutPage } from '../../pages/AboutPage';
import { BattlePage } from '../../pages/BattlePage';
import { FighterSelectPage } from '../../pages/FighterSelectPage';
import { MainMenuPage } from '../../pages/MainMenuPage';
import { ResultPage } from '../../pages/ResultPage';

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
  return (
    <Routes>
      <Route path="/" element={<MainMenuPage />} />
      <Route path="/select" element={<FighterSelectPage />} />
      <Route path="/battle" element={<BattlePage />} />
      <Route path="/result" element={<ResultPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
