'use client';

import { forwardRef } from 'react';
import { cn } from '@/lib/utils';
import { controlBase } from './input';

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, invalid, rows = 4, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        rows={rows}
        className={cn(
          controlBase,
          'resize-y px-3.5 py-2.5 text-sm leading-relaxed',
          invalid && 'border-danger/60 focus:border-danger',
          className,
        )}
        {...props}
      />
    );
  },
);
Textarea.displayName = 'Textarea';
