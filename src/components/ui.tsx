import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/shadcn/utils';

export type Tone = 'teal' | 'coral' | 'sun' | 'lilac' | 'sky' | 'red' | 'gray';

export const TONE_CLASS: Record<Tone, string> = {
  teal: 'bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-200',
  coral: 'bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200',
  sun: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  lilac: 'bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200',
  sky: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  red: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
  gray: 'bg-muted text-muted-foreground',
};

export function Emoji({ name, size = 24, className }: { name: string; size?: number; className?: string }) {
  return <img src={`/emoji/${name}.svg`} alt="" width={size} height={size} className={cn('shrink-0 select-none', className)} draggable={false} />;
}

export function Panel({ title, emoji, action, className, children }: { title?: ReactNode; emoji?: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn('flex min-w-0 flex-col gap-3 rounded-3xl border bg-card p-4 md:p-5', className)}>
      {(title || action) && (
        <header className="flex flex-wrap items-center gap-2">
          {emoji && <Emoji name={emoji} size={26} />}
          <h2 className="text-lg font-semibold">{title}</h2>
          <div className="ml-auto flex flex-wrap items-center gap-2">{action}</div>
        </header>
      )}
      {children}
    </section>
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
    <div className="flex items-center gap-2 text-muted-foreground">
      <Spinner /> Loading…
    </div>
  );
}

export function Empty({ emoji = 'search', children }: { emoji?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-3xl border-2 border-dashed p-8 text-center text-muted-foreground">
      <Emoji name={emoji} size={56} />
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

export function Mascot({ size = 96, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={cn('shrink-0', className)} aria-hidden>
      <path d="M50 6C29 6 14 21 14 41c0 24 29 48 36 53 7-5 36-29 36-53C86 21 71 6 50 6Z" fill="#14B8A6" />
      <circle cx="50" cy="42" r="26" fill="#fff" />
      <circle cx="41" cy="39" r="4.5" fill="#12343B" />
      <circle cx="59" cy="39" r="4.5" fill="#12343B" />
      <circle cx="42.5" cy="37.5" r="1.4" fill="#fff" />
      <circle cx="60.5" cy="37.5" r="1.4" fill="#fff" />
      <path d="M41 50c5 6 13 6 18 0" stroke="#12343B" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <circle cx="33" cy="48" r="4" fill="#FB923C" opacity=".55" />
      <circle cx="67" cy="48" r="4" fill="#FB923C" opacity=".55" />
    </svg>
  );
}
