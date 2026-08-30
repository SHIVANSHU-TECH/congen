'use client';

import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger';
type Size = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const variants: Record<Variant, string> = {
  primary:
    'bg-accent-sheen text-white shadow-[0_8px_24px_-8px_rgba(124,77,255,0.7)] hover:shadow-glow hover:brightness-110 active:brightness-95 border border-accent-400/30',
  secondary:
    'bg-white/[0.06] text-white border border-line-strong hover:bg-white/[0.1] hover:border-white/25',
  outline:
    'bg-transparent text-white/90 border border-line-strong hover:bg-white/[0.04] hover:border-white/25',
  ghost: 'bg-transparent text-white/70 hover:bg-white/[0.06] hover:text-white',
  danger:
    'bg-danger/15 text-danger border border-danger/30 hover:bg-danger/25',
};

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-6 text-[0.95rem] gap-2 rounded-xl',
  icon: 'h-10 w-10 rounded-xl',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      loading = false,
      disabled,
      leftIcon,
      rightIcon,
      children,
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(
          'relative inline-flex select-none items-center justify-center font-medium tracking-tight',
          'transition-all duration-150 ease-out',
          'disabled:pointer-events-none disabled:opacity-50',
          'focus-visible:ring-2 focus-visible:ring-accent-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950',
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      >
        {loading && (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        )}
        {!loading && leftIcon}
        {size !== 'icon' && children}
        {size === 'icon' && !loading && children}
        {!loading && rightIcon}
      </button>
    );
  },
);
Button.displayName = 'Button';
