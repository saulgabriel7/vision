/**
 * Vision — Root Application Component (Supabase Auth + Realtime)
 * Author: saulgabriel
 */

import { AnimatePresence, MotionConfig } from 'motion/react';
import {
  AppProvider,
  AppShell,
  AuthProvider,
  BrandMark,
  CommandPalette,
  DataProvider,
  ToastProvider,
  useApp,
  useAuth,
} from './components';
import { BoardPage, CaixaPage, LoginPage, RitmoPage, SyncPage } from './pages';

function ActiveScreen() {
  const { activeTab } = useApp();

  return (
    <AnimatePresence mode="wait">
      {activeTab === 'board' && <BoardPage key="board" />}
      {activeTab === 'caixa' && <CaixaPage key="caixa" />}
      {activeTab === 'ritmo' && <RitmoPage key="ritmo" />}
      {activeTab === 'sync' && <SyncPage key="sync" />}
    </AnimatePresence>
  );
}

function AuthenticatedGate() {
  const { loading, user } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg text-text-hero">
        <div className="flex h-11 w-11 items-center justify-center rounded-[6px] border border-border bg-surface text-accent">
          <BrandMark size={22} />
        </div>
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-text-muted">
          Verificando sessão
        </span>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <DataProvider>
      <AppShell>
        <ActiveScreen />
      </AppShell>
      <CommandPalette />
    </DataProvider>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AppProvider>
          <AuthProvider>
            <AuthenticatedGate />
          </AuthProvider>
        </AppProvider>
      </ToastProvider>
    </MotionConfig>
  );
}

export default App;
