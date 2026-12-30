/**
 * Vision — Board: goal details drawer (1-step fast creation + personalized HTML reference)
 * Author: saulgabriel
 */

import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ImagePlus,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  MAX_RAW_IMAGE_BYTES,
  compressImageToWebP,
} from '../../db';
import { useImageUrl } from '../../hooks/useImageUrl';
import { coverGenerationService } from '../../services';
import type {
  GoalCategory,
  GoalType,
  VisionGoal,
  YearMonth,
} from '../../types';
import {
  GOAL_CATEGORY_OPTIONS,
  GOAL_TYPE_OPTIONS,
  calculateGoalMetrics,
  formatFullDate,
  formatGoalIndex,
  formatMonthYear,
  formatPercentPTBR,
  getCategoryOption,
  getYearEndMonth,
  isGoalCompleted,
  parseYearMonth,
  projectCompletionMonth,
  resolveGoalType,
  sanitizeReferenceHtml,
  toFriendlyError,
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
  PaceBadge,
  ProgressBar,
  SectionLabel,
  SelectBox,
  buttonClass,
  iconButton,
  inputClass,
  monoLabel,
} from '../ui';

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface GoalDraft {
  title: string;
  subtitle: string;
  goalType: GoalType;
  category: GoalCategory;
  targetCents: number;
  currentCents: number;
  targetCount: number;
  currentCount: number;
  unitLabel: string;
  completedAt: string | null;
  targetDate: YearMonth;
  plannedMonthlyCents: number;
}

type CoverState =
  | { kind: 'keep' }
  | { kind: 'remove' }
  | { kind: 'replace'; image: CoverImageInput; previewUrl: string };

function goalToDraft(goal: VisionGoal | null, referenceMonth: YearMonth): GoalDraft {
  if (!goal) {
    const defaultCategory: GoalCategory = 'viagem';
    const categoryOption = getCategoryOption(defaultCategory);
    return {
      title: '',
      subtitle: '',
      goalType: categoryOption.defaultGoalType,
      category: defaultCategory,
      targetCents: 0,
      currentCents: 0,
      targetCount: 5,
      currentCount: 0,
      unitLabel: categoryOption.defaultUnitLabel ?? '',
      completedAt: null,
      targetDate: getYearEndMonth(parseYearMonth(referenceMonth).year),
      plannedMonthlyCents: 0,
    };
  }
  return {
    title: goal.title,
    subtitle: goal.subtitle ?? '',
    goalType: resolveGoalType(goal),
    category: goal.category,
    targetCents: goal.targetCents,
    currentCents: goal.currentCents,
    targetCount: Math.max(1, goal.targetCount ?? 1),
    currentCount: Math.max(0, goal.currentCount ?? 0),
    unitLabel: goal.unitLabel ?? '',
    completedAt: goal.completedAt ?? null,
    targetDate: goal.targetDate,
    plannedMonthlyCents: goal.plannedMonthlyCents ?? 0,
  };
}

