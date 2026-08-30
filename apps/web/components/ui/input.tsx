'use client';

import { forwardRef, useId } from 'react';
import { cn } from '@/lib/utils';

export interface FieldProps {
  label?: React.ReactNode;
  hint?: string;
  error?: string;
  required?: boolean;
  htmlFor?: string;
  className?: string;
  children: React.ReactNode;
}

/** Consistent label / hint / error scaffold for any form control. */
export function Field({
  label,
  hint,
  error,
  required,
  htmlFor,
  className,
  children,
}: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="text-xs font-medium uppercase tracking-wider text-white/55"
        >
          {label}
          {required && <span className="ml-0.5 text-accent-400">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-white/40">{hint}</p>
      ) : null}
    </div>
  );
}

const controlBase =
  'w-full rounded-xl bg-ink-800/60 border border-line-strong text-white placeholder:text-white/30 ' +
  'transition-colors duration-150 focus:border-accent-400/60 focus:bg-ink-800 ' +
  'focus-visible:ring-2 focus-visible:ring-accent-400/40 focus-visible:ring-offset-0 disabled:opacity-50';

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  leftIcon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, invalid, leftIcon, ...props }, ref) => {
    if (leftIcon) {
      return (
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40">
            {leftIcon}
          </span>
          <input
            ref={ref}
            className={cn(
              controlBase,
              'h-11 pl-10 pr-3.5 text-sm',
              invalid && 'border-danger/60 focus:border-danger',
              className,
            )}
            {...props}
          />
        </div>
      );
    }
    return (
      <input
        ref={ref}
        className={cn(
          controlBase,
          'h-11 px-3.5 text-sm',
          invalid && 'border-danger/60 focus:border-danger',
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';

export { controlBase };

/** Convenience: label + input in one, with generated id. */
export function LabeledInput({
  label,
  hint,
  error,
  required,
  id,
  ...props
}: InputProps & { label?: string; hint?: string; error?: string }) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      required={required}
      htmlFor={fieldId}
    >
      <Input id={fieldId} invalid={!!error} required={required} {...props} />
    </Field>
  );
}
