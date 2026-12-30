/**
 * Vision — Editorial Single-User Login Page
 * Author: saulgabriel
 *
 * Email and password only — no public sign-up flow.
 * Rendered over the continuous HorizonBackdrop canvas in `login` mode.
 */

import { useId, useState, type FormEvent } from 'react';
import { Lock, Moon, Sun } from 'lucide-react';
import { motion } from 'motion/react';
import { BrandMark, useApp, useAuth } from '../components';
import { Field, buttonClass, inputClass, monoLabel } from '../components/ui';

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const EDITORIAL_PILLARS = [
  {
    index: '01 · Metas',
    title: 'Tudo no mesmo quadro:',
    body: 'corridas, leituras, projetos, viagens e aquisições lado a lado.',
  },
  {
    index: '02 · Ritmo',
    title: 'Clareza sem ruído:',
    body: 'veja o que avança a cada mês no seu tempo.',
  },
  {
    index: '03 · Propósito',
    title: 'Caixa a favor do plano:',
    body: 'quando a meta envolve investimento, o fluxo mostra quando ela fecha.',
  },
] as const;

export function LoginPage() {
  const { configured, signIn } = useAuth();
  const { theme, setTheme, toggleTheme } = useApp();

  const emailId = useId();
  const passwordId = useId();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await signIn(email, password);
      if (result.error) {
        setError(result.error);
      }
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
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6 lg:px-8">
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

      {/* Two-column editorial entry on desktop; focused single-viewport entry on mobile */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 pb-10 pt-4 sm:px-6 sm:pb-20 sm:pt-10 lg:px-8">
        <div className="grid w-full items-center gap-7 sm:gap-10 lg:grid-cols-[minmax(0,1.15fr)_410px] lg:gap-16">
          {/* Left column: editorial narrative */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="space-y-6 lg:space-y-8"
          >
            <div className="space-y-3 sm:space-y-5">
              <div className={`${monoLabel} flex items-center gap-2`}>
                <span aria-hidden="true" className="text-accent">
                  +
                </span>
                Planejador pessoal do ano
              </div>

              <h1 className="font-serif text-[2.25rem] leading-[1.06] tracking-tight text-text-hero sm:text-5xl lg:text-[4.25rem] lg:leading-[1.03]">
                Planeje o ano que você quer{' '}
                <em className="italic text-accent">viver.</em>
              </h1>

              <p className="max-w-xl text-[13.5px] leading-relaxed text-text-muted sm:text-[15.5px]">
                Um quadro editorial para tirar metas do papel — reunindo hábitos,
                marcos, aquisições e o ritmo financeiro que sustenta cada passo,
                sem cara de planilha.
              </p>
            </div>

            <ul className="hidden divide-y divide-border/80 border-y border-border/80 lg:block">
              {EDITORIAL_PILLARS.map((item) => (
                <li
                  key={item.index}
                  className="grid grid-cols-[126px_minmax(0,1fr)] items-baseline gap-5 py-4"
                >
                  <span className="whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted tabular-nums">
                    {item.index}
                  </span>
                  <p className="text-sm leading-relaxed text-text-muted">
                    <strong className="font-medium text-text-hero">{item.title}</strong>{' '}
                    {item.body}
                  </p>
                </li>
              ))}
            </ul>
          </motion.div>

          {/* Right column: translucent login card */}
          <motion.section
            aria-label="Entrar no Vision"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.08, ease: EASE }}
            className="w-full overflow-hidden rounded-[8px] border border-border bg-surface/85 backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-border/90 px-5 py-3 sm:px-6">
              <span className={`${monoLabel} flex items-center gap-2`}>
                <span aria-hidden="true" className="text-accent">
                  +
                </span>
                Entrar no Vision
              </span>
              <span className={`${monoLabel} text-text-muted/85`}>Sincronizado</span>
            </div>

            <div className="space-y-5 px-5 py-5 sm:space-y-6 sm:px-7 sm:py-7">
              {!configured && (
                <div
                  role="status"
                  className="space-y-2 rounded-[6px] border border-milestone/40 bg-bg/90 px-4 py-3.5 text-xs leading-relaxed text-text-hero"
                >
                  <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-milestone">
                    Configuração pendente
                  </div>
                  <p className="text-text-muted">
                    Copie <code className="font-mono text-text-hero">.env.example</code> para{' '}
                    <code className="font-mono text-text-hero">.env.local</code>, preencha{' '}
                    <code className="font-mono text-text-hero">VITE_SUPABASE_URL</code> e{' '}
                    <code className="font-mono text-text-hero">VITE_SUPABASE_ANON_KEY</code>, e
                    execute <code className="font-mono text-text-hero">supabase/schema.sql</code> no
                    SQL Editor.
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
                  className={`${buttonClass('primary')} w-full`}
                >
                  <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {submitting ? 'Entrando...' : 'Entrar'}
                </button>
              </form>
            </div>

            <div className="flex items-center justify-between border-t border-border/80 bg-bg/45 px-5 py-3 font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted sm:px-6">
              <span>Uso exclusivo · saulgabriel</span>
              <span>Todos os dispositivos</span>
            </div>
          </motion.section>
        </div>
      </main>
    </motion.div>
  );
}
