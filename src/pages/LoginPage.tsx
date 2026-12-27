/**
 * Vision — Editorial Single-User Login Page
 * Author: saulgabriel
 *
 * Email and password only — no public sign-up flow.
 * The single personal account is provisioned in the Supabase Dashboard.
 */

import { useId, useState, type FormEvent } from 'react';
import { Lock, Moon, Sun } from 'lucide-react';
import { motion } from 'motion/react';
import { BrandMark, useApp, useAuth } from '../components';
import { Field, buttonClass, inputClass, monoLabel } from '../components/ui';

export function LoginPage() {
  const { configured, signIn } = useAuth();
  const { theme, toggleTheme } = useApp();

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
    <div className="relative flex min-h-dvh flex-col bg-bg text-text-hero">
      {/* Subtle architectural top bar */}
      <header className="flex items-center justify-between px-6 py-5 sm:px-10">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-border bg-surface text-accent">
            <BrandMark size={18} />
          </div>
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-muted tabular-nums">
            Vision
          </span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Alternar tema"
          title={theme === 'light' ? 'Ativar Dark Nature' : 'Ativar Light Editorial'}
          className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-border bg-surface text-text-muted transition-colors hover:text-text-hero cursor-pointer"
        >
          {theme === 'light' ? (
            <Moon className="h-4 w-4" strokeWidth={1.75} />
          ) : (
            <Sun className="h-4 w-4" strokeWidth={1.75} />
          )}
        </button>
      </header>

      {/* Centered editorial card */}
      <main className="flex flex-1 items-center justify-center px-4 pb-16 pt-6">
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md overflow-hidden rounded-[8px] border border-border bg-surface"
        >
          {/* Card top hairline metadata */}
          <div className="flex items-center justify-between border-b border-border px-6 py-3">
            <span className={`${monoLabel} flex items-center gap-2`}>
              <span aria-hidden="true" className="text-accent">
                +
              </span>
              Acesso Pessoal
            </span>
            <span className={`${monoLabel} tabular-nums`}>2027</span>
          </div>

          <div className="space-y-6 px-6 py-8 sm:px-8">
            <div className="space-y-2">
              <h1 className="font-serif text-4xl leading-[1.06] tracking-tight text-text-hero">
                Vision
              </h1>
              <p className="text-sm leading-relaxed text-text-muted">
                Vision Board Financeiro pessoal. Entre com sua credencial privada para
                sincronizar metas e fluxo entre iPhone, iPad e Mac.
              </p>
            </div>

            {!configured && (
              <div
                role="status"
                className="space-y-2 rounded-[6px] border border-milestone/40 bg-bg px-4 py-3.5 text-xs leading-relaxed text-text-hero"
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
                  className="rounded-[6px] border border-danger/30 bg-danger/[0.04] px-3.5 py-2.5 text-xs text-danger"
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

          <div className="flex items-center justify-between border-t border-border bg-bg/50 px-6 py-3 font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted">
            <span>Uso exclusivo · saulgabriel</span>
            <span>RLS + Auth</span>
          </div>
        </motion.section>
      </main>
    </div>
  );
}
