import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Spinner({
  className,
  label,
}: {
  className?: string;
  label?: string;
}) {
  return (
    <span className="inline-flex items-center gap-2 text-white/60" role="status">
      <Loader2 className={cn('h-4 w-4 animate-spin', className)} aria-hidden />
      {label && <span className="text-sm">{label}</span>}
      <span className="sr-only">{label ?? 'Loading'}</span>
    </span>
  );
}

/** Full-area centered loading state. */
export function LoadingState({
  label = 'Loading…',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex min-h-[40vh] w-full flex-col items-center justify-center gap-3 text-white/50',
        className,
      )}
    >
      <Loader2 className="h-6 w-6 animate-spin text-accent-400" aria-hidden />
      <p className="text-sm">{label}</p>
    </div>
  );
}
