import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'h-10 w-full min-w-0 rounded-xl border border-[#594a38] bg-[#171513] px-3 text-sm text-[#eee7dc] outline-none placeholder:text-[#796f64] focus-visible:border-[#c5a16b] focus-visible:ring-2 focus-visible:ring-[#c5a16b]/20 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
