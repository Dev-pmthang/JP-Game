import '@fontsource-variable/noto-sans-jp';
import './styles/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { createWebAudioPlayer } from './infrastructure/audio/webAudioPlayer';
import { loadPdfjs } from './infrastructure/importers/pdfjsBrowser';
import { createQuestionFiles } from './infrastructure/importers/questionFiles';
import { createPeerjsLink } from './infrastructure/network/peerjsLink';
import { StaticContentRepository } from './infrastructure/repositories/StaticContentRepository';
import { openStorage } from './infrastructure/storage/indexedDbStorage';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// BASE_URL is relative ("./"), so content resolves correctly from any folder the site is served from.
const repository = new StaticContentRepository(import.meta.env.BASE_URL);

// A stable function, so the storage is opened once.
const openBrowserStorage = () => openStorage();

// The document libraries behind this are loaded only when a file is imported or exported.
const questionFiles = createQuestionFiles(loadPdfjs);

// Sound is made in the browser; it stays silent until the player first presses something.
const audio = createWebAudioPlayer();

createRoot(root).render(
  <StrictMode>
    <App repository={repository} openStorage={openBrowserStorage} questionFiles={questionFiles} peerLink={createPeerjsLink()} audio={audio} />
  </StrictMode>,
);
