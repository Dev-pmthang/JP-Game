import '@fontsource-variable/noto-sans-jp';
import './styles/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { StaticContentRepository } from './infrastructure/repositories/StaticContentRepository';
import { openStorage } from './infrastructure/storage/indexedDbStorage';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// BASE_URL is relative ("./"), so content resolves correctly from any folder the site is served from.
const repository = new StaticContentRepository(import.meta.env.BASE_URL);

// A stable function, so the storage is opened once.
const openBrowserStorage = () => openStorage();

createRoot(root).render(
  <StrictMode>
    <App repository={repository} openStorage={openBrowserStorage} />
  </StrictMode>,
);
