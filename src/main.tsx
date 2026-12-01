import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createPlatformStore } from './persistence/storage';
import { App } from './ui/App';
import { applySafeAreaOverride } from './ui/e2e';

const root = document.getElementById('root');
if (root) {
  if (import.meta.env.DEV || import.meta.env.VITE_E2E === '1') applySafeAreaOverride(); // dev/E2E builds only; dropped from release
  // the store loads saved games and settings first (async on iOS), then the app renders
  void createPlatformStore().then((store) => {
    createRoot(root).render(
      <StrictMode>
        <App store={store} />
      </StrictMode>,
    );
  });
}
