'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Emoji } from '@/components/ui';
import type { Me } from '@/components/Shell';
import { Button } from '@/shadcn/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/shadcn/ui/sheet';
import { cn } from '@/shadcn/utils';
import { isCurrentPath, type NavItem } from './nav';

const TAB_CLASS = 'flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl py-2 text-xs font-medium active:scale-95';
const MAX_TABS = 4;

export function MobileTabBar({ items, path, me, onSignOut }: { items: NavItem[]; path: string; me: Me | null; onSignOut: () => void }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const tabHrefs = me ? ['/', '/lost', '/found', '/reports'] : ['/', '/status', '/login', '/register'];
  const tabs = items.filter(item => tabHrefs.includes(item.href)).slice(0, MAX_TABS);

  return (
    <nav className="fixed inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-40 flex gap-1 rounded-3xl border bg-card p-1 shadow-lg md:hidden">
      {tabs.map(({ href, shortLabel, emoji }) => (
        <Link key={href} {...{ href }} className={cn(TAB_CLASS, isCurrentPath(path, href) && 'bg-primary/15 font-semibold')}>
          <Emoji name={emoji} size={24} />
          {shortLabel}
        </Link>
      ))}
      <Sheet open={isMenuOpen} onOpenChange={setIsMenuOpen}>
        <SheetTrigger className={TAB_CLASS}>
          <Emoji name="sparkles" size={24} />
          More
        </SheetTrigger>
        <SheetContent side="bottom" className="rounded-t-3xl pb-6">
          <SheetHeader>
            <SheetTitle>{me ? me.name : 'Menu'}</SheetTitle>
          </SheetHeader>
          <div className="grid grid-cols-3 gap-2 px-4">
            {items.map(({ href, shortLabel, emoji }) => (
              <Link key={href} {...{ href }} onClick={() => setIsMenuOpen(false)} className={cn(TAB_CLASS, 'border', isCurrentPath(path, href) && 'bg-primary/15')}>
                <Emoji name={emoji} size={30} />
                {shortLabel}
              </Link>
            ))}
          </div>
          {me && (
            <Button variant="outline" className="mx-4 h-10" onClick={() => { setIsMenuOpen(false); onSignOut(); }}>
              Sign out
            </Button>
          )}
        </SheetContent>
      </Sheet>
    </nav>
  );
}
