import { cn } from '@/lib/utils';
import { APP_NAME } from '@/lib/utils';

/** ConGen wordmark: a stylized aperture/play mark + name. */
export function Logo({
  className,
  showName = true,
  size = 28,
}: {
  className?: string;
  showName?: boolean;
  size?: number;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span
        className="relative inline-flex items-center justify-center rounded-[0.6rem] bg-accent-sheen shadow-glow"
        style={{ width: size, height: size }}
        aria-hidden
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-[62%] w-[62%] text-white"
        >
          <path
            d="M9 7.5v9l7-4.5-7-4.5Z"
            fill="currentColor"
          />
        </svg>
        <span className="absolute inset-0 rounded-[0.6rem] ring-1 ring-inset ring-white/20" />
      </span>
      {showName && (
        <span className="text-[1.05rem] font-semibold tracking-tight text-white">
          {APP_NAME}
        </span>
      )}
    </span>
  );
}
