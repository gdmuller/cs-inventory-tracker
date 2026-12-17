import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Table(props: ComponentProps<'table'>) {
  return <table data-slot="table" className="w-full text-right text-sm tabular-nums" {...props} />;
}

export function TableHead({ className, ...props }: ComponentProps<'th'>) {
  return <th data-slot="table-head" scope="col" className={cn('whitespace-nowrap border-y border-border bg-muted px-3 py-3 font-semibold text-muted-foreground', className)} {...props} />;
}

export function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return <td data-slot="table-cell" className={cn('whitespace-nowrap border-b border-border px-3 py-3', className)} {...props} />;
}
