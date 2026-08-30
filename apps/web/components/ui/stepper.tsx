'use client';

import { Check } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { StepDef } from '@/lib/status';

export interface StepperProps {
  steps: StepDef[];
  /** Index of the currently-active step. */
  current: number;
  /** Highest index the user is allowed to jump to. */
  maxReachable: number;
  onNavigate?: (index: number) => void;
}

export function Stepper({
  steps,
  current,
  maxReachable,
  onNavigate,
}: StepperProps) {
  return (
    <nav aria-label="Progress" className="w-full">
      <ol className="flex items-center gap-1 sm:gap-2">
        {steps.map((step, i) => {
          const complete = i < current;
          const active = i === current;
          const reachable = i <= maxReachable;
          const clickable = reachable && !!onNavigate && !active;
          return (
            <li key={step.id} className="flex flex-1 items-center gap-1 sm:gap-2">
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onNavigate?.(i)}
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'group flex flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors',
                  clickable && 'hover:bg-white/[0.04]',
                  !reachable && 'opacity-40',
                )}
              >
                <span
                  className={cn(
                    'relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-all',
                    active &&
                      'border-accent-400 bg-accent-500/20 text-white shadow-glow',
                    complete && 'border-accent-500 bg-accent-sheen text-white',
                    !active &&
                      !complete &&
                      'border-line-strong bg-ink-800 text-white/50',
                  )}
                >
                  {complete ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <span>{i + 1}</span>
                  )}
                  {active && (
                    <motion.span
                      layoutId="stepper-ring"
                      className="absolute inset-0 rounded-full ring-2 ring-accent-400/50"
                    />
                  )}
                </span>
                <span className="hidden min-w-0 flex-col sm:flex">
                  <span
                    className={cn(
                      'truncate text-sm font-medium',
                      active ? 'text-white' : 'text-white/60',
                    )}
                  >
                    {step.label}
                  </span>
                </span>
              </button>
              {i < steps.length - 1 && (
                <span
                  className={cn(
                    'h-px w-3 shrink-0 sm:w-6',
                    complete ? 'bg-accent-500/60' : 'bg-line-strong',
                  )}
                  aria-hidden
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
