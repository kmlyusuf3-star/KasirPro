import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

const styles = {
  default: 'border-[#594a38] bg-[#342b20] text-[#d8c7ad]',
  green: 'border-[#34513d] bg-[#1d2a21] text-[#a9c4ad]',
  blue: 'border-[#31506b] bg-[#1c2b37] text-[#9dc2dc]',
  amber: 'border-[#665337] bg-[#33291d] text-[#e4c48e]',
  red: 'border-[#613a32] bg-[#34221f] text-[#e0a18a]',
} as const;

export type BadgeTone = keyof typeof styles;

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

export function Badge({ className, tone = 'default', ...props }: BadgeProps) {
  return <span className={cn('inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium', styles[tone], className)} {...props} />;
}
