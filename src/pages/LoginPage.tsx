/**
 * Vision — Personal Editorial Login Portal
 * Author: saulgabriel
 *
 * Email and password only — single-user personal access.
 * Rendered over the continuous HorizonBackdrop canvas in `login` mode.
 */

import { useId, useMemo, useState, type FormEvent } from 'react';
import { Lock, Moon, Sun } from 'lucide-react';
import { motion } from 'motion/react';
import { BrandMark, useApp, useAuth } from '../components';
import { Field, buttonClass, inputClass, monoLabel } from '../components/ui';
import { toFriendlyError } from '../utils';

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function getGreetingParts(date: Date): { lead: string; accent: string } {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return { lead: 'Bom', accent: 'dia.' };
  if (hour >= 12 && hour < 18) return { lead: 'Boa', accent: 'tarde.' };
  return { lead: 'Boa', accent: 'noite.' };
}

export function LoginPage() {
  const { configured, signIn } = useAuth();
  const { theme, setTheme, toggleTheme } = useApp();

  const emailId = useId();
  const passwordId = useId();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { greeting, year } = useMemo(() => {
    const now = new Date();
    return {
      greeting: getGreetingParts(now),
      year: now.getFullYear(),
    };
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await signIn(email, password);
      if (result.error) {
        setError(
          toFriendlyError(
            result.error,
            'Não foi possível entrar. Verifique seus dados e tente novamente.',
          ),
        );
      }
    } catch (err) {
      setError(
        toFriendlyError(err, 'Não foi possível entrar agora. Tente novamente em instantes.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: EASE }}
      className="relative z-10 flex min-h-dvh flex-col bg-transparent text-text-hero"
    >
      {/* Top bar matching Vision editorial shell */}
      <header className="pt-safe">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface/80 text-accent backdrop-blur-sm sm:h-9 sm:w-9">
              <BrandMark size={19} />
            </div>
            <span className="font-serif text-[22px] leading-none tracking-tight text-text-hero sm:text-2xl">
              Vision
            </span>
          </div>

          {/* Compact theme toggle (mobile < 640px) */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Alternar tema"
            title={theme === 'light' ? 'Ativar Dark Nature' : 'Ativar Light Editorial'}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface/80 text-text-muted backdrop-blur-sm transition-colors hover:text-text-hero sm:hidden cursor-pointer"
          >
            {theme === 'light' ? (
              <Moon className="h-3.5 w-3.5" strokeWidth={1.75} />
            ) : (
              <Sun className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
          </button>

          {/* Segmented theme switcher (tablet & desktop >= 640px) */}
          <div
            role="group"
            aria-label="Seletor de tema"
            className="hidden h-9 items-center gap-0.5 rounded-full border border-border bg-surface/75 p-0.5 backdrop-blur-sm sm:flex"
          >
            <button
              type="button"
              onClick={() => setTheme('light')}
              aria-pressed={theme === 'light'}
              title="Light Editorial"
              className={`flex h-full items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                theme === 'light'
                  ? 'border border-border bg-surface-elevated text-text-hero shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'border border-transparent text-text-muted hover:text-text-hero'
              }`}
            >
              <Sun className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="leading-none">Editorial</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              aria-pressed={theme === 'dark'}
              title="Dark Nature"
              className={`flex h-full items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                theme === 'dark'
                  ? 'border border-border bg-surface-elevated text-text-hero shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'border border-transparent text-text-muted hover:text-text-hero'
              }`}
            >
              <Moon className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="leading-none">Nature</span>
            </button>
          </div>
        </div>
      </header>

      {/* Centered personal portal: greeting framed by the rising sun above, login card resting below the horizon */}
      <main className="mx-auto flex w-full max-w-[420px] flex-1 flex-col items-center px-4 pb-12 pt-[12vh] sm:px-6 sm:pt-[15vh]">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: EASE }}
          className="mb-12 space-y-2.5 text-center sm:mb-16"
        >
          <div className={`${monoLabel} inline-flex items-center justify-center gap-2 tabular-nums`}>
            <span aria-hidden="true" className="text-accent">
              +
            </span>
            Vision · {year}
          </div>

          <h1 className="font-serif text-[2.75rem] leading-[1.04] tracking-tight text-text-hero sm:text-[3.5rem]">
            {greeting.lead}{' '}
            <em className="italic text-accent">{greeting.accent}</em>
          </h1>
        </motion.div>

        <motion.section
          aria-label="Entrar no Vision"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.46, delay: 0.06, ease: EASE }}
          className="w-full overflow-hidden rounded-[8px] border border-border/90 bg-surface/70 backdrop-blur-md shadow-[0_24px_60px_-28px_rgba(0,0,0,0.34)]"
        >
          <div className="flex items-center justify-between border-b border-border/80 px-5 py-3 sm:px-6">
            <span className={`${monoLabel} flex items-center gap-2`}>
              <span aria-hidden="true" className="text-accent">
                +
              </span>
              Acesso pessoal
            </span>
            <span className={`${monoLabel} text-text-muted/80`}>Sincronizado</span>
          </div>

          <div className="space-y-5 px-5 py-6 sm:px-6 sm:py-7">
            {!configured && (
              <div
                role="status"
                className="space-y-1.5 rounded-[6px] border border-milestone/40 bg-bg/90 px-4 py-3 text-xs leading-relaxed text-text-hero"
              >
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-milestone">
                  Ambiente offline
                </div>
                <p className="text-text-muted">
                  A conexão com a conta ainda não está disponível neste ambiente.
                </p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <Field label="E-mail" htmlFor={emailId}>
                <input
                  id={emailId}
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="saulgabriel@dominio.com"
                  disabled={!configured || submitting}
                  className={inputClass}
                />
              </Field>

              <Field label="Senha" htmlFor={passwordId}>
                <input
                  id={passwordId}
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                  disabled={!configured || submitting}
                  className={inputClass}
                />
              </Field>

              {error && (
                <p
                  role="alert"
                  className="rounded-[6px] border border-danger/30 bg-danger/[0.06] px-3.5 py-2.5 text-xs text-danger"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={!configured || submitting}
                className={`${buttonClass('primary')} mt-1 w-full`}
              >
                <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
                {submitting ? 'Entrando...' : 'Entrar'}
              </button>
            </form>
          </div>
        </motion.section>
      </main>
    </motion.div>
  );
}
