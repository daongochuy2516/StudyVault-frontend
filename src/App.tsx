import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { RouterProvider } from 'react-router/dom';
import { createQueryClient } from './api/queryClient';
import { AuthProvider } from './auth/AuthProvider';
import { ToastProvider } from './components/ui';
import { LanguageProvider } from './i18n/LanguageProvider';
import { createAppRouter } from './router';
import { ThemeProvider } from './theme/ThemeProvider';

// Cây provider: docs/project/baseline/05-architecture.md §5.
export function App() {
  const [queryClient] = useState(createQueryClient);
  const [router] = useState(createAppRouter);

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          {/* Đổi ngôn ngữ dựng lại cây dưới đây (W15); phiên và cache truy vấn ở trên giữ nguyên. */}
          <LanguageProvider>
            <ToastProvider>
              <RouterProvider router={router} />
            </ToastProvider>
          </LanguageProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
