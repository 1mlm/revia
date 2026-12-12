'use client';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { toast as sonnerToast } from 'sonner';
import { AppSidebar } from '@/app/_shell/AppSidebar';
import { MobileTabBar } from '@/app/_shell/MobileTabBar';
import { getNavItems, getPageTitle, isPublicPath } from '@/app/_shell/nav';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/shadcn/ui/sidebar';
import { Toaster } from '@/shadcn/ui/sonner';
import { TooltipProvider } from '@/shadcn/ui/tooltip';
import { api } from './api';
import { Loading, Notice, Pill } from './ui';

export type Me = { id: string; username: string; name: string; role: 'MEMBER' | 'STAFF' | 'VENUE' | 'ADMIN'; pointId: string | null; venueName: string | null; homeCityId: string | null; karma: number; flagged: boolean };
type Ctx = { me: Me | null; demo: boolean; ai: { configured: boolean; provider: string | null }; loading: boolean; refresh: () => Promise<void>; toast: (title: string, body?: string, err?: boolean) => void };
const AppContext = createContext<Ctx | null>(null);

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp needs the Shell around it');
  return context;
}

const toast = (title: string, body?: string, err?: boolean) => {
  const show = err ? sonnerToast.error : sonnerToast.success;
  show(title, { description: body });
};

export default function Shell({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [ai, setAi] = useState({ configured: true, provider: null as string | null });
  const [loading, setLoading] = useState(true), [demo, setDemo] = useState(false);
  const path = usePathname(), router = useRouter();
  const refresh = useCallback(async () => {
    try { const r = await api('/api/auth/me'); setMe(r.user); setAi(r.ai); setDemo(!!r.demo); } catch { setMe(null); } finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { if (!loading && !me && !isPublicPath(path)) router.replace(`/login?next=${encodeURIComponent(path)}`); }, [loading, me, path, router]);
  const signOut = async () => { await api('/api/auth/logout', { method: 'POST' }); setMe(null); router.push('/login'); };
  const items = getNavItems(me);
  const navProps = { items, path, me, onSignOut: signOut };
  const isWaitingForSession = loading && !isPublicPath(path);

  return (
    <AppContext.Provider value={{ me, demo, ai, loading, refresh, toast }}>
      <TooltipProvider>
        <SidebarProvider>
          <AppSidebar {...navProps} />
          <SidebarInset className="min-w-0">
            <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur-sm md:px-6">
              <SidebarTrigger className="hidden md:inline-flex" />
              <h1 className="truncate text-lg font-semibold">{getPageTitle(path)}</h1>
              {me?.flagged && <Pill tone="red" className="ml-auto">Account under review</Pill>}
            </header>
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4 pb-28 md:px-6 md:pb-8">
              {demo && <Notice tone="blue">Demo version: use test items and test voice notes only. Do not upload real ID cards or other people’s belongings, because this demo uses a free AI tier whose inputs the provider may review.</Notice>}
              {me && !ai.configured && <Notice tone="sand">AI is not configured on this server. Add GEMINI_API_KEY (free tier) or OPENAI_API_KEY and restart. Photo analysis, voice notes and Prove it need it; manual intake and manual loss reports still work.</Notice>}
              {isWaitingForSession ? <Loading /> : children}
            </div>
          </SidebarInset>
          <MobileTabBar {...navProps} />
        </SidebarProvider>
        <Toaster position="top-center" richColors />
      </TooltipProvider>
    </AppContext.Provider>
  );
}