function draftsEqual(a: GoalDraft, b: GoalDraft, mode: 'create' | 'edit'): boolean {
  return (
    a.title === b.title &&
    a.subtitle === b.subtitle &&
    a.goalType === b.goalType &&
    a.category === b.category &&
    a.targetCents === b.targetCents &&
    (mode === 'edit' || a.currentCents === b.currentCents) &&
    a.targetCount === b.targetCount &&
    a.currentCount === b.currentCount &&
    a.unitLabel === b.unitLabel &&
    a.completedAt === b.completedAt &&
    a.plannedMonthlyCents === b.plannedMonthlyCents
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
  onGoalCompleted?: (goal: VisionGoal) => void;
}

export function GoalDrawer({
  mode,
  goal,
  position,
  onClose,
  onRequestAporte,
  onGoalCompleted,
}: GoalDrawerProps) {
  const { session } = useAuth();
  const {
    createGoal,
    updateGoal,
    deleteGoal,
    regenerateGoalGuide,
    toggleGoalCompleted,
    transactions,
    referenceMonth,
    generatingCoverGoalIds,
    generatingGuideGoalIds,
  } = useData();
  const { notify } = useToast();
  const ids = {
    title: useId(),
    heading: useId(),
    subtitle: useId(),
    category: useId(),
    target: useId(),
    current: useId(),
    targetCount: useId(),
    currentCount: useId(),
    unitLabel: useId(),
    planned: useId(),
    file: useId(),
    sim: useId(),
  };

  const [baseline, setBaseline] = useState<GoalDraft>(() => goalToDraft(goal, referenceMonth));
  const [draft, setDraft] = useState<GoalDraft>(() => goalToDraft(goal, referenceMonth));
  const [cover, setCover] = useState<CoverState>({ kind: 'keep' });
  const [compressing, setCompressing] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [regeneratingGuide, setRegeneratingGuide] = useState(false);
  const [saving, setSaving] = useState(false);
  const [quickBusy, setQuickBusy] = useState(false);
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

  const handleCategoryChange = (nextCategory: GoalCategory) => {
    const option = getCategoryOption(nextCategory);
    setDraft((prev) => ({
      ...prev,
      category: nextCategory,
      goalType: option.defaultGoalType,
      unitLabel:
        option.defaultGoalType === 'contador'
          ? prev.unitLabel.trim() || option.defaultUnitLabel || ''
          : prev.unitLabel,
    }));
    setConfirmClose(false);
  };

  const isCreateMode = mode === 'create';
  const isFinancialType = draft.goalType === 'financeiro';
  const isCounterType = draft.goalType === 'contador';
  const isMilestoneType = draft.goalType === 'marco';
  const isZeroTargetFinancialDraft = isFinancialType && draft.targetCents === 0;
  const hasMonetaryTarget = isFinancialType && draft.targetCents > 0;

  const dirty = !draftsEqual(draft, baseline, mode) || cover.kind !== 'keep';
  const titleError = draft.title.trim() ? null : 'Dê um nome a esta meta.';
  const targetCountError =
    isCounterType && draft.targetCount < 1 ? 'Informe uma meta numérica maior ou igual a 1.' : null;
  const valid = !titleError && !targetCountError;

  // Live current amount: in edit mode progress only changes through contributions
  const currentCents = mode === 'edit' && goal ? goal.currentCents : draft.currentCents;

  const previewGoal: VisionGoal = useMemo(
    () => ({
      id: goal?.id ?? 'draft',
      title: draft.title,
      goalType: draft.goalType,
      category: draft.category,
      targetCents: isFinancialType ? draft.targetCents : 0,
      currentCents: isFinancialType ? currentCents : 0,
      targetCount: Math.max(1, Math.trunc(draft.targetCount || 1)),
      currentCount: Math.max(0, Math.trunc(draft.currentCount || 0)),
      unitLabel: draft.unitLabel.trim() || undefined,
      completedAt: draft.completedAt ?? undefined,
      checklistItems: [],
      startDate: goal?.startDate ?? referenceMonth,
      targetDate: draft.targetDate,
      plannedMonthlyCents: draft.plannedMonthlyCents || undefined,
      order: goal?.order ?? 0,
      archived: false,
      createdAt: goal?.createdAt ?? '',
      updatedAt: goal?.updatedAt ?? '',
    }),
    [goal, draft, isFinancialType, currentCents, referenceMonth],
  );
  const metrics = calculateGoalMetrics(previewGoal, referenceMonth);

  const sanitizedReferenceHtml = useMemo(
    () => sanitizeReferenceHtml(goal?.referenceHtml),
    [goal?.referenceHtml],
  );
  const isGeneratingGuide =
    regeneratingGuide || Boolean(goal && generatingGuideGoalIds.has(goal.id));

  const simValue = simTouched ? simMonthly : metrics.requiredMonthlyCents;
  const simCompletion =
    hasMonetaryTarget && metrics.remainingCents > 0
      ? projectCompletionMonth(metrics.remainingCents, simValue, referenceMonth)
      : null;

  const history = useMemo(
    () =>
      goal && hasMonetaryTarget
        ? transactions
            .filter((t) => t.type === 'aporte_meta' && t.goalId === goal.id)
            .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        : [],
    [transactions, goal, hasMonetaryTarget],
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
      notify(toFriendlyError(err, 'Não foi possível processar a imagem.'), 'danger');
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
      notify('Capa gerada. Salve para aplicar.');
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível gerar a capa com IA.'), 'danger');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleRegenerateGuide = async () => {
    if (!goal || isGeneratingGuide) return;
    setRegeneratingGuide(true);
    try {
      await regenerateGoalGuide(goal.id);
      notify('Referência personalizada atualizada.');
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível gerar a referência agora.'), 'danger');
    } finally {
      setRegeneratingGuide(false);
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
    goalType: draft.goalType,
    category: draft.category,
    targetCents: isFinancialType ? draft.targetCents : 0,
    currentCents: isFinancialType ? draft.currentCents : 0,
    targetCount: Math.max(1, Math.trunc(draft.targetCount || 1)),
    currentCount: Math.max(0, Math.trunc(draft.currentCount || 0)),
    unitLabel: draft.unitLabel.trim() || undefined,
    completedAt: draft.completedAt,
    checklistItems: [],
    targetDate: draft.targetDate,
    plannedMonthlyCents: isFinancialType ? draft.plannedMonthlyCents : 0,
    why: undefined,
  });

  const save = async () => {
    if (!valid) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    try {
      if (mode === 'create') {
        await createGoal(toInput(), null);
        notify('Meta criada no Vision Board.');
        onClose();
        return;
      }
      if (!goal) return;
      const wasCompleted = isGoalCompleted(goal);
      await updateGoal(
        goal.id,
        toInput(),
        cover.kind === 'replace' ? { kind: 'replace', image: cover.image } : cover,
      );
      const updatedGoal: VisionGoal = {
        ...goal,
        ...toInput(),
        currentCents: goal.currentCents,
        completedAt: draft.completedAt ?? undefined,
      };
      setBaseline(draft);
      setCover({ kind: 'keep' });
      setPreview(null);
      setShowErrors(false);
      notify('Alterações salvas.');
      if (!wasCompleted && isGoalCompleted(updatedGoal)) {
        onGoalCompleted?.(updatedGoal);
      }
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível salvar as alterações.'), 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggleCompleted = async () => {
    if (!goal || saving || quickBusy) return;
    const type = resolveGoalType(goal);
    const wasCompleted = isGoalCompleted(goal);
    const completedByProgress =
      (type === 'financeiro' &&
        goal.targetCents > 0 &&
        goal.currentCents >= goal.targetCents) ||
      (type === 'contador' &&
        (goal.currentCount ?? 0) >= Math.max(1, goal.targetCount ?? 1));
    if (wasCompleted && completedByProgress && !goal.completedAt) return;

    const nowIso = new Date().toISOString();
    const nextCompletedAt = wasCompleted ? null : nowIso;

    setQuickBusy(true);
    try {
      await toggleGoalCompleted(goal.id);
      setDraft((prev) => ({
        ...prev,
        completedAt: nextCompletedAt,
      }));
      setBaseline((prev) => ({
        ...prev,
        completedAt: nextCompletedAt,
      }));
      const isWishlist =
        goal.category === 'wishlist' && type === 'financeiro' && goal.targetCents === 0;
      notify(
        wasCompleted
          ? isWishlist
            ? `"${goal.title}" voltou para pendente.`
            : `"${goal.title}" reaberta.`
          : isWishlist
            ? `"${goal.title}" marcada como adquirida.`
            : `"${goal.title}" concluída.`,
      );
      if (!wasCompleted) {
        onGoalCompleted?.({
          ...goal,
          completedAt: nowIso,
        });
      }
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível atualizar a meta.'), 'danger');
    } finally {
      setQuickBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!goal) return;
    setSaving(true);
    try {
      await deleteGoal(goal.id);
      notify(
        hasMonetaryTarget
          ? 'Meta excluída. Os aportes permanecem no histórico.'
          : 'Meta excluída.',
      );
      onClose();
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível excluir a meta.'), 'danger');
      setSaving(false);
    }
  };

  const handleCreateKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter') return;
    const target = event.target as HTMLElement | null;
    if (!target || target.tagName !== 'INPUT') return;
    event.preventDefault();
    void save();
  };

  const isGeneratingBg = Boolean(goal && generatingCoverGoalIds.has(goal.id));
  const coverInfo =
    generatingAi || isGeneratingBg
      ? 'Gerando capa 4:3...'
      : compressing
        ? 'Comprimindo para WebP 4:3'
        : cover.kind === 'replace'
          ? `${cover.image.mimeType === 'image/webp' ? 'WebP' : 'JPEG'} · ${cover.image.width}×${cover.image.height} · ${formatBytes(cover.image.sizeBytes)} · não salva`
          : cover.kind === 'remove'
            ? 'Capa será removida ao salvar'
            : coverUrl
              ? 'Proporção 4:3'
              : 'Proporção 4:3 · WebP automático';

  const header = (
    <div className="border-b border-border px-5 py-4 sm:px-7">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted tabular-nums">
              {formatGoalIndex(position, draft)}
            </span>
            {mode === 'edit' && <PaceBadge status={metrics.status} />}
          </div>
          <h2
            id={ids.heading}
            className="truncate font-serif text-3xl leading-tight tracking-tight text-text-hero"
          >
            {draft.title.trim() || (isCreateMode ? 'Nova meta' : 'Meta sem título')}
          </h2>
        </div>
        <button
          type="button"
          onClick={attemptClose}
          aria-label="Fechar detalhes"
          className={iconButton}
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

      {!isCreateMode && goal && (
        <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2 border-t border-border/80 pt-3">
          {(() => {
            const liveCompleted = isGoalCompleted(goal);
            const liveType = resolveGoalType(goal);
            const lockedByProgress =
              liveCompleted &&
              !goal.completedAt &&
              ((liveType === 'financeiro' &&
                goal.targetCents > 0 &&
                goal.currentCents >= goal.targetCents) ||
                (liveType === 'contador' &&
                  (goal.currentCount ?? 0) >= Math.max(1, goal.targetCount ?? 1)));

            return (
              <button
                type="button"
                onClick={() => void handleQuickToggleCompleted()}
                disabled={saving || quickBusy || lockedByProgress}
                aria-pressed={liveCompleted}
                className={`inline-flex h-7 items-center gap-1.5 rounded-[6px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors disabled:opacity-60 ${
                  liveCompleted
                    ? 'border-milestone/50 bg-milestone/10 text-milestone hover:border-milestone'
                    : 'border-border bg-surface-elevated text-text-hero hover:border-accent hover:text-accent'
                }`}
              >
                <Check aria-hidden="true" className="h-3 w-3" strokeWidth={1.75} />
                <span>{liveCompleted ? 'Concluída' : 'Concluir meta'}</span>
              </button>
            );
          })()}
        </div>
      )}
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
  ) : isCreateMode ? (
    <div className="space-y-3">
      <p className="font-mono text-[11px] text-text-muted">
        Capa 4:3 e referência personalizada serão geradas automaticamente com IA ao salvar.
      </p>
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className={buttonClass('ghost')}
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className={buttonClass('primary')}
        >
          {saving ? 'Criando...' : 'Criar meta'}
        </button>
      </div>
    </div>
  ) : (
    <div className="flex items-center justify-between gap-3">
      <span className={`${monoLabel} hidden sm:inline`}>
        {dirty ? 'Rascunho com alterações' : 'Sem alterações'}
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
          onClick={() => void save()}
          disabled={saving || compressing || generatingAi || !dirty}
          className={`${buttonClass('primary')} flex-1 sm:flex-none`}
        >
          Salvar alterações
        </button>
      </div>
    </div>
  );

  return (
    <DrawerShell labelledBy={ids.heading} onRequestClose={attemptClose} header={header} footer={footer}>
      {isCreateMode ? (
        <div className="space-y-6 px-5 py-6 sm:px-7" onKeyDown={handleCreateKeyDown}>
          {/* 1. Prominent editorial title */}
          <section className="space-y-3" aria-label="Título da meta">
            <label
              htmlFor={ids.title}
              className="block font-serif text-2xl leading-tight tracking-tight text-text-hero sm:text-[1.75rem]"
            >
              Qual é a sua próxima meta?
            </label>
            <input
              id={ids.title}
              type="text"
              value={draft.title}
              maxLength={80}
              onChange={(event) => update('title', event.target.value)}
              placeholder="Ex.: Praticar 5 corridas de 5km, Viajar para o Japão..."
              aria-invalid={(showErrors && Boolean(titleError)) || undefined}
              className={`${inputClass} h-12 text-[15px]`}
              data-autofocus=""
            />
            {showErrors && titleError && (
              <p role="alert" className="text-xs text-danger">
                {titleError}
              </p>
            )}
          </section>

          {/* 2. Category (automatically syncs tracking mode) + Como acompanhar */}
          <section className="space-y-4" aria-label="Categoria e acompanhamento">
            <Field
              label="Categoria"
              htmlFor={ids.category}
              hint="Define o formato de acompanhamento automaticamente — ajuste abaixo se preferir."
            >
              <SelectBox
                id={ids.category}
                value={draft.category}
                onChange={(event) => handleCategoryChange(event.target.value as GoalCategory)}
              >
                {GOAL_CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </SelectBox>
            </Field>

            <div className="space-y-2">
              <span className={monoLabel}>Como acompanhar</span>
              <div
                role="radiogroup"
                aria-label="Como acompanhar"
                className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-[6px] border border-border bg-surface"
              >
                {GOAL_TYPE_OPTIONS.map((option) => {
                  const active = draft.goalType === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => update('goalType', option.value)}
                      className={`relative flex h-10 items-center justify-center gap-1.5 bg-transparent px-2 font-mono text-[11px] uppercase tracking-[0.06em] transition-colors ${
                        active
                          ? 'font-medium text-text-hero'
                          : 'text-text-muted hover:text-text-hero'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="goal-type-active"
                          aria-hidden="true"
                          transition={{ duration: 0.24, ease: EASE }}
                          className="absolute inset-0 bg-surface-elevated"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className={`relative z-10 h-1.5 w-1.5 shrink-0 transition-colors ${
                          active ? 'bg-accent' : 'border border-text-muted/50'
                        }`}
                      />
                      <span className="relative z-10 truncate">{option.createLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 3. Contextual field according to selected format */}
          <AnimatePresence mode="wait" initial={false}>
            {(isFinancialType || isCounterType) && (
              <motion.section
                key={draft.goalType}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASE }}
                className="space-y-4 border-t border-border pt-5"
                aria-label="Detalhe do acompanhamento"
              >
                {isFinancialType && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Valor alvo (opcional)"
                      htmlFor={ids.target}
                      hint="Deixe zero se ainda não quiser definir valor."
                    >
                      <MoneyInput
                        id={ids.target}
                        value={draft.targetCents}
                        onChange={(cents) => update('targetCents', cents)}
                      />
                    </Field>
                    <AnimatePresence initial={false}>
                      {draft.targetCents > 0 && (
                        <motion.div
                          key="initial-saved-field"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.2, ease: EASE }}
                        >
                          <Field
                            label="Já guardado (opcional)"
                            htmlFor={ids.current}
                            hint="Saldo inicial reservado para esta meta."
                          >
                            <MoneyInput
                              id={ids.current}
                              value={draft.currentCents}
                              onChange={(cents) => update('currentCents', cents)}
                            />
                          </Field>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {isCounterType && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Meta numérica"
                      htmlFor={ids.targetCount}
                      error={showErrors ? targetCountError : null}
                    >
                      <input
                        id={ids.targetCount}
                        type="number"
                        min={1}
                        step={1}
                        value={draft.targetCount}
                        onChange={(event) => {
                          const next = Number.parseInt(event.target.value, 10);
                          update('targetCount', Number.isFinite(next) ? Math.max(1, next) : 1);
                        }}
                        className={`${inputClass} font-mono tabular-nums`}
                      />
                    </Field>
                    <Field label="Unidade" htmlFor={ids.unitLabel}>
                      <input
                        id={ids.unitLabel}
                        type="text"
                        maxLength={24}
                        value={draft.unitLabel}
                        onChange={(event) => update('unitLabel', event.target.value)}
                        placeholder="Ex.: corridas, livros, treinos"
                        className={inputClass}
                      />
                    </Field>
                  </div>
                )}
              </motion.section>
            )}
          </AnimatePresence>
        </div>
      ) : (
        <div className="space-y-10 px-5 py-6 sm:px-7">
          {/* Cover (edit mode only) */}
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

          {/* Personalized HTML Reference Guide */}
          {goal && (
            <section className="space-y-3" aria-label="Referência da meta">
              <SectionLabel
                aside={
                  <button
                    type="button"
                    onClick={() => void handleRegenerateGuide()}
                    disabled={isGeneratingGuide}
                    className={buttonClass('secondary', 'sm')}
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isGeneratingGuide ? 'animate-spin' : ''}`}
                      strokeWidth={1.75}
                    />
                    {isGeneratingGuide
                      ? 'Gerando...'
                      : sanitizedReferenceHtml
                        ? 'Regenerar referência'
                        : 'Gerar referência'}
                  </button>
                }
              >
                Referência personalizada
              </SectionLabel>

              <AnimatePresence mode="wait" initial={false}>
                {isGeneratingGuide ? (
                  <motion.div
                    key="guide-loading"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2, ease: EASE }}
                    className="space-y-3 rounded-[8px] border border-border bg-bg px-4 py-5"
                  >
                    <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.1em] text-text-muted">
                      <Sparkles className="h-3.5 w-3.5 animate-pulse text-accent" strokeWidth={1.75} />
                      <span>Montando referência personalizada...</span>
                    </div>
                    <div className="space-y-2" aria-hidden="true">
                      <div className="editorial-shimmer h-3.5 w-4/5 rounded-[4px]" />
                      <div className="editorial-shimmer h-3 w-full rounded-[4px]" />
                      <div className="editorial-shimmer h-3 w-2/3 rounded-[4px]" />
                    </div>
                  </motion.div>
                ) : sanitizedReferenceHtml ? (
                  <motion.div
                    key="guide-content"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.32, ease: EASE }}
                    className="goal-reference-html rounded-[8px] border border-border bg-bg px-4 py-4"
                    dangerouslySetInnerHTML={{ __html: sanitizedReferenceHtml }}
                  />
                ) : (
                  <motion.div
                    key="guide-empty"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2, ease: EASE }}
                    className="flex flex-col gap-3 rounded-[8px] border border-dashed border-border bg-bg px-4 py-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="text-sm text-text-muted">
                      Nenhuma referência personalizada gerada para esta meta ainda.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleRegenerateGuide()}
                      className={`${buttonClass('secondary', 'sm')} shrink-0 self-start sm:self-auto`}
                    >
                      <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Gerar agora
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          )}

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
                placeholder={
                  isCounterType
                    ? 'Ex.: Praticar 5 corridas de 5km'
                    : isMilestoneType
                      ? 'Ex.: Matricular na academia'
                      : 'Ex.: Viagem de inverno'
                }
                aria-invalid={(showErrors && Boolean(titleError)) || undefined}
                className={inputClass}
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

            <Field
              label="Categoria"
              htmlFor={ids.category}
              hint="Alterar a categoria ajusta o formato de acompanhamento automaticamente."
            >
              <SelectBox
                id={ids.category}
                value={draft.category}
                onChange={(event) => handleCategoryChange(event.target.value as GoalCategory)}
              >
                {GOAL_CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </SelectBox>
            </Field>

            <Field label="Como acompanhar">
              <div
                role="radiogroup"
                aria-label="Como acompanhar"
                className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-[6px] border border-border bg-surface"
              >
                {GOAL_TYPE_OPTIONS.map((option) => {
                  const active = draft.goalType === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => update('goalType', option.value)}
                      className={`relative flex h-9 items-center justify-center gap-1.5 bg-transparent px-2 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors ${
                        active
                          ? 'font-medium text-text-hero'
                          : 'text-text-muted hover:text-text-hero'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="goal-type-active"
                          aria-hidden="true"
                          transition={{ duration: 0.24, ease: EASE }}
                          className="absolute inset-0 bg-surface-elevated"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className={`relative z-10 h-1.5 w-1.5 shrink-0 transition-colors ${
                          active ? 'bg-accent' : 'border border-text-muted/50'
                        }`}
                      />
                      <span className="relative z-10 truncate">{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </Field>

            <AnimatePresence mode="wait" initial={false}>
              {isFinancialType && (
                <motion.div
                  key="edit-financial-fields"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: EASE }}
                  className="space-y-5"
                >
                  <Field
                    label="Valor alvo (opcional)"
                    htmlFor={ids.target}
                    hint="Deixe zero se não quiser definir valor."
                  >
                    <MoneyInput
                      id={ids.target}
                      value={draft.targetCents}
                      onChange={(cents) => update('targetCents', cents)}
                    />
                  </Field>

                  {hasMonetaryTarget ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Reservado" hint="Muda apenas por meio de aportes.">
                        <div className="flex h-10 items-center rounded-[6px] border border-dashed border-border px-3 text-sm">
                          <Money cents={currentCents} className="text-text-hero" />
                        </div>
                      </Field>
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
                  ) : isZeroTargetFinancialDraft ? (
                    <div className="flex items-center justify-between gap-3 rounded-[6px] border border-border bg-bg px-4 py-3">
                      <div>
                        <div className={monoLabel}>Status da meta</div>
                        <p className="mt-0.5 text-xs text-text-muted">
                          {draft.completedAt ? 'Meta concluída.' : 'Sem valor definido.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-pressed={Boolean(draft.completedAt)}
                        onClick={() =>
                          update('completedAt', draft.completedAt ? null : new Date().toISOString())
                        }
                        className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[6px] border px-3 text-xs font-medium transition-colors ${
                          draft.completedAt
                            ? 'border-milestone/50 bg-milestone/10 text-milestone'
                            : 'border-border bg-surface-elevated text-text-hero hover:border-accent hover:text-accent'
                        }`}
                      >
                        {draft.completedAt && <Check className="h-3.5 w-3.5" strokeWidth={1.75} />}
                        {draft.completedAt
                          ? draft.category === 'wishlist'
                            ? 'Adquirida'
                            : 'Concluída'
                          : draft.category === 'wishlist'
                            ? 'Marcar adquirida'
                            : 'Marcar concluída'}
                      </button>
                    </div>
                  ) : null}
                </motion.div>
              )}

              {isCounterType && (
                <motion.div
                  key="edit-counter-fields"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: EASE }}
                  className="space-y-5"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Meta numérica"
                      htmlFor={ids.targetCount}
                      error={showErrors ? targetCountError : null}
                    >
                      <input
                        id={ids.targetCount}
                        type="number"
                        min={1}
                        step={1}
                        value={draft.targetCount}
                        onChange={(event) => {
                          const next = Number.parseInt(event.target.value, 10);
                          update('targetCount', Number.isFinite(next) ? Math.max(1, next) : 1);
                        }}
                        className={`${inputClass} font-mono tabular-nums`}
                      />
                    </Field>
                    <Field label="Unidade" htmlFor={ids.unitLabel}>
                      <input
                        id={ids.unitLabel}
                        type="text"
                        maxLength={24}
                        value={draft.unitLabel}
                        onChange={(event) => update('unitLabel', event.target.value)}
                        placeholder="Ex.: corridas, livros, treinos"
                        className={inputClass}
                      />
                    </Field>
                  </div>

                  <Field label="Progresso atual" htmlFor={ids.currentCount}>
                    <div className="flex max-w-xs items-center gap-2">
                      <button
                        type="button"
                        onClick={() => update('currentCount', Math.max(0, draft.currentCount - 1))}
                        disabled={draft.currentCount <= 0}
                        aria-label="Diminuir contador"
                        className={`${iconButton} h-10 w-10 shrink-0 disabled:opacity-40`}
                      >
                        <Minus className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                      <input
                        id={ids.currentCount}
                        type="number"
                        min={0}
                        step={1}
                        value={draft.currentCount}
                        onChange={(event) => {
                          const next = Number.parseInt(event.target.value, 10);
                          update('currentCount', Number.isFinite(next) ? Math.max(0, next) : 0);
                        }}
                        className={`${inputClass} text-center font-mono tabular-nums`}
                      />
                      <button
                        type="button"
                        onClick={() => update('currentCount', draft.currentCount + 1)}
                        aria-label="Incrementar contador"
                        className={`${iconButton} h-10 w-10 shrink-0`}
                      >
                        <Plus className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  </Field>
                </motion.div>
              )}

              {isMilestoneType && (
                <motion.div
                  key="edit-milestone-fields"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: EASE }}
                >
                  <Field label="Status">
                    <button
                      type="button"
                      aria-pressed={Boolean(draft.completedAt)}
                      onClick={() =>
                        update('completedAt', draft.completedAt ? null : new Date().toISOString())
                      }
                      className={`flex h-10 w-full items-center justify-center gap-2 rounded-[6px] border px-3 text-sm font-medium transition-colors ${
                        draft.completedAt
                          ? 'border-milestone/50 bg-milestone/10 text-milestone'
                          : 'border-border bg-surface-elevated text-text-hero hover:border-accent hover:text-accent'
                      }`}
                    >
                      {draft.completedAt && <Check className="h-4 w-4" strokeWidth={1.75} />}
                      {draft.completedAt ? 'Concluída' : 'Marcar como concluída'}
                    </button>
                  </Field>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Progress + contribution (monetary goals only) */}
          {hasMonetaryTarget && mode === 'edit' && goal && (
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
                </div>
              </div>
            </section>
          )}

          {/* Progress preview for counter goals */}
          {isCounterType && (
            <section className="space-y-4" aria-label="Progresso do contador">
              <SectionLabel>Progresso</SectionLabel>
              <div className="space-y-3 rounded-[8px] border border-border px-4 py-4">
                <div className="flex items-baseline justify-between gap-3 font-mono tabular-nums">
                  <div className="text-base">
                    <span className="text-text-hero">{draft.currentCount}</span>
                    <span className="text-text-muted"> / {Math.max(1, draft.targetCount)}</span>
                    {draft.unitLabel.trim() && (
                      <span className="text-text-muted"> {draft.unitLabel.trim()}</span>
                    )}
                  </div>
                  <span className="text-sm text-text-hero">
                    {formatPercentPTBR(metrics.progressPercent)}
                  </span>
                </div>
                <ProgressBar percent={metrics.progressPercent} ticks label="Progresso do contador" />
                <div className="flex flex-wrap justify-between gap-2 font-mono text-[11px] text-text-muted tabular-nums">
                  <span>
                    {Math.max(0, Math.max(1, draft.targetCount) - draft.currentCount) === 0
                      ? 'Meta atingida'
                      : `Faltam ${Math.max(1, draft.targetCount) - draft.currentCount}${draft.unitLabel.trim() ? ` ${draft.unitLabel.trim()}` : ''}`}
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* Milestones (monetary goals only) */}
          {hasMonetaryTarget && (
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
          )}

          {/* Simulator (monetary goals only) */}
          {hasMonetaryTarget && (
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
              </div>
            </section>
          )}

          {/* History (monetary goals only) */}
          {hasMonetaryTarget && mode === 'edit' && goal && (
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
                  Nenhum aporte registrado ainda. Use + Aportar para registrar o primeiro.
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
                    message={
                      hasMonetaryTarget
                        ? 'Excluir esta meta definitivamente? Os aportes já registrados permanecem no Caixa.'
                        : 'Excluir esta meta definitivamente?'
                    }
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
      )}
    </DrawerShell>
  );
}
