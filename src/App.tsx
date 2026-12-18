import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { RouterProvider } from 'react-router/dom';
import { createQueryClient } from './api/queryClient';
import { createAppRouter } from './router';
import { ThemeProvider } from './theme/ThemeProvider';

// Cây provider: docs/project/baseline/05-architecture.md §5. AuthProvider thêm ở Phase 1.
export function App() {
  const [queryClient] = useState(createQueryClient);
  const [router] = useState(createAppRouter);

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
