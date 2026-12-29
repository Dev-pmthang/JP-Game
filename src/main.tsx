import '@fontsource-variable/noto-sans-jp';
import './styles/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { StaticContentRepository } from './infrastructure/repositories/StaticContentRepository';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// BASE_URL is relative ("./"), so content resolves correctly from any folder the site is served from.
const repository = new StaticContentRepository(import.meta.env.BASE_URL);

createRoot(root).render(
  <StrictMode>
    <App repository={repository} />
  </StrictMode>,
);
