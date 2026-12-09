import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { I18nProvider } from './i18n';
import { ThemeProvider } from './hooks/useTheme';
import { AuthProvider } from './hooks/useAuth';
import { ToastProvider } from './components/ui/Toast';
import { ApiError } from './lib/api';
import { initPwa } from './lib/pwa';
import { captureRef } from './lib/referral';
import './index.css';

initPwa();
captureRef();

// Пас аз deploy файлҳои кӯҳна нестанд → як бор саҳифаро аз нав бор мекунем (на экрани холӣ)
window.addEventListener('vite:preloadError', (e) => {
  try {
    if (sessionStorage.getItem('hisob-chunk-reload')) return;
    sessionStorage.setItem('hisob-chunk-reload', '1');
  } catch {
    /* холӣ */
  }
  e.preventDefault();
  window.location.reload();
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      retry: (count, err) => !(err instanceof ApiError && err.status < 500 && err.status !== 0) && count < 2,
    },
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ThemeProvider>
          <I18nProvider>
            <ToastProvider>
              <AuthProvider>
                <App />
              </AuthProvider>
            </ToastProvider>
          </I18nProvider>
        </ThemeProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
