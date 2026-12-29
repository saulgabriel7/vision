/**
 * Vision — Board: goal details drawer (explicit draft editing)
 * Author: saulgabriel
 */

import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { AnimatePresence } from 'motion/react';
import { ImagePlus, Sparkles, Trash2, X } from 'lucide-react';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  MAX_RAW_IMAGE_BYTES,
  compressImageToWebP,
} from '../../db';
import { useImageUrl } from '../../hooks/useImageUrl';
import { coverGenerationService } from '../../services';
import type { GoalCategory, GoalPriority, VisionGoal, YearMonth } from '../../types';
import {
  DEFAULT_END_MONTH,
  GOAL_CATEGORY_OPTIONS,
  PRIORITY_OPTIONS,
  calculateGoalMetrics,
  formatFullDate,
  formatGoalIndex,
  formatMonthYear,
  formatMonthsDelta,
  formatPercentPTBR,
  monthDiff,
  projectCompletionMonth,
} from '../../utils';
import { useAuth } from '../AuthContext';
import { useData, type CoverImageInput, type GoalInput } from '../DataContext';
import { useToast } from '../Toast';
import {
  DrawerShell,
  Field,
  GoalCover,
  InlineConfirm,
  Money,
  MoneyInput,
  MonthYearSelect,
  PaceBadge,
  ProgressBar,
  SectionLabel,
  SelectBox,
  buttonClass,
  iconButton,
  inputClass,
  monoLabel,
  textareaClass,
} from '../ui';

interface GoalDraft {
  title: string;
  subtitle: string;
  category: GoalCategory;
  targetCents: number;
  currentCents: number;
  targetDate: YearMonth;
  plannedMonthlyCents: number;
  priority: GoalPriority;
  why: string;
}

type CoverState =
  | { kind: 'keep' }
  | { kind: 'remove' }
  | { kind: 'replace'; image: CoverImageInput; previewUrl: string };

function goalToDraft(goal: VisionGoal | null): GoalDraft {
  if (!goal) {
    return {
      title: '',
      subtitle: '',
      category: 'viagem',
      targetCents: 0,
      currentCents: 0,
      targetDate: DEFAULT_END_MONTH,
      plannedMonthlyCents: 0,
      priority: 'media',
      why: '',
    };
  }
  return {
    title: goal.title,
    subtitle: goal.subtitle ?? '',
    category: goal.category,
    targetCents: goal.targetCents,
    currentCents: goal.currentCents,
    targetDate: goal.targetDate,
    plannedMonthlyCents: goal.plannedMonthlyCents ?? 0,
    priority: goal.priority,
    why: goal.why ?? '',
  };
}

