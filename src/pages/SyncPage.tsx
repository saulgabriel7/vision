/**
 * Vision — Sync Page (Supabase Realtime, Session & JSON Backup)
 * Author: saulgabriel
 */

import { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  Download,
  Lock,
  LogOut,
  Radio,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { useAuth, useData, useToast } from '../components';
import {
  InlineConfirm,
  PageHeader,
  PageTransition,
  SectionLabel,
  buttonClass,
  monoLabel,
} from '../components/ui';
import {
  SNAPSHOT_FILENAME,
  canShareSnapshotFile,
  detectDeviceLabel,
  saveSnapshotToFile,
  shareSnapshotFile,
} from '../db/snapshot';
import type { SyncStatus } from '../services';
import { SNAPSHOT_SCHEMA_VERSION, type VisionBoardSnapshot } from '../types';

const STATUS_LABEL: Record<SyncStatus, { label: string; tone: string }> = {
  idle: { label: 'Aguardando', tone: 'text-text-muted' },
  connecting: { label: 'Conectando', tone: 'text-milestone' },
  connected: { label: 'Realtime ativo', tone: 'text-accent' },
  reconnecting: { label: 'Reconectando', tone: 'text-milestone' },
  offline: { label: 'Desconectado', tone: 'text-danger' },
};

function formatDateTimePTBR(iso: string | null): string {
  if (!iso) return 'Ainda não sincronizado';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(ms));
}

