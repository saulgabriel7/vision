/**
 * Vision — Board: goal details drawer (explicit draft editing)
 * Author: saulgabriel
 */

import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  ImagePlus,
  Minus,
  Plus,
  Repeat,
  ShoppingBag,
  Sparkles,
  Trash2,
  Wallet,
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
  GoalChecklistItem,
  GoalPriority,
  GoalType,
  VisionGoal,
  YearMonth,
} from '../../types';
import {
  addMonths,
  getYearEndMonth,
  GOAL_CATEGORY_OPTIONS,
  GOAL_TYPE_OPTIONS,
  PRIORITY_OPTIONS,
  calculateGoalMetrics,
  createId,
  formatFullDate,
  formatGoalIndex,
  formatMonthShort,
  formatMonthYear,
  formatMonthsDelta,
  formatPercentPTBR,
  getChecklistProgress,
  isGoalCompleted,
  monthDiff,
  parseYearMonth,
  projectCompletionMonth,
  resolveGoalType,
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
  goalType: GoalType;
  category: GoalCategory;
  targetCents: number;
  currentCents: number;
  targetCount: number;
  currentCount: number;
  unitLabel: string;
  completedAt: string | null;
  checklistItems: GoalChecklistItem[];
  targetDate: YearMonth;
  plannedMonthlyCents: number;
  priority: GoalPriority;
  why: string;
}

type CoverState =
  | { kind: 'keep' }
  | { kind: 'remove' }
  | { kind: 'replace'; image: CoverImageInput; previewUrl: string };

type CreateFormatId = 'valor' | 'contador' | 'marco' | 'aquisicao';

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const CREATE_FORMATS: readonly {
  id: CreateFormatId;
  title: string;
  description: string;
  icon: typeof Wallet;
}[] = [
  {
    id: 'valor',
    title: 'Com valor (R$)',
    description: 'Acompanhe aportes até o valor alvo',
    icon: Wallet,
  },
  {
    id: 'contador',
    title: 'Hábito / Contagem',
    description: 'Some repetições, livros, aulas ou km',
    icon: Repeat,
  },
  {
    id: 'marco',
    title: 'Marco / Conquista',
    description: 'Conclua por etapas até o objetivo',
    icon: Flag,
  },
  {
    id: 'aquisicao',
    title: 'Aquisição',
    description: 'Item que você quer conquistar, com ou sem preço',
    icon: ShoppingBag,
  },
] as const;

function resolveCreateFormat(draft: Pick<GoalDraft, 'goalType' | 'category'>): CreateFormatId {
  if (draft.goalType === 'contador') return 'contador';
  if (draft.goalType === 'marco') return 'marco';
  if (draft.category === 'wishlist') return 'aquisicao';
  return 'valor';
}

