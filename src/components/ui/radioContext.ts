import { createContext, useContext } from 'react';

export type RadioVariant = 'default' | 'card';

export interface RadioContextValue {
  value: string | null;
  select: (value: string) => void;
  variant: RadioVariant;
  disabled: boolean;
}

export const RadioContext = createContext<RadioContextValue | null>(null);

export function useRadioContext(): RadioContextValue {
  const context = useContext(RadioContext);
  if (!context) throw new Error('<Radio> phải nằm trong <RadioGroup>.');
  return context;
}
