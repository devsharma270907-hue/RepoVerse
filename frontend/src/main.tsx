import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { App } from './App';
import { AuthProvider } from '@/auth/AuthProvider';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { isClientError } from '@/api/client';
import { PaletteProvider } from '@/features/palette/PaletteProvider';
import { ThemeProvider } from '@/lib/theme';
import '@/styles/global.css';
import '@/styles/intelligence.css';
import '@/styles/nexus.css';
import '@/styles/motion.css';
import '@/styles/auth.css';
import '@/styles/plnty-landing.css';
import '@/styles/plnty-workspace.css';
import '@/styles/kovra.css';
import '@/styles/arch-map.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => failureCount < 1 && !isClientError(error),
    },
    mutations: { retry: 0 },
  },
});

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion="user">
          <ThemeProvider>
            <AuthProvider>
              <BrowserRouter>
                <PaletteProvider>
                  <App />
                </PaletteProvider>
              </BrowserRouter>
            </AuthProvider>
          </ThemeProvider>
        </MotionConfig>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>
);