function draftsEqual(a: GoalDraft, b: GoalDraft, mode: 'create' | 'edit'): boolean {
  return (
    a.title === b.title &&
    a.subtitle === b.subtitle &&
    a.category === b.category &&
    a.targetCents === b.targetCents &&
    (mode === 'edit' || a.currentCents === b.currentCents) &&
    a.targetDate === b.targetDate &&
    a.plannedMonthlyCents === b.plannedMonthlyCents &&
    a.priority === b.priority &&
    a.why === b.why
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

interface GoalDrawerProps {
  mode: 'create' | 'edit';
  goal: VisionGoal | null;
  position: number;
  onClose: () => void;
  onRequestAporte: (goalId: string) => void;
}

export function GoalDrawer({ mode, goal, position, onClose, onRequestAporte }: GoalDrawerProps) {
  const { session } = useAuth();
  const { createGoal, updateGoal, deleteGoal, transactions, referenceMonth, generatingCoverGoalIds } =
    useData();
  const { notify } = useToast();
  const ids = {
    title: useId(),
    heading: useId(),
    subtitle: useId(),
    category: useId(),
    target: useId(),
    current: useId(),
    planned: useId(),
    priority: useId(),
    why: useId(),
    file: useId(),
    sim: useId(),
  };

  const [baseline, setBaseline] = useState<GoalDraft>(() => goalToDraft(goal));
  const [draft, setDraft] = useState<GoalDraft>(() => goalToDraft(goal));
  const [cover, setCover] = useState<CoverState>({ kind: 'keep' });
  const [compressing, setCompressing] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [simTouched, setSimTouched] = useState(false);
  const [simMonthly, setSimMonthly] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<string | null>(null);

  const storedCoverUrl = useImageUrl(goal?.imageId);
  const coverUrl =
    cover.kind === 'replace' ? cover.previewUrl : cover.kind === 'remove' ? null : storedCoverUrl;

  const setPreview = (url: string | null) => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = url;
  };

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  const update = <K extends keyof GoalDraft>(key: K, value: GoalDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setConfirmClose(false);
  };

  const dirty = !draftsEqual(draft, baseline, mode) || cover.kind !== 'keep';
  const titleError = draft.title.trim() ? null : 'Dê um nome a esta meta.';
  const targetError = draft.targetCents > 0 ? null : 'Informe um valor alvo maior que zero.';
  const valid = !titleError && !targetError;

  // Live current amount: in edit mode progress only changes through contributions
  const currentCents = mode === 'edit' && goal ? goal.currentCents : draft.currentCents;

  const previewGoal: VisionGoal = useMemo(
    () => ({
      id: goal?.id ?? 'draft',
      title: draft.title,
      category: draft.category,
      targetCents: draft.targetCents,
      currentCents,
      startDate: goal?.startDate ?? referenceMonth,
      targetDate: draft.targetDate,
      plannedMonthlyCents: draft.plannedMonthlyCents || undefined,
      priority: draft.priority,
      order: goal?.order ?? 0,
      archived: false,
      createdAt: goal?.createdAt ?? '',
      updatedAt: goal?.updatedAt ?? '',
    }),
    [goal, draft, currentCents, referenceMonth],
  );
  const metrics = calculateGoalMetrics(previewGoal, referenceMonth);

  const simValue = simTouched ? simMonthly : metrics.requiredMonthlyCents;
  const simCompletion =
    metrics.remainingCents > 0
      ? projectCompletionMonth(metrics.remainingCents, simValue, referenceMonth)
      : null;
  const simDelta = simCompletion ? monthDiff(draft.targetDate, simCompletion) : null;

  const history = useMemo(
    () =>
      goal
        ? transactions
            .filter((t) => t.type === 'aporte_meta' && t.goalId === goal.id)
            .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        : [],
    [transactions, goal],
  );
  const historyTotal = history.reduce((sum, t) => sum + t.amountCents, 0);

  const attemptClose = () => {
    if (saving) return;
    if (dirty) {
      setConfirmClose(true);
      return;
    }
    onClose();
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ALLOWED_UPLOAD_MIME_TYPES.includes(file.type.toLowerCase())) {
      notify('Formato não suportado. Envie JPEG, PNG, WebP ou HEIC.', 'danger');
      return;
    }
    if (file.size > MAX_RAW_IMAGE_BYTES) {
      notify('A imagem excede o limite de 15 MB.', 'danger');
      return;
    }
    setCompressing(true);
    try {
      const result = await compressImageToWebP(file);
      const previewUrl = URL.createObjectURL(result.blob);
      setPreview(previewUrl);
      setCover({ kind: 'replace', image: { ...result, originalName: file.name }, previewUrl });
      setConfirmClose(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Não foi possível processar a imagem.', 'danger');
    } finally {
      setCompressing(false);
    }
  };

  const removeCover = () => {
    setPreview(null);
    setCover(goal?.imageId ? { kind: 'remove' } : { kind: 'keep' });
  };

  const handleGenerateAiCover = async () => {
    const trimmedTitle = draft.title.trim();
    if (!trimmedTitle) {
      setShowErrors(true);
      notify('Informe o título da meta antes de gerar a capa com IA.', 'danger');
      return;
    }
    if (!session?.access_token) {
      notify('Sessão indisponível para gerar capa com IA.', 'danger');
      return;
    }
    setGeneratingAi(true);
    try {
      const result = await coverGenerationService.generateCoverBlob({
        title: trimmedTitle,
        category: draft.category,
        why: draft.why,
        accessToken: session.access_token,
      });
      const previewUrl = URL.createObjectURL(result.blob);
      setPreview(previewUrl);
      setCover({
        kind: 'replace',
        image: {
          blob: result.blob,
          mimeType: result.mimeType,
          width: result.width,
          height: result.height,
          sizeBytes: result.sizeBytes,
          originalName: result.originalName,
        },
        previewUrl,
      });
      setConfirmClose(false);
      notify('Capa gerada com Cloudflare Workers AI. Salve para aplicar.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Não foi possível gerar a capa com IA.', 'danger');
    } finally {
      setGeneratingAi(false);
    }
  };

  const discard = () => {
    setDraft(baseline);
    setPreview(null);
    setCover({ kind: 'keep' });
    setShowErrors(false);
    setConfirmClose(false);
  };

  const toInput = (): GoalInput => ({
    title: draft.title,
    subtitle: draft.subtitle,
    category: draft.category,
    targetCents: draft.targetCents,
    currentCents: draft.currentCents,
    targetDate: draft.targetDate,
    plannedMonthlyCents: draft.plannedMonthlyCents,
    priority: draft.priority,
    why: draft.why,
  });

  const save = async () => {
    if (!valid) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    try {
      if (mode === 'create') {
        await createGoal(toInput(), cover.kind === 'replace' ? cover.image : null);
        notify('Meta criada no Vision Board 2027.');
        onClose();
        return;
      }
      if (!goal) return;
      await updateGoal(
        goal.id,
        toInput(),
        cover.kind === 'replace' ? { kind: 'replace', image: cover.image } : cover,
      );
      setBaseline(draft);
      setCover({ kind: 'keep' });
      setPreview(null);
      setShowErrors(false);
      notify('Alterações salvas.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Não foi possível salvar.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!goal) return;
    setSaving(true);
    try {
      await deleteGoal(goal.id);
      notify('Meta excluída. Os aportes permanecem no Caixa.');
      onClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Não foi possível excluir.', 'danger');
      setSaving(false);
    }
  };

  const isGeneratingBg = Boolean(goal && generatingCoverGoalIds.has(goal.id));
  const coverInfo = generatingAi || isGeneratingBg
    ? 'Gerando capa 4:3 via Cloudflare AI'
    : compressing
      ? 'Comprimindo para WebP 4:3'
      : cover.kind === 'replace'
        ? `${cover.image.mimeType === 'image/webp' ? 'WebP' : 'JPEG'} · ${cover.image.width}×${cover.image.height} · ${formatBytes(cover.image.sizeBytes)} · não salva`
        : cover.kind === 'remove'
          ? 'Capa será removida ao salvar'
          : coverUrl
            ? '4:3 · armazenada no Supabase'
            : mode === 'create'
              ? 'Gerada automaticamente via IA ao criar'
              : 'Proporção 4:3 · WebP automático';

  const header = (
    <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-7">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted tabular-nums">
            {formatGoalIndex(position, draft)}
          </span>
          {mode === 'edit' && draft.targetCents > 0 && <PaceBadge status={metrics.status} />}
        </div>
        <h2
          id={ids.heading}
          className="truncate font-serif text-3xl leading-tight tracking-tight text-text-hero"
        >
          {draft.title.trim() || (mode === 'create' ? 'Nova meta de 2027' : 'Meta sem título')}
        </h2>
      </div>
      <button type="button" onClick={attemptClose} aria-label="Fechar detalhes" className={iconButton}>
        <X className="h-4 w-4" strokeWidth={1.75} />
      </button>
    </div>
  );

  const footer = confirmClose ? (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-text-hero">Há alterações não salvas nesta meta.</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setConfirmClose(false)}
          className={buttonClass('secondary')}
          autoFocus
        >
          Continuar editando
        </button>
        <button type="button" onClick={onClose} className={buttonClass('danger')}>
          Descartar e fechar
        </button>
      </div>
    </div>
  ) : (
    <div className="flex items-center justify-between gap-3">
      <span className={`${monoLabel} hidden sm:inline`}>
        {dirty ? 'Rascunho com alterações' : mode === 'create' ? 'Rascunho' : 'Sem alterações'}
      </span>
      <div className="flex w-full gap-2 sm:w-auto">
        <button
          type="button"
          onClick={discard}
          disabled={!dirty || saving}
          className={`${buttonClass('secondary')} flex-1 sm:flex-none`}
        >
          Descartar
        </button>
        <button
          type="button"
          onClick={save}
          disabled={saving || compressing || generatingAi || (mode === 'edit' && !dirty)}
          className={`${buttonClass('primary')} flex-1 sm:flex-none`}
        >
          {mode === 'create' ? 'Criar meta' : 'Salvar alterações'}
        </button>
      </div>
    </div>
  );

  return (
    <DrawerShell labelledBy={ids.heading} onRequestClose={attemptClose} header={header} footer={footer}>
      <div className="space-y-10 px-5 py-6 sm:px-7">
        {/* Cover */}
        <section className="space-y-3" aria-label="Capa">
          <SectionLabel>Capa 4:3</SectionLabel>
          <div className="overflow-hidden rounded-[8px] border border-border">
            <GoalCover
              url={coverUrl}
              category={draft.category}
              alt={`Capa da meta ${draft.title}`}
              generating={generatingAi || isGeneratingBg}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              id={ids.file}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              className="sr-only"
              tabIndex={-1}
              onChange={handleFile}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={compressing || generatingAi}
              className={buttonClass('secondary', 'sm')}
            >
              <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.75} />
              {coverUrl ? 'Trocar capa' : 'Enviar capa'}
            </button>
            <button
              type="button"
              onClick={handleGenerateAiCover}
              disabled={compressing || generatingAi || isGeneratingBg}
              className={buttonClass('secondary', 'sm')}
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
              {generatingAi ? 'Gerando...' : coverUrl ? 'Regenerar com IA' : 'Gerar com IA'}
            </button>
            {coverUrl && (
              <button
                type="button"
                onClick={removeCover}
                disabled={generatingAi}
                className={buttonClass('ghost', 'sm')}
              >
                Remover capa
              </button>
            )}
            <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.1em] text-text-muted tabular-nums">
              {coverInfo}
            </span>
          </div>
        </section>

        {/* Fields */}
        <section className="space-y-5" aria-label="Dados da meta">
          <SectionLabel>Dados da meta</SectionLabel>
          <Field label="Título" htmlFor={ids.title} error={showErrors ? titleError : null}>
            <input
              id={ids.title}
              type="text"
              value={draft.title}
              maxLength={80}
              onChange={(event) => update('title', event.target.value)}
              placeholder="Ex.: Viagem de inverno"
              aria-invalid={(showErrors && Boolean(titleError)) || undefined}
              className={inputClass}
              data-autofocus={mode === 'create' ? '' : undefined}
            />
          </Field>

          <Field label="Linha de apoio (opcional)" htmlFor={ids.subtitle}>
            <input
              id={ids.subtitle}
              type="text"
              value={draft.subtitle}
              maxLength={60}
              onChange={(event) => update('subtitle', event.target.value)}
              placeholder="Ex.: Ushuaia e El Calafate"
              className={inputClass}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Categoria" htmlFor={ids.category}>
              <SelectBox
                id={ids.category}
                value={draft.category}
                onChange={(event) => update('category', event.target.value as GoalCategory)}
              >
                {GOAL_CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </SelectBox>
            </Field>
            <Field label="Prioridade" htmlFor={ids.priority}>
              <SelectBox
                id={ids.priority}
                value={draft.priority}
                onChange={(event) => update('priority', event.target.value as GoalPriority)}
              >
                {PRIORITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </SelectBox>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Valor alvo" htmlFor={ids.target} error={showErrors ? targetError : null}>
              <MoneyInput
                id={ids.target}
                value={draft.targetCents}
                onChange={(cents) => update('targetCents', cents)}
                invalid={showErrors && Boolean(targetError)}
              />
            </Field>
            <Field label="Prazo">
              <MonthYearSelect
                idPrefix="goal-deadline"
                value={draft.targetDate}
                onChange={(value) => update('targetDate', value)}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {mode === 'create' ? (
              <Field
                label="Já guardado (opcional)"
                htmlFor={ids.current}
                hint="Valor já reservado para esta meta."
              >
                <MoneyInput
                  id={ids.current}
                  value={draft.currentCents}
                  onChange={(cents) => update('currentCents', cents)}
                />
              </Field>
            ) : (
              <Field label="Acumulado" hint="Muda apenas por meio de aportes.">
                <div className="flex h-10 items-center rounded-[6px] border border-dashed border-border px-3 text-sm">
                  <Money cents={currentCents} className="text-text-hero" />
                </div>
              </Field>
            )}
            <Field
              label="Aporte planejado (opcional)"
              htmlFor={ids.planned}
              hint="Usado para projetar o ritmo sem histórico."
            >
              <MoneyInput
                id={ids.planned}
                value={draft.plannedMonthlyCents}
                onChange={(cents) => update('plannedMonthlyCents', cents)}
              />
            </Field>
          </div>

          <Field label="Por que essa meta importa em 2027" htmlFor={ids.why}>
            <textarea
              id={ids.why}
              value={draft.why}
              maxLength={400}
              onChange={(event) => update('why', event.target.value)}
              placeholder="Escreva o propósito em uma ou duas frases."
              className={`${textareaClass} font-serif text-lg leading-snug`}
            />
          </Field>
        </section>

        {/* Progress + contribution */}
        {mode === 'edit' && goal && (
          <section className="space-y-4" aria-label="Progresso">
            <SectionLabel
              aside={
                <button
                  type="button"
                  onClick={() => onRequestAporte(goal.id)}
                  className={buttonClass('secondary', 'sm')}
                >
                  + Aportar
                </button>
              }
            >
              Progresso
            </SectionLabel>
            <div className="space-y-3 rounded-[8px] border border-border px-4 py-4">
              <div className="flex items-baseline justify-between gap-3">
                <div className="text-base">
                  <Money cents={currentCents} className="text-text-hero" />
                  <span className="font-mono text-text-muted"> / </span>
                  <Money cents={draft.targetCents} className="text-text-muted" />
                </div>
                <span className="font-mono text-sm text-text-hero tabular-nums">
                  {formatPercentPTBR(metrics.progressPercent)}
                </span>
              </div>
              <ProgressBar percent={metrics.progressPercent} ticks label="Progresso da meta" />
              <div className="flex flex-wrap justify-between gap-2 font-mono text-[11px] text-text-muted tabular-nums">
                <span>
                  Faltam <Money cents={metrics.remainingCents} />
                </span>
                <span>
                  {metrics.monthsRemaining} {metrics.monthsRemaining === 1 ? 'mês' : 'meses'} até{' '}
                  {formatMonthYear(draft.targetDate)}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Milestones */}
        <section className="space-y-4" aria-label="Marcos">
          <SectionLabel>Marcos intermediários</SectionLabel>
          <ol className="divide-y divide-border rounded-[8px] border border-border">
            {metrics.milestones.map((milestone) => (
              <li
                key={milestone.percent}
                className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-4 px-4 py-3"
              >
                <span
                  className={`font-mono text-lg tabular-nums ${
                    milestone.reached ? 'text-milestone' : 'text-text-hero'
                  }`}
                >
                  {milestone.percent}%
                </span>
                <div className="min-w-0 space-y-1.5">
                  <div className="h-[3px] w-full bg-bg-subtle">
                    <div
                      className={`h-full ${milestone.reached ? 'bg-milestone' : 'bg-accent/70'}`}
                      style={{ width: `${milestone.bandProgress * 100}%` }}
                    />
                  </div>
                  <Money cents={milestone.thresholdCents} className="text-xs text-text-muted" />
                </div>
                <span
                  className={`text-right font-mono text-[10px] uppercase tracking-[0.1em] ${
                    milestone.reached ? 'text-milestone' : 'text-text-muted'
                  }`}
                >
                  {milestone.reached ? (
                    'Alcançado'
                  ) : (
                    <>
                      Faltam
                      <br />
                      <Money cents={milestone.remainingCents} />
                    </>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </section>

        {/* Simulator */}
        <section className="space-y-4" aria-label="Simulador">
          <SectionLabel>Simulador rápido</SectionLabel>
          <div className="space-y-4 rounded-[8px] border border-border bg-bg px-4 py-4">
            <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <Field label="Aporte mensal simulado" htmlFor={ids.sim}>
                <MoneyInput
                  id={ids.sim}
                  value={simValue}
                  onChange={(cents) => {
                    setSimTouched(true);
                    setSimMonthly(cents);
                  }}
                />
              </Field>
              {simTouched && (
                <button
                  type="button"
                  onClick={() => setSimTouched(false)}
                  className={buttonClass('ghost', 'sm')}
                >
                  Usar ritmo necessário
                </button>
              )}
            </div>
            <p className="font-serif text-xl leading-snug text-text-hero">
              {metrics.remainingCents === 0 && draft.targetCents > 0 ? (
                'Meta concluída. Nenhum aporte adicional é necessário.'
              ) : simCompletion ? (
                <>
                  Aportando{' '}
                  <Money cents={simValue} className="text-base" />
                  /mês, concluo em{' '}
                  <span className="font-mono text-base tabular-nums">
                    {formatMonthYear(simCompletion)}
                  </span>
                  .
                </>
              ) : (
                'Informe um aporte mensal para projetar a conclusão.'
              )}
            </p>
            {simDelta !== null && (
              <p
                className={`font-mono text-[11px] uppercase tracking-[0.1em] ${
                  simDelta > 0 ? 'text-danger' : 'text-text-muted'
                }`}
              >
                {formatMonthsDelta(simDelta)} · prazo {formatMonthYear(draft.targetDate)}
              </p>
            )}
          </div>
        </section>

        {/* History */}
        {mode === 'edit' && goal && (
          <section className="space-y-4" aria-label="Histórico de aportes">
            <SectionLabel
              aside={
                history.length > 0 ? (
                  <Money cents={historyTotal} className="text-xs text-text-muted" />
                ) : undefined
              }
            >
              Histórico de aportes
            </SectionLabel>
            {history.length === 0 ? (
              <p className="rounded-[8px] border border-dashed border-border px-4 py-5 text-sm text-text-muted">
                Nenhum aporte registrado ainda. Use + Aportar ou distribua a sobra do mês no Caixa.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-[8px] border border-border">
                {history.map((item) => (
                  <li
                    key={item.id}
                    className="grid grid-cols-[88px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3"
                  >
                    <span className="font-mono text-xs text-text-muted tabular-nums">
                      {formatFullDate(item.date)}
                    </span>
                    <span className="truncate text-sm text-text-hero">{item.description}</span>
                    <Money cents={item.amountCents} sign="plus" className="text-sm text-accent" />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Delete */}
        {mode === 'edit' && goal && (
          <section className="space-y-3 border-t border-border pt-6" aria-label="Excluir meta">
            <AnimatePresence initial={false} mode="wait">
              {confirmDelete ? (
                <InlineConfirm
                  key="confirm"
                  message="Excluir esta meta definitivamente? Os aportes já registrados permanecem no Caixa."
                  confirmLabel="Excluir meta"
                  onConfirm={handleDelete}
                  onCancel={() => setConfirmDelete(false)}
                  busy={saving}
                />
              ) : (
                <button
                  key="trigger"
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-2 text-xs text-text-muted transition-colors hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Excluir meta
                </button>
              )}
            </AnimatePresence>
          </section>
        )}
      </div>
    </DrawerShell>
  );
}
