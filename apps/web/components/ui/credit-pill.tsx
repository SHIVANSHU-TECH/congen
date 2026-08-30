import { Coins } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Credit balance pill for the app header. Shows reserved credits when present. */
export function CreditPill({
  balance,
  reserved = 0,
  className,
}: {
  balance: number;
  reserved?: number;
  className?: string;
}) {
  const available = balance - reserved;
  const low = available <= 1;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border border-line-strong bg-white/[0.04] py-1 pl-2.5 pr-3 text-sm font-medium',
        low ? 'text-warn' : 'text-white/85',
        className,
      )}
      title={
        reserved > 0
          ? `${balance} credits · ${reserved} reserved`
          : `${balance} credits`
      }
    >
      <Coins
        className={cn('h-4 w-4', low ? 'text-warn' : 'text-gold-400')}
        aria-hidden
      />
      <span className="tabular-nums">{available}</span>
      <span className="text-xs font-normal text-white/40">
        credit{available === 1 ? '' : 's'}
      </span>
      {reserved > 0 && (
        <span className="ml-0.5 rounded-full bg-warn/15 px-1.5 py-0.5 text-2xs text-warn">
          {reserved} held
        </span>
      )}
    </span>
  );
}
