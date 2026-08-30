'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, XCircle, X, Bell } from 'lucide-react';
import { useToast, type ToastVariant } from '@/lib/toast';
import { cn } from '@/lib/utils';

const variantMeta: Record<
  ToastVariant,
  { icon: React.ReactNode; ring: string; accent: string }
> = {
  success: {
    icon: <CheckCircle2 className="h-5 w-5" />,
    ring: 'border-success/30',
    accent: 'text-success',
  },
  error: {
    icon: <XCircle className="h-5 w-5" />,
    ring: 'border-danger/30',
    accent: 'text-danger',
  },
  info: {
    icon: <Info className="h-5 w-5" />,
    ring: 'border-info/30',
    accent: 'text-info',
  },
  default: {
    icon: <Bell className="h-5 w-5" />,
    ring: 'border-line-strong',
    accent: 'text-accent-300',
  },
};

/** Renders the live toast stack. Mount once, near the root. */
export function ToastViewport() {
  const { toasts, dismiss } = useToast();
  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2"
      role="region"
      aria-label="Notifications"
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const meta = variantMeta[t.variant];
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, x: 40, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.96 }}
              transition={{ type: 'spring', duration: 0.4, bounce: 0.2 }}
              className={cn(
                'glass-strong pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-pop',
                meta.ring,
              )}
            >
              <span className={cn('mt-0.5 shrink-0', meta.accent)}>
                {meta.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-white">{t.title}</p>
                {t.description && (
                  <p className="mt-0.5 text-sm text-white/55">{t.description}</p>
                )}
              </div>
              <button
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="shrink-0 rounded-md p-1 text-white/40 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
