/**
 * Vision — Root Application Component (Supabase Auth + Realtime)
 * Author: saulgabriel
 */

import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  AppProvider,
  AppShell,
  AuthProvider,
  BrandMark,
  CommandPalette,
  DataProvider,
  HorizonBackdrop,
  SunriseTransition,
  ToastProvider,
  useApp,
  useAuth,
  type HorizonBackdropMode,
} from './components';
import { BoardPage, CaixaPage, LoginPage, RitmoPage, SyncPage } from './pages';

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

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
  const { setActiveTab, closePalette, consumeBoardAction } = useApp();
  const [showSunrise, setShowSunrise] = useState(false);
  const prevAuthRef = useRef<{ loading: boolean; hasUser: boolean }>({
    loading: true,
    hasUser: false,
  });

  // Trigger the sunrise greeting strictly on an interactive login (!user -> user).
  // useLayoutEffect runs before paint so AppShell never flashes for a single frame.
  // Page reloads when already authenticated skip straight to the Board.
  // On sign-out / unauthenticated state, reset navigation back to the Board tab.
  useLayoutEffect(() => {
    const prev = prevAuthRef.current;
    const hasUser = Boolean(user);

    if (!loading && !hasUser) {
      setActiveTab('board');
      closePalette();
      consumeBoardAction();
    }

    if (!prev.loading && !prev.hasUser && !loading && hasUser) {
      setActiveTab('board');
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduced) {
        setShowSunrise(true);
      }
    } else if (!hasUser && showSunrise) {
      setShowSunrise(false);
    }

    prevAuthRef.current = { loading, hasUser };
  }, [loading, user, showSunrise, setActiveTab, closePalette, consumeBoardAction]);

  const handleContinueFromSunrise = useCallback(() => {
    setShowSunrise(false);
  }, []);

  const backdropMode: HorizonBackdropMode =
    loading || !user ? 'login' : showSunrise ? 'sunrise' : 'app';

  return (
    <>
      {/* Continuous ambient canvas mounted outside auth branches so it never unmounts */}
      <HorizonBackdrop mode={backdropMode} />

      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div
            key="session-loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE }}
            className="relative z-10 flex min-h-dvh flex-col items-center justify-center gap-4 bg-transparent text-text-hero"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface/80 text-accent backdrop-blur-sm">
              <BrandMark size={22} />
            </div>
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-text-muted">
              Verificando sessão
            </span>
          </motion.div>
        ) : !user ? (
          <LoginPage key="login" />
        ) : (
          <DataProvider key="authenticated">
            <AnimatePresence mode="wait">
              {showSunrise ? (
                <SunriseTransition
                  key="sunrise"
                  onContinue={handleContinueFromSunrise}
                />
              ) : (
                <div key="app-shell">
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.35, ease: EASE }}
                  >
                    <AppShell>
                      <ActiveScreen />
                    </AppShell>
                  </motion.div>
                  <CommandPalette />
                </div>
              )}
            </AnimatePresence>
          </DataProvider>
        )}
      </AnimatePresence>
    </>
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
