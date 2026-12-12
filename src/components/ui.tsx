import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/shadcn/utils';
import { Icon, type IconName } from './Icon';

export type Tone = 'teal' | 'sand' | 'blue' | 'red' | 'gray';

export const TONE_CLASS: Record<Tone, string> = {
  teal: 'bg-mint text-mint-ink',
  sand: 'bg-sand-soft text-sand-ink',
  blue: 'bg-info-soft text-info-ink',
  red: 'bg-danger-soft text-danger-ink',
  gray: 'bg-muted text-muted-foreground',
};

export function Emoji({ name, size = 24, className }: { name: string; size?: number; className?: string }) {
  return <img src={`/emoji/${name}.svg`} alt="" width={size} height={size} className={cn('shrink-0 select-none', className)} draggable={false} />;
}

export function Panel({ title, icon, action, className, children }: { title?: ReactNode; icon?: IconName; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn('flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-4', className)}>
      {(title || action) && (
        <header className="flex min-h-7 flex-wrap items-center gap-2">
          {icon && <span className="flex size-7 items-center justify-center rounded-lg bg-mint text-mint-ink"><Icon name={icon} size={16} /></span>}
          <h2 className="font-semibold">{title}</h2>
          <div className="ml-auto flex flex-wrap items-center gap-2">{action}</div>
        </header>
      )}
      {children}
    </section>
  );
}

export function Steps({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex w-full items-start" aria-label="Progress">
      {steps.map((step, index) => (
        <li key={step} aria-current={index === current ? 'step' : undefined} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
          <span className="flex w-full items-center">
            <span className={cn('h-0.5 flex-1', index === 0 ? 'bg-transparent' : index <= current ? 'bg-primary' : 'bg-border')} />
            <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold', index < current && 'border-primary bg-primary text-primary-foreground', index === current && 'border-primary bg-mint text-mint-ink ring-4 ring-primary/15', index > current && 'bg-card text-muted-foreground')}>
              {index < current ? '✓' : index + 1}
            </span>
            <span className={cn('h-0.5 flex-1', index === steps.length - 1 ? 'bg-transparent' : index < current ? 'bg-primary' : 'bg-border')} />
          </span>
          <span className={cn('px-1 text-xs', index === current ? 'font-semibold' : 'text-muted-foreground')}>{step}</span>
        </li>
      ))}
    </ol>
  );
}

export function Field({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export const CONTROL_CLASS = 'h-10 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:opacity-50 md:text-sm';

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn(CONTROL_CLASS, className)} {...props} />;
}

export function Check({ children, ...props }: ComponentProps<'input'> & { children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
      <input type="checkbox" className="size-4.5" {...props} />
      {children}
    </label>
  );
}

export function Pill({ tone = 'teal', className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap', TONE_CLASS[tone], className)}>{children}</span>;
}

export function Notice({ tone = 'teal', title, emoji, className, children }: { tone?: Tone; title?: ReactNode; emoji?: string; className?: string; children?: ReactNode }) {
  return (
    <div className={cn('flex items-start gap-3 rounded-2xl p-3.5 text-sm', TONE_CLASS[tone], className)}>
      {emoji && <Emoji name={emoji} size={28} />}
      <div className="min-w-0 flex-1">
        {title && <div className="font-semibold">{title}</div>}
        {children}
      </div>
    </div>
  );
}

export function Choice({ selected, title, detail, emoji, right, className, ...props }: ComponentProps<'button'> & { selected: boolean; title: ReactNode; detail?: ReactNode; emoji?: string; right?: ReactNode }) {
  return (
    <button type="button" aria-pressed={selected} className={cn('wiggle-on-hover flex items-start gap-3 rounded-2xl border-2 bg-card p-3 text-left transition active:scale-[0.98] disabled:opacity-50', selected ? 'border-primary bg-primary/10' : 'hover:border-primary/40', className)} {...props}>
      {emoji && <Emoji name={emoji} size={30} />}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {detail && <span className="block text-sm text-muted-foreground">{detail}</span>}
      </span>
      {right}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span role="status" aria-label="Loading" className={cn('inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent', className)} />;
}

export function Loading() {
  return (
    <div role="status" aria-label="Loading" className="grid gap-3 md:grid-cols-2">
      {[0, 1, 2, 3].map(index => <div key={index} className="h-28 animate-pulse rounded-2xl border bg-card" />)}
    </div>
  );
}

export function Empty({ emoji = 'search', children }: { emoji?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center text-muted-foreground">
      <Emoji name={emoji} size={44} />
      <div>{children}</div>
    </div>
  );
}

export function Facts({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-4 gap-y-1.5 text-sm">
      {rows.map(([name, value], index) => (
        <div key={index} className="contents">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="min-w-0 font-medium break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const CATEGORY_EMOJI: Record<string, string> = {
  id_card: 'card', passport: 'card', driving_licence: 'card', bank_card: 'card', keys: 'key', notebook: 'books',
  wallet: 'wallet', bag: 'backpack', earbuds: 'headphones', glasses: 'glasses', watch: 'watch', phone: 'phone',
  tablet: 'phone', laptop: 'laptop', camera: 'camera', jewellery: 'crown',
};
export const categoryToEmoji = (category?: string | null) => CATEGORY_EMOJI[category ?? ''] ?? 'box';

export function Logo({ size = 32, className }: { size?: number; className?: string }) {
  return <img src="/icon.svg" alt="" width={size} height={size} className={cn('shrink-0', className)} />;
}
