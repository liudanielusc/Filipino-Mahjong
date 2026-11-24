import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createPlatformStore } from './persistence/storage';
import { App } from './ui/App';

const root = document.getElementById('root');
if (root) {
  // the store loads saved games and settings first (async on iOS), then the app renders
  void createPlatformStore().then((store) => {
    createRoot(root).render(
      <StrictMode>
        <App store={store} />
      </StrictMode>,
    );
  });
}