export function SyncPage() {
  const { user, signOut } = useAuth();
  const { goals, transactions, syncStatus, lastSyncedAt, reloadData } = useData();
  const { notify } = useToast();

  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const statusMeta = STATUS_LABEL[syncStatus];
  const shareSupported = canShareSnapshotFile();
  const deviceLabel = detectDeviceLabel();
  const coversCount = goals.filter((g) => Boolean(g.imageId)).length;

  const handleManualSync = async () => {
    setRefreshing(true);
    try {
      await reloadData({ resetImages: true });
      notify('Dados sincronizados com o Supabase.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Falha ao sincronizar.', 'danger');
    } finally {
      setRefreshing(false);
    }
  };

  const handleExport = async (mode: 'save' | 'share') => {
    setExporting(true);
    try {
      const snapshot: VisionBoardSnapshot = {
        schemaVersion: SNAPSHOT_SCHEMA_VERSION,
        app: 'vision',
        owner: 'saulgabriel',
        exportedAt: new Date().toISOString(),
        deviceLabel,
        includesImages: false,
        goals,
        transactions,
        images: [],
      };
      const result =
        mode === 'share'
          ? await shareSnapshotFile(snapshot, SNAPSHOT_FILENAME)
          : await saveSnapshotToFile(snapshot, SNAPSHOT_FILENAME);
      if (result === 'saved' || result === 'shared') {
        notify(`Backup ${SNAPSHOT_FILENAME} exportado.`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Falha ao exportar backup.', 'danger');
    } finally {
      setExporting(false);
    }
  };

  return (
    <PageTransition>
      <PageHeader
        indexLabel="04 / 04"
        sectionCode="SYNC"
        title="Sincronização & Conta"
        subtitle="Persistência em tempo real via Supabase (PostgreSQL + RLS + Storage privado goal-covers) sincronizando iPhone, iPad e Mac automaticamente."
      />

      {/* Live Status Strip */}
      <section
        aria-label="Status da sincronização"
        className="overflow-hidden rounded-[8px] border border-border bg-surface"
      >
        <div className="grid grid-cols-1 gap-px bg-border sm:grid-cols-2 lg:grid-cols-4">
          <div className="bg-surface px-5 py-4">
            <div className={monoLabel}>Supabase Realtime</div>
            <div
              className={`mt-2 inline-flex items-center gap-2 font-mono text-base font-medium tabular-nums ${statusMeta.tone}`}
            >
              <Radio className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{statusMeta.label}</span>
            </div>
            <p className="mt-1 text-xs text-text-muted">{formatDateTimePTBR(lastSyncedAt)}</p>
          </div>
          <div className="bg-surface px-5 py-4">
            <div className={monoLabel}>Metas sincronizadas</div>
            <div className="mt-2 font-mono text-lg font-medium text-text-hero tabular-nums">
              {String(goals.length).padStart(2, '0')}
            </div>
            <p className="mt-1 text-xs text-text-muted">Tabela: vision_goals</p>
          </div>
          <div className="bg-surface px-5 py-4">
            <div className={monoLabel}>Lançamentos</div>
            <div className="mt-2 font-mono text-lg font-medium text-text-hero tabular-nums">
              {String(transactions.length).padStart(2, '0')}
            </div>
            <p className="mt-1 text-xs text-text-muted">Tabela: financial_transactions</p>
          </div>
          <div className="bg-surface px-5 py-4">
            <div className={monoLabel}>Capas privadas</div>
            <div className="mt-2 font-mono text-lg font-medium text-text-hero tabular-nums">
              {String(coversCount).padStart(2, '0')}
            </div>
            <p className="mt-1 text-xs text-text-muted">Bucket: goal-covers (WebP)</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Session & Realtime Controls */}
        <section className="flex flex-col rounded-[8px] border border-border bg-surface">
          <div className="border-b border-border px-5 py-3.5">
            <SectionLabel>Conta pessoal</SectionLabel>
          </div>

          <div className="flex flex-1 flex-col gap-5 px-5 py-5">
            <div className="space-y-1.5">
              <div className={monoLabel}>E-mail autenticado</div>
              <p className="truncate font-mono text-sm text-text-hero">
                {user?.email ?? 'Sessão indisponível'}
              </p>
              <p className="text-xs text-text-muted">
                Acesso protegido por RLS estrito (<code className="font-mono">auth.uid() = user_id</code>) e
                URLs assinadas temporárias para imagens privadas.
              </p>
            </div>

            <div className="mt-auto space-y-3 pt-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={refreshing}
                  className={buttonClass('primary')}
                >
                  <RefreshCw
                    className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                    strokeWidth={1.75}
                  />
                  {refreshing ? 'Sincronizando...' : 'Atualizar agora'}
                </button>
              </div>

              <div className="border-t border-border pt-4">
                <AnimatePresence initial={false} mode="wait">
                  {confirmSignOut ? (
                    <InlineConfirm
                      key="confirm-signout"
                      tone="danger"
                      message="Encerrar sua sessão neste dispositivo?"
                      confirmLabel="Sair"
                      onConfirm={() => void signOut()}
                      onCancel={() => setConfirmSignOut(false)}
                    />
                  ) : (
                    <button
                      key="signout-trigger"
                      type="button"
                      onClick={() => setConfirmSignOut(true)}
                      className={buttonClass('secondary', 'sm')}
                    >
                      <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Sair da conta
                    </button>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border px-5 py-3 font-mono text-[10px] uppercase tracking-[0.1em] text-text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3 w-3" strokeWidth={1.75} />
              Sign-ups desativados
            </span>
            <span>{deviceLabel}</span>
          </div>
        </section>

        {/* JSON Export Backup */}
        <section className="flex flex-col rounded-[8px] border border-border bg-surface">
          <div className="border-b border-border px-5 py-3.5">
            <SectionLabel>Backup portável</SectionLabel>
          </div>

          <div className="flex flex-1 flex-col gap-5 px-5 py-5">
            <div className="space-y-1.5">
              <h2 className="font-serif text-3xl leading-tight text-text-hero">
                Exportar cópia JSON
              </h2>
              <p className="text-sm leading-relaxed text-text-muted">
                Baixe uma cópia de segurança em{' '}
                <code className="rounded-[4px] border border-border bg-bg px-1.5 py-0.5 font-mono text-xs text-text-hero">
                  {SNAPSHOT_FILENAME}
                </code>{' '}
                com todas as metas e lançamentos sincronizados, pronta para arquivar no iCloud Drive.
              </p>
            </div>

            <div className="mt-auto flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => handleExport('save')}
                disabled={exporting}
                className={buttonClass('secondary')}
              >
                <Download className="h-4 w-4" strokeWidth={1.75} />
                {exporting ? 'Gerando...' : 'Exportar JSON'}
              </button>

              {shareSupported && (
                <button
                  type="button"
                  onClick={() => handleExport('share')}
                  disabled={exporting}
                  className={buttonClass('secondary')}
                >
                  <Share2 className="h-4 w-4" strokeWidth={1.75} />
                  Salvar em Arquivos
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border px-5 py-3 font-mono text-[10px] uppercase tracking-[0.1em] text-text-muted">
            <span>Refetch em visibilitychange</span>
            <span>saulgabriel / v{SNAPSHOT_SCHEMA_VERSION}</span>
          </div>
        </section>
      </div>
    </PageTransition>
  );
}