function goalToDraft(goal: VisionGoal | null, referenceMonth: YearMonth): GoalDraft {
  if (!goal) {
    return {
      title: '',
      subtitle: '',
      goalType: 'financeiro',
      category: 'viagem',
      targetCents: 0,
      currentCents: 0,
      targetCount: 5,
      currentCount: 0,
      unitLabel: '',
      completedAt: null,
      checklistItems: [],
      targetDate: getYearEndMonth(parseYearMonth(referenceMonth).year),
      plannedMonthlyCents: 0,
      priority: 'media',
      why: '',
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
    checklistItems: (goal.checklistItems ?? []).map((item) => ({ ...item })),
    targetDate: goal.targetDate,
    plannedMonthlyCents: goal.plannedMonthlyCents ?? 0,
    priority: goal.priority,
    why: goal.why ?? '',
  };
}

function checklistEqual(a: readonly GoalChecklistItem[], b: readonly GoalChecklistItem[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, idx) => {
    const other = b[idx];
    return other && item.id === other.id && item.label === other.label && item.done === other.done;
  });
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
    checklistEqual(a.checklistItems, b.checklistItems) &&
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
    shiftGoalDeadline,
    toggleGoalCompleted,
    transactions,
    referenceMonth,
    generatingCoverGoalIds,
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
    newStep: useId(),
    planned: useId(),
    priority: useId(),
    why: useId(),
    file: useId(),
    sim: useId(),
  };

  const [baseline, setBaseline] = useState<GoalDraft>(() => goalToDraft(goal, referenceMonth));
  const [draft, setDraft] = useState<GoalDraft>(() => goalToDraft(goal, referenceMonth));
  const [newStepLabel, setNewStepLabel] = useState('');
  const [createStep, setCreateStep] = useState<1 | 2>(1);
  const [stepDirection, setStepDirection] = useState<1 | -1>(1);
  const [cover, setCover] = useState<CoverState>({ kind: 'keep' });
  const [compressing, setCompressing] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [quickBusy, setQuickBusy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [simTouched, setSimTouched] = useState(false);
  const [simMonthly, setSimMonthly] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<string | null>(null);
  const lastNonWishlistCategoryRef = useRef<GoalCategory>(
    goal && goal.category !== 'wishlist' ? goal.category : 'viagem',
  );
  const prefersReducedMotion = useReducedMotion();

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
    if (key === 'category' && value !== 'wishlist') {
      lastNonWishlistCategoryRef.current = value as GoalCategory;
    }
    setDraft((prev) => ({ ...prev, [key]: value }));
    setConfirmClose(false);
  };

  const selectCreateFormat = (format: CreateFormatId) => {
    setDraft((prev) => {
      if (format === 'valor') {
        const nextCategory =
          prev.category === 'wishlist' ? lastNonWishlistCategoryRef.current : prev.category;
        return { ...prev, goalType: 'financeiro', category: nextCategory };
      }
      if (format === 'aquisicao') {
        if (prev.category !== 'wishlist') {
          lastNonWishlistCategoryRef.current = prev.category;
        }
        return { ...prev, goalType: 'financeiro', category: 'wishlist' };
      }
      if (format === 'contador') {
        return { ...prev, goalType: 'contador' };
      }
      return { ...prev, goalType: 'marco' };
    });
    setConfirmClose(false);
  };

  const isCreateMode = mode === 'create';
  const createFormat = resolveCreateFormat(draft);
  const isFinancialType = draft.goalType === 'financeiro';
  const isCounterType = draft.goalType === 'contador';
  const isMilestoneType = draft.goalType === 'marco';
  const isWishlistNoPriceDraft =
    isFinancialType && draft.category === 'wishlist' && draft.targetCents === 0;
  const hasMonetaryTarget = isFinancialType && draft.targetCents > 0;

  const dirty = !draftsEqual(draft, baseline, mode) || cover.kind !== 'keep';
  const titleError = draft.title.trim() ? null : 'Dê um nome a esta meta.';
  const targetError =
    isFinancialType && draft.category !== 'wishlist' && draft.targetCents <= 0
      ? 'Informe um valor alvo maior que zero.'
      : null;
  const targetCountError =
    isCounterType && draft.targetCount < 1 ? 'Informe uma meta numérica maior ou igual a 1.' : null;
  const valid = !titleError && !targetError && !targetCountError;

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
      checklistItems: draft.checklistItems,
      startDate: goal?.startDate ?? referenceMonth,
      targetDate: draft.targetDate,
      plannedMonthlyCents: draft.plannedMonthlyCents || undefined,
      priority: draft.priority,
      order: goal?.order ?? 0,
      archived: false,
      createdAt: goal?.createdAt ?? '',
      updatedAt: goal?.updatedAt ?? '',
    }),
    [goal, draft, isFinancialType, currentCents, referenceMonth],
  );
  const metrics = calculateGoalMetrics(previewGoal, referenceMonth);
  const checklistSummary = getChecklistProgress(draft);

  const simValue = simTouched ? simMonthly : metrics.requiredMonthlyCents;
  const simCompletion =
    hasMonetaryTarget && metrics.remainingCents > 0
      ? projectCompletionMonth(metrics.remainingCents, simValue, referenceMonth)
      : null;
  const simDelta = simCompletion ? monthDiff(draft.targetDate, simCompletion) : null;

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
      notify('Capa gerada. Salve para aplicar.');
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível gerar a capa com IA.'), 'danger');
    } finally {
      setGeneratingAi(false);
    }
  };

  const discard = () => {
    setDraft(baseline);
    setNewStepLabel('');
    setPreview(null);
    setCover({ kind: 'keep' });
    setShowErrors(false);
    setConfirmClose(false);
  };

  const addChecklistStep = () => {
    const label = newStepLabel.trim();
    if (!label) return;
    const nextItems: GoalChecklistItem[] = [
      ...draft.checklistItems,
      { id: createId('step'), label, done: false },
    ];
    setDraft((prev) => ({
      ...prev,
      checklistItems: nextItems,
      completedAt: null,
    }));
    setNewStepLabel('');
    setConfirmClose(false);
  };

  const toggleDraftStep = (stepId: string) => {
    setDraft((prev) => {
      const nextItems = prev.checklistItems.map((item) =>
        item.id === stepId ? { ...item, done: !item.done } : item,
      );
      const allDone = nextItems.length > 0 && nextItems.every((item) => item.done);
      return {
        ...prev,
        checklistItems: nextItems,
        completedAt: allDone ? (prev.completedAt ?? new Date().toISOString()) : null,
      };
    });
    setConfirmClose(false);
  };

  const removeDraftStep = (stepId: string) => {
    setDraft((prev) => {
      const nextItems = prev.checklistItems.filter((item) => item.id !== stepId);
      const allDone = nextItems.length > 0 && nextItems.every((item) => item.done);
      return {
        ...prev,
        checklistItems: nextItems,
        completedAt: nextItems.length === 0 ? prev.completedAt : allDone ? (prev.completedAt ?? new Date().toISOString()) : null,
      };
    });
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
    checklistItems: draft.checklistItems,
    targetDate: draft.targetDate,
    plannedMonthlyCents: isFinancialType ? draft.plannedMonthlyCents : 0,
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

  const handleQuickShiftDeadline = async (deltaMonths: number) => {
    if (!goal || saving || quickBusy) return;
    const nextTargetDate = addMonths(goal.targetDate, deltaMonths);
    setQuickBusy(true);
    try {
      await shiftGoalDeadline(goal.id, deltaMonths);
      setDraft((prev) => ({ ...prev, targetDate: nextTargetDate }));
      setBaseline((prev) => ({ ...prev, targetDate: nextTargetDate }));
      notify(
        deltaMonths < 0
          ? `Prazo adiantado para ${formatMonthShort(nextTargetDate)}.`
          : `Prazo adiado para ${formatMonthShort(nextTargetDate)}.`,
      );
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível ajustar o prazo da meta.'), 'danger');
    } finally {
      setQuickBusy(false);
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
    const nextChecklist =
      type === 'marco' && goal.checklistItems.length > 0
        ? goal.checklistItems.map((item) => ({ ...item, done: !wasCompleted }))
        : goal.checklistItems;

    setQuickBusy(true);
    try {
      await toggleGoalCompleted(goal.id);
      setDraft((prev) => ({
        ...prev,
        completedAt: nextCompletedAt,
        checklistItems:
          type === 'marco' && prev.checklistItems.length > 0
            ? prev.checklistItems.map((item) => ({ ...item, done: !wasCompleted }))
            : prev.checklistItems,
      }));
      setBaseline((prev) => ({
        ...prev,
        completedAt: nextCompletedAt,
        checklistItems:
          type === 'marco' && prev.checklistItems.length > 0
            ? prev.checklistItems.map((item) => ({ ...item, done: !wasCompleted }))
            : prev.checklistItems,
      }));
      const isWishlist = type === 'financeiro' && goal.targetCents === 0;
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
          checklistItems: nextChecklist,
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

  const isGeneratingBg = Boolean(goal && generatingCoverGoalIds.has(goal.id));
  const coverInfo = generatingAi || isGeneratingBg
    ? 'Gerando capa 4:3...'
    : compressing
      ? 'Comprimindo para WebP 4:3'
      : cover.kind === 'replace'
        ? `${cover.image.mimeType === 'image/webp' ? 'WebP' : 'JPEG'} · ${cover.image.width}×${cover.image.height} · ${formatBytes(cover.image.sizeBytes)} · não salva`
        : cover.kind === 'remove'
          ? 'Capa será removida ao salvar'
          : coverUrl
            ? 'Proporção 4:3'
            : mode === 'create'
              ? 'Gerada automaticamente via IA ao criar'
              : 'Proporção 4:3 · WebP automático';

  const goToCreateStep2 = () => {
    if (!valid) {
      setShowErrors(true);
      return;
    }
    setShowErrors(false);
    setStepDirection(1);
    setCreateStep(2);
  };

  const goToCreateStep1 = () => {
    if (saving) return;
    setStepDirection(-1);
    setCreateStep(1);
  };

  const handleCreateStep1KeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter') return;
    const target = event.target as HTMLElement | null;
    if (!target || target.tagName !== 'INPUT') return;
    if (target.dataset.stepInput === 'true') return;
    event.preventDefault();
    goToCreateStep2();
  };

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
        <button type="button" onClick={attemptClose} aria-label="Fechar detalhes" className={iconButton}>
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

      {!isCreateMode && goal && (
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-3">
          <div
            role="group"
            aria-label="Ajustar prazo da meta"
            className="inline-flex items-center gap-1.5"
          >
            <button
              type="button"
              onClick={() => void handleQuickShiftDeadline(-1)}
              disabled={saving || quickBusy}
              title="Adiantar prazo em 1 mês (-1 mês)"
              className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-border bg-surface-elevated px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-text-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-50 tabular-nums"
            >
              <ChevronLeft aria-hidden="true" className="h-3 w-3" strokeWidth={1.75} />
              <span>Adiantar · −1 mês</span>
            </button>
            <button
              type="button"
              onClick={() => void handleQuickShiftDeadline(1)}
              disabled={saving || quickBusy}
              title="Adiar prazo em 1 mês (+1 mês)"
              className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-border bg-surface-elevated px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-text-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-50 tabular-nums"
            >
              <span>Adiar · +1 mês</span>
              <ChevronRight aria-hidden="true" className="h-3 w-3" strokeWidth={1.75} />
            </button>
          </div>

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

      {isCreateMode && (
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.12em] tabular-nums">
            <div className="flex items-center gap-2">
              {createStep === 2 ? (
                <button
                  type="button"
                  onClick={goToCreateStep1}
                  className="text-text-muted transition-colors hover:text-accent"
                >
                  Passo 01
                </button>
              ) : (
                <span className="text-accent">Passo 01 / 02</span>
              )}
              {createStep === 2 && (
                <>
                  <span aria-hidden="true" className="text-border">/</span>
                  <span className="text-accent">Passo 02 / 02</span>
                </>
              )}
            </div>
            <span className="text-text-muted">
              {createStep === 1 ? 'Objetivo e formato' : 'Capa e propósito'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Progresso da criação">
            <button
              type="button"
              onClick={goToCreateStep1}
              disabled={createStep === 1}
              aria-label="Voltar ao passo 1"
              aria-current={createStep === 1 ? 'step' : undefined}
              className="h-[2px] w-full bg-accent transition-colors disabled:cursor-default"
            />
            <span
              aria-current={createStep === 2 ? 'step' : undefined}
              className={`h-[2px] w-full transition-colors duration-200 ${
                createStep === 2 ? 'bg-accent' : 'bg-border'
              }`}
            />
          </div>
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
    createStep === 1 ? (
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className={buttonClass('ghost')}
        >
          Descartar
        </button>
        <button
          type="button"
          onClick={goToCreateStep2}
          disabled={saving}
          className={buttonClass('primary')}
        >
          <span>Continuar</span>
          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>
    ) : (
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={goToCreateStep1}
          disabled={saving}
          className={buttonClass('secondary')}
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Voltar</span>
        </button>
        <button
          type="button"
          onClick={save}
          disabled={saving || compressing || generatingAi}
          className={buttonClass('primary')}
        >
          {saving ? 'Criando...' : 'Criar meta'}
        </button>
      </div>
    )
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
          onClick={save}
          disabled={saving || compressing || generatingAi || !dirty}
          className={`${buttonClass('primary')} flex-1 sm:flex-none`}
        >
          Salvar alterações
        </button>
      </div>
    </div>
  );

  const stepMotionOffset = prefersReducedMotion ? 0 : 12 * stepDirection;
  const stepMotionExit = prefersReducedMotion ? 0 : -12 * stepDirection;
  const stepDuration = prefersReducedMotion ? 0.01 : 0.22;

  return (
    <DrawerShell labelledBy={ids.heading} onRequestClose={attemptClose} header={header} footer={footer}>
      {isCreateMode ? (
        <div className="px-5 py-6 sm:px-7">
          <AnimatePresence mode="wait" initial={false}>
            {createStep === 1 ? (
              <motion.div
                key="create-step-1"
                initial={{ opacity: 0, x: stepMotionOffset }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: stepMotionExit }}
                transition={{ duration: stepDuration, ease: EASE }}
                onKeyDown={handleCreateStep1KeyDown}
                className="space-y-6"
              >
                {/* 1. Editorial question + prominent title */}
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
                    placeholder="Viajar para o Japão, Ler 12 livros, Correr 10 km..."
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

                {/* 2. 2x2 visual format selector */}
                <section className="space-y-2.5" aria-label="Formato da meta">
                  <span className={monoLabel}>Formato</span>
                  <div
                    role="radiogroup"
                    aria-label="Formato de acompanhamento"
                    className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                  >
                    {CREATE_FORMATS.map((format) => {
                      const Icon = format.icon;
                      const active = createFormat === format.id;
                      return (
                        <button
                          key={format.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => selectCreateFormat(format.id)}
                          className={`flex flex-col items-start gap-2 rounded-[8px] border p-3.5 text-left transition-colors ${
                            active
                              ? 'border-accent bg-accent/[0.06] text-text-hero'
                              : 'border-border bg-surface text-text-hero hover:border-text-muted/45 hover:bg-bg/70'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span
                              className={`flex h-7 w-7 items-center justify-center rounded-[6px] border ${
                                active
                                  ? 'border-accent/40 bg-surface-elevated text-accent'
                                  : 'border-border bg-bg text-text-muted'
                              }`}
                            >
                              <Icon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </span>
                            <span
                              aria-hidden="true"
                              className={`h-2 w-2 rounded-[2px] border ${
                                active ? 'border-accent bg-accent' : 'border-border'
                              }`}
                            />
                          </div>
                          <div className="space-y-0.5">
                            <div className="text-sm font-medium leading-snug text-text-hero">
                              {format.title}
                            </div>
                            <p className="text-xs leading-relaxed text-text-muted">
                              {format.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 3. Contextual field for the chosen format */}
                <section className="space-y-4" aria-label="Detalhe principal">
                  {createFormat === 'valor' && (
                    <Field
                      label="Valor alvo"
                      htmlFor={ids.target}
                      error={showErrors ? targetError : null}
                    >
                      <MoneyInput
                        id={ids.target}
                        value={draft.targetCents}
                        onChange={(cents) => update('targetCents', cents)}
                        invalid={showErrors && Boolean(targetError)}
                      />
                    </Field>
                  )}

                  {createFormat === 'aquisicao' && (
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
                  )}

                  {createFormat === 'contador' && (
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
                          placeholder="Ex.: livros, treinos, horas"
                          className={inputClass}
                        />
                      </Field>
                    </div>
                  )}

                  {createFormat === 'marco' && (
                    <div className="space-y-3 rounded-[8px] border border-border bg-bg p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className={monoLabel}>Primeiras etapas (opcional)</span>
                        {checklistSummary.total > 0 && (
                          <span className="font-mono text-[10px] text-text-muted tabular-nums">
                            {checklistSummary.total}{' '}
                            {checklistSummary.total === 1 ? 'etapa' : 'etapas'}
                          </span>
                        )}
                      </div>

                      {draft.checklistItems.length > 0 && (
                        <ul className="divide-y divide-border rounded-[6px] border border-border bg-surface">
                          {draft.checklistItems.map((item) => (
                            <li key={item.id} className="flex items-center gap-3 px-3 py-2">
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 shrink-0 bg-accent/60"
                              />
                              <span className="min-w-0 flex-1 truncate text-sm text-text-hero">
                                {item.label}
                              </span>
                              <button
                                type="button"
                                onClick={() => removeDraftStep(item.id)}
                                aria-label={`Remover etapa ${item.label}`}
                                className="rounded-[4px] p-1 text-text-muted hover:text-danger"
                              >
                                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="flex gap-2">
                        <input
                          id={ids.newStep}
                          type="text"
                          data-step-input="true"
                          maxLength={80}
                          value={newStepLabel}
                          onChange={(event) => setNewStepLabel(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              addChecklistStep();
                            }
                          }}
                          placeholder="Ex.: Definir escopo inicial"
                          className={inputClass}
                        />
                        <button
                          type="button"
                          onClick={addChecklistStep}
                          disabled={!newStepLabel.trim()}
                          className={`${buttonClass('secondary')} shrink-0`}
                        >
                          + Adicionar etapa
                        </button>
                      </div>
                    </div>
                  )}
                </section>

                {/* 4. Compact context row */}
                <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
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
              </motion.div>
            ) : (
              <motion.div
                key="create-step-2"
                initial={{ opacity: 0, x: stepMotionOffset }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: stepMotionExit }}
                transition={{ duration: stepDuration, ease: EASE }}
                className="space-y-6"
              >
                {/* 1. Compact cover preview + AI/upload */}
                <section className="space-y-3" aria-label="Capa">
                  <div className="flex items-center justify-between gap-2">
                    <SectionLabel>Capa 4:3</SectionLabel>
                    {cover.kind === 'replace' && (
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-text-muted tabular-nums">
                        {`${cover.image.mimeType === 'image/webp' ? 'WebP' : 'JPEG'} · ${formatBytes(cover.image.sizeBytes)}`}
                      </span>
                    )}
                  </div>
                  <div className="overflow-hidden rounded-[8px] border border-border">
                    <GoalCover
                      url={coverUrl}
                      category={draft.category}
                      alt={`Capa da meta ${draft.title}`}
                      generating={generatingAi}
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
                      onClick={handleGenerateAiCover}
                      disabled={compressing || generatingAi}
                      className={buttonClass('secondary', 'sm')}
                    >
                      <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {generatingAi ? 'Gerando...' : coverUrl ? 'Regenerar com IA' : 'Gerar com IA'}
                    </button>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      disabled={compressing || generatingAi}
                      className={buttonClass('secondary', 'sm')}
                    >
                      <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {coverUrl ? 'Trocar capa' : 'Enviar capa'}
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
                  </div>
                  {cover.kind !== 'replace' && !generatingAi && (
                    <p className="text-xs text-[var(--text-muted)]">
                      Se preferir, deixe em branco — geramos uma capa automaticamente ao criar.
                    </p>
                  )}
                </section>

                {/* 2. Deadline + optional financial pace */}
                <section className="space-y-4 border-t border-border pt-5" aria-label="Prazo e ritmo">
                  <Field label="Prazo">
                    <MonthYearSelect
                      idPrefix="goal-deadline"
                      value={draft.targetDate}
                      onChange={(value) => update('targetDate', value)}
                    />
                  </Field>

                  {hasMonetaryTarget && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field
                        label="Já guardado"
                        htmlFor={ids.current}
                        hint="Opcional — saldo inicial desta meta."
                      >
                        <MoneyInput
                          id={ids.current}
                          value={draft.currentCents}
                          onChange={(cents) => update('currentCents', cents)}
                        />
                      </Field>
                      <Field
                        label="Aporte mensal planejado"
                        htmlFor={ids.planned}
                        hint="Opcional — usado na projeção inicial."
                      >
                        <MoneyInput
                          id={ids.planned}
                          value={draft.plannedMonthlyCents}
                          onChange={(cents) => update('plannedMonthlyCents', cents)}
                        />
                      </Field>
                    </div>
                  )}
                </section>

                {/* 3. Editorial purpose */}
                <section className="border-t border-border pt-5" aria-label="Propósito">
                  <Field label="Por que essa meta importa" htmlFor={ids.why}>
                    <textarea
                      id={ids.why}
                      value={draft.why}
                      maxLength={400}
                      onChange={(event) => update('why', event.target.value)}
                      placeholder="O que muda quando você realizar isso?"
                      className={`${textareaClass} font-serif text-lg leading-snug`}
                    />
                  </Field>
                </section>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : (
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

          <Field label="Modo de acompanhamento">
            <div
              role="radiogroup"
              aria-label="Tipo de meta"
              className="grid grid-cols-3 overflow-hidden rounded-[6px] border border-border bg-border"
              style={{ gap: '1px' }}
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
                    className={`flex h-9 items-center justify-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors ${
                      active
                        ? 'bg-surface-elevated text-text-hero'
                        : 'bg-surface text-text-muted hover:text-text-hero'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 ${active ? 'bg-accent' : 'border border-text-muted/50'}`}
                    />
                    {option.label}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Título" htmlFor={ids.title} error={showErrors ? titleError : null}>
            <input
              id={ids.title}
              type="text"
              value={draft.title}
              maxLength={80}
              onChange={(event) => update('title', event.target.value)}
              placeholder={
                isCounterType
                  ? 'Ex.: Fazer 5 corridas de 5km'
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

          {isFinancialType && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label={draft.category === 'wishlist' ? 'Valor alvo (opcional)' : 'Valor alvo'}
                  htmlFor={ids.target}
                  error={showErrors ? targetError : null}
                  hint={
                    draft.category === 'wishlist'
                      ? 'Deixe zero se não quiser definir valor.'
                      : undefined
                  }
                >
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
              ) : isWishlistNoPriceDraft ? (
                <div className="flex items-center justify-between gap-3 rounded-[6px] border border-border bg-bg px-4 py-3">
                  <div>
                    <div className={monoLabel}>Status do item</div>
                    <p className="mt-0.5 text-xs text-text-muted">
                      {draft.completedAt ? 'Aquisição concluída.' : 'Pendente de aquisição.'}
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
                    {draft.completedAt ? 'Adquirida' : 'Marcar adquirida'}
                  </button>
                </div>
              ) : null}
            </>
          )}

          {isCounterType && (
            <>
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
                    placeholder="Ex.: corridas, livros"
                    className={inputClass}
                  />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Progresso atual" htmlFor={ids.currentCount}>
                  <div className="flex items-center gap-2">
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
                <Field label="Prazo">
                  <MonthYearSelect
                    idPrefix="goal-deadline"
                    value={draft.targetDate}
                    onChange={(value) => update('targetDate', value)}
                  />
                </Field>
              </div>
            </>
          )}

          {isMilestoneType && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Prazo">
                  <MonthYearSelect
                    idPrefix="goal-deadline"
                    value={draft.targetDate}
                    onChange={(value) => update('targetDate', value)}
                  />
                </Field>
                <Field label="Status">
                  <button
                    type="button"
                    aria-pressed={Boolean(draft.completedAt)}
                    onClick={() => {
                      const nextDone = !draft.completedAt;
                      setDraft((prev) => ({
                        ...prev,
                        completedAt: nextDone ? new Date().toISOString() : null,
                        checklistItems:
                          prev.checklistItems.length > 0
                            ? prev.checklistItems.map((item) => ({ ...item, done: nextDone }))
                            : prev.checklistItems,
                      }));
                      setConfirmClose(false);
                    }}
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
              </div>

              <div className="space-y-3 rounded-[8px] border border-border bg-bg p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className={monoLabel}>Sub-etapas (opcional)</span>
                  {checklistSummary.total > 0 && (
                    <span className="font-mono text-[11px] text-text-muted tabular-nums">
                      {checklistSummary.done} / {checklistSummary.total} etapas
                    </span>
                  )}
                </div>

                {draft.checklistItems.length > 0 && (
                  <ul className="divide-y divide-border rounded-[6px] border border-border bg-surface">
                    {draft.checklistItems.map((item) => (
                      <li key={item.id} className="flex items-center gap-3 px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() => toggleDraftStep(item.id)}
                          className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                        />
                        <span
                          className={`min-w-0 flex-1 text-sm ${
                            item.done ? 'text-text-muted line-through' : 'text-text-hero'
                          }`}
                        >
                          {item.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeDraftStep(item.id)}
                          aria-label={`Remover etapa ${item.label}`}
                          className="rounded-[4px] p-1 text-text-muted hover:text-danger"
                        >
                          <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="flex gap-2">
                  <input
                    id={ids.newStep}
                    type="text"
                    maxLength={80}
                    value={newStepLabel}
                    onChange={(event) => setNewStepLabel(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        addChecklistStep();
                      }
                    }}
                    placeholder="Ex.: Pesquisar academias próximas"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={addChecklistStep}
                    disabled={!newStepLabel.trim()}
                    className={`${buttonClass('secondary')} shrink-0`}
                  >
                    Adicionar
                  </button>
                </div>
              </div>
            </>
          )}

          <Field label="Por que essa meta importa" htmlFor={ids.why}>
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
                <span>
                  {metrics.monthsRemaining} {metrics.monthsRemaining === 1 ? 'mês' : 'meses'} até{' '}
                  {formatMonthYear(draft.targetDate)}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Progress preview for counter / checklist goals */}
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
                <span>
                  {metrics.monthsRemaining} {metrics.monthsRemaining === 1 ? 'mês' : 'meses'} até{' '}
                  {formatMonthYear(draft.targetDate)}
                </span>
              </div>
            </div>
          </section>
        )}

        {isMilestoneType && checklistSummary.total > 0 && (
          <section className="space-y-4" aria-label="Progresso das etapas">
            <SectionLabel>Progresso das etapas</SectionLabel>
            <div className="space-y-3 rounded-[8px] border border-border px-4 py-4">
              <div className="flex items-baseline justify-between gap-3 font-mono tabular-nums">
                <span className="text-base text-text-hero">
                  {checklistSummary.done} / {checklistSummary.total} etapas
                </span>
                <span className="text-sm text-text-hero">
                  {formatPercentPTBR(metrics.progressPercent)}
                </span>
              </div>
              <ProgressBar percent={metrics.progressPercent} label="Progresso das etapas" />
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
