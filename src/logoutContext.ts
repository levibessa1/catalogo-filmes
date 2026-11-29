import { createContext } from 'react';

/** Presente só dentro do AuthGate; sai da conta neste aparelho. */
export const LogoutContext = createContext<(() => Promise<void>) | null>(null);
