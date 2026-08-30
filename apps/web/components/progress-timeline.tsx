'use client';

import { Check, Loader2, AlertTriangle } from 'lucide-react';
import { motion } from 'framer-motion';
import {
  RENDER_STAGE_ORDER,
  RENDER_STAGE_LABELS,
  type RenderStage,
} from '@congen/shared';
import { cn } from '@/lib/utils';
import type { JobStatus } from '@/lib/types';

export interface ProgressTimelineProps {
  stage: RenderStage;
  status: JobStatus;
  message?: string;
  /** 0..1 within the current stage (optional, coarse). */
  stageProgress?: number;
}

/**
 * Render progress timeline driven by the shared RENDER_STAGE_ORDER.
 * Shows completed / active / pending stages — never a fabricated percentage.
 */
export function ProgressTimeline({
  stage,
  status,
  message,
  stageProgress,
}: ProgressTimelineProps) {
  const currentIndex = RENDER_STAGE_ORDER.indexOf(stage);
  const failed = status === 'failed';
  const cancelled = status === 'cancelled';
  const done = status === 'completed' || stage === 'done';

  const completedCount = done
    ? RENDER_STAGE_ORDER.length
    : Math.max(0, currentIndex);
  const ratio = completedCount / RENDER_STAGE_ORDER.length;

  return (
    <div className="w-full">
      {/* Coarse overall bar (stages completed / total) — honest, stage-based. */}
      <div className="mb-6">
        <div className="mb-2 flex items-center justify-between text-xs text-white/50">
          <span>
            {done
              ? 'Render complete'
              : failed
                ? 'Render failed'
                : cancelled
                  ? 'Render cancelled'
                  : `Stage ${Math.min(currentIndex + 1, RENDER_STAGE_ORDER.length)} of ${RENDER_STAGE_ORDER.length}`}
          </span>
          <span className="tabular-nums">
            {Math.round((done ? 1 : ratio) * 100)}%
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
          <motion.div
            className={cn(
              'h-full rounded-full',
              failed
                ? 'bg-danger'
                : done
                  ? 'bg-success'
                  : 'bg-accent-sheen',
            )}
            initial={false}
            animate={{ width: `${(done ? 1 : ratio) * 100}%` }}
            transition={{ type: 'spring', duration: 0.6, bounce: 0 }}
          />
        </div>
      </div>

      <ol className="relative space-y-0.5">
        {RENDER_STAGE_ORDER.map((s, i) => {
          if (s === 'done') return null;
          const isComplete = done || i < currentIndex;
          const isActive = !done && !failed && i === currentIndex;
          const isFailedHere = failed && i === currentIndex;
          return (
            <li key={s} className="flex items-start gap-3">
              <div className="flex flex-col items-center">
                <span
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[0.65rem] transition-colors',
                    isComplete && 'border-success/40 bg-success-soft text-success',
                    isActive &&
                      'border-accent-400 bg-accent-500/20 text-accent-200',
                    isFailedHere && 'border-danger/50 bg-danger-soft text-danger',
                    !isComplete &&
                      !isActive &&
                      !isFailedHere &&
                      'border-line-strong bg-ink-800 text-white/30',
                  )}
                >
                  {isComplete ? (
                    <Check className="h-3 w-3" />
                  ) : isFailedHere ? (
                    <AlertTriangle className="h-3 w-3" />
                  ) : isActive ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <span>{i + 1}</span>
                  )}
                </span>
                {i < RENDER_STAGE_ORDER.length - 2 && (
                  <span
                    className={cn(
                      'my-0.5 w-px flex-1 self-stretch',
                      isComplete ? 'bg-success/30' : 'bg-line-strong',
                    )}
                    style={{ minHeight: 14 }}
                  />
                )}
              </div>
              <div className="pb-3 pt-0.5">
                <p
                  className={cn(
                    'text-sm transition-colors',
                    isActive
                      ? 'font-medium text-white'
                      : isComplete
                        ? 'text-white/70'
                        : 'text-white/35',
                  )}
                >
                  {RENDER_STAGE_LABELS[s]}
                </p>
                {isActive && message && (
                  <p className="mt-0.5 text-xs text-accent-200/80">{message}</p>
                )}
                {isActive &&
                  stageProgress != null &&
                  stageProgress > 0 &&
                  stageProgress < 1 && (
                    <div className="mt-1.5 h-1 w-32 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-accent-400/70"
                        style={{ width: `${Math.round(stageProgress * 100)}%` }}
                      />
                    </div>
                  )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
