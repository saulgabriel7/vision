/**
 * Vision — Board: calm editorial milestone memory modal
 * Author: saulgabriel
 *
 * Shown strictly on incomplete -> completed transitions for any goal type.
 * Optionally appends a short reflection to the goal's existing `why` note.
 */

import { useId, useState } from 'react';
import { X } from 'lucide-react';
import { useImageUrl } from '../../hooks/useImageUrl';
import type { VisionGoal } from '../../types';
import {
  formatFullDate,
  formatMonthShort,
  getCategoryOption,
  getChecklistProgress,
  getCurrentYearMonth,
  isZeroTargetFinancialGoal,
  resolveGoalType,
  safeMonthOfDate,
  toFriendlyError,
  todayISODate,
} from '../../utils';
import { BrandMark } from '../BrandMark';
import { useData } from '../DataContext';
import { useToast } from '../Toast';
import {
  Field,
  GoalCover,
  ModalShell,
  Money,
  buttonClass,
  iconButton,
  monoLabel,
  textareaClass,
} from '../ui';

interface MilestoneMemoryModalProps {
  goal: VisionGoal;
  onClose: () => void;
}

export function MilestoneMemoryModal({ goal, onClose }: MilestoneMemoryModalProps) {
  const { goals, updateGoal } = useData();
  const { notify } = useToast();
  const headingId = useId();
  const noteId = useId();

  const [reflection, setReflection] = useState('');
  const [saving, setSaving] = useState(false);

  const liveGoal = goals.find((item) => item.id === goal.id) ?? goal;
  const coverUrl = useImageUrl(liveGoal.imageId);
  const goalType = resolveGoalType(goal);
  const zeroTargetFinancial = isZeroTargetFinancialGoal(goal);
  const checklist = getChecklistProgress(goal);

  const completionMonth =
    (goal.completedAt ? safeMonthOfDate(goal.completedAt.slice(0, 10)) : null) ??
    getCurrentYearMonth();
  const monthLabel = formatMonthShort(completionMonth).toUpperCase();
  const categoryLabel = getCategoryOption(goal.category).indexLabel;
  const hasReflection = reflection.trim().length > 0;

  const handleSave = async () => {
    const trimmed = reflection.trim();
    if (!trimmed) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      const dateLabel = formatFullDate(todayISODate());
      const entry = `Conquista (${dateLabel}): ${trimmed}`;
      const existingWhy = liveGoal.why?.trim() ?? '';
      const nextWhy = existingWhy ? `${existingWhy}\n\n${entry}` : entry;

      await updateGoal(
        liveGoal.id,
        {
          title: liveGoal.title,
          subtitle: liveGoal.subtitle,
          goalType: resolveGoalType(liveGoal),
          category: liveGoal.category,
          targetCents: liveGoal.targetCents,
          currentCents: liveGoal.currentCents,
          targetCount: liveGoal.targetCount,
          currentCount: liveGoal.currentCount,
          unitLabel: liveGoal.unitLabel,
          completedAt: liveGoal.completedAt ?? goal.completedAt ?? null,
          checklistItems: liveGoal.checklistItems,
          targetDate: liveGoal.targetDate,
          plannedMonthlyCents: liveGoal.plannedMonthlyCents,
          why: nextWhy,
        },
        { kind: 'keep' },
      );

      notify('Memória registrada.');
      onClose();
    } catch (err) {
      notify(toFriendlyError(err, 'Não foi possível guardar a memória.'), 'danger');
      setSaving(false);
    }
  };

  return (
    <ModalShell labelledBy={headingId} onRequestClose={onClose} size="md">
      {/* Subtle milestone highlight rule */}
      <div aria-hidden="true" className="h-[2px] w-full shrink-0 bg-milestone" />

      <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark size={16} className="shrink-0 text-milestone" />
          <span className={`${monoLabel} truncate text-milestone tabular-nums`}>
            + Conquista registrada · {monthLabel}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          aria-label="Fechar"
          className={iconButton}
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

      <div className="space-y-5 overflow-y-auto px-5 py-5">
        <div className="space-y-2.5">
          <div className="overflow-hidden rounded-[6px] border border-border">
            <GoalCover
              url={coverUrl}
              category={goal.category}
              alt={`Capa de ${goal.title}`}
            />
          </div>
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
            {categoryLabel}
          </div>
        </div>

        <div className="space-y-1.5">
          <h2
            id={headingId}
            className="font-serif text-3xl leading-tight tracking-tight text-text-hero"
          >
            {goal.title}
          </h2>
          <p className="font-mono text-xs text-milestone tabular-nums">
            {goalType === 'contador' ? (
              (goal.currentCount ?? 0) >= goal.targetCount
                ? `${goal.currentCount ?? goal.targetCount} ${goal.unitLabel?.trim() || 'concluídos'}`
                : 'Meta concluída'
            ) : goalType === 'marco' ? (
              checklist.total > 0
                ? `${checklist.total} ${checklist.total === 1 ? 'etapa concluída' : 'etapas concluídas'}`
                : 'Marco alcançado'
            ) : zeroTargetFinancial ? (
              goal.category === 'wishlist' ? 'Aquisição realizada' : 'Meta concluída'
            ) : goal.currentCents >= goal.targetCents ? (
              <>
                <Money cents={goal.currentCents} className="text-milestone" /> reservado
              </>
            ) : goal.currentCents > 0 ? (
              <>
                <Money cents={goal.currentCents} className="text-milestone" /> reservado · meta concluída
              </>
            ) : (
              'Meta concluída'
            )}
          </p>
        </div>

        <Field label="Guardar uma memória (opcional)" htmlFor={noteId}>
          <textarea
            id={noteId}
            rows={3}
            maxLength={320}
            value={reflection}
            onChange={(event) => setReflection(event.target.value)}
            placeholder="Como foi chegar aqui?"
            disabled={saving}
            className={`${textareaClass} min-h-[84px] font-serif text-lg leading-snug`}
          />
        </Field>
      </div>

      <div className="flex justify-end gap-2 border-t border-border px-5 py-3.5 pb-safe">
        {hasReflection ? (
          <>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className={buttonClass('secondary')}
            >
              Agora não
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className={buttonClass('primary')}
            >
              {saving ? 'Guardando...' : 'Guardar memória'}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className={buttonClass('primary')}
          >
            Continuar no Board
          </button>
        )}
      </div>
    </ModalShell>
  );
}
