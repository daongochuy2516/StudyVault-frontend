import { createContext } from 'react';

export type ToastKind = 'success' | 'error' | 'info';

export interface Notify {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

export const NotifyContext = createContext<Notify | null>(null);
