import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { Logo } from '@/components/ui';
import type { Me } from '@/components/Shell';
import { Button } from '@/shadcn/ui/button';
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/shadcn/ui/sidebar';
import { isCurrentPath, type NavItem } from './nav';

const ROLE_LABEL: Record<Me['role'], string> = { MEMBER: 'Member', STAFF: 'Point staff', VENUE: 'Venue partner', ADMIN: 'Admin' };

export function AppSidebar({ items, path, me, onSignOut }: { items: NavItem[]; path: string; me: Me | null; onSignOut: () => void }) {
  return (
    <Sidebar collapsible="icon" variant="floating">
      <SidebarHeader>
        <Link href="/" className="flex items-center gap-2 p-1 group-data-[collapsible=icon]:p-0">
          <Logo size={34} />
          <span className="text-2xl font-bold text-white group-data-[collapsible=icon]:hidden">REVIA</span>
        </Link>
      </SidebarHeader>
      <SidebarContent className="px-2">
        <SidebarMenu>
          {items.map(({ href, label, icon }) => (
            <SidebarMenuItem key={href}>
              <SidebarMenuButton asChild isActive={isCurrentPath(path, href)} tooltip={label} className="h-9 rounded-lg text-[0.95rem] data-active:bg-primary data-active:font-semibold data-active:text-white">
                <Link {...{ href }}>
                  <Icon name={icon} />
                  <span>{label}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarContent>
      {me && (
        <SidebarFooter className="group-data-[collapsible=icon]:hidden">
          <div className="rounded-2xl bg-sidebar-accent p-3 text-sm">
            <div className="font-semibold text-white">{me.name}</div>
            <div>
              {me.role === 'VENUE' ? `Venue · ${me.venueName}` : ROLE_LABEL[me.role]} · Karma {me.karma}
            </div>
            <Button variant="link" className="h-auto p-0 text-teal-bright" onClick={onSignOut}>
              Sign out
            </Button>
          </div>
        </SidebarFooter>
      )}
    </Sidebar>
  );
}
