import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#c5a16b] disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-[#c5a16b] text-[#201a13] hover:bg-[#d4b887]',
        secondary: 'border border-[#594a38] bg-[#2b241c] text-[#eee7dc] hover:bg-[#382f25]',
        outline: 'border border-[#594a38] bg-transparent text-[#d8c7ad] hover:bg-[#2b241c]',
        ghost: 'bg-transparent text-[#bcb2a6] hover:bg-[#2b241c] hover:text-[#eee7dc]',
        destructive: 'bg-[#5d3029] text-[#f3d4cd] hover:bg-[#734138]',
      },
      size: {
        default: 'min-h-10 px-4 py-2',
        sm: 'min-h-8 rounded-lg px-3 py-1.5 text-xs',
        lg: 'min-h-12 px-5 py-3',
        icon: 'size-10 p-0',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

type ButtonProps = ComponentProps<'button'> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
