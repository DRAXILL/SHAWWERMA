import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { inTelegram } from './lib/tg';

async function bootstrap() {
  if (import.meta.env.DEV && !inTelegram) {
    const { setupMock } = await import('./dev/mock');
    setupMock();
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

void bootstrap();
