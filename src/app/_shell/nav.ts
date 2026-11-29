import type { IconName } from '@/components/Icon';
import type { Me } from '@/components/Shell';

export type NavItem = { href: string; label: string; shortLabel: string; icon: IconName; title: string; roles?: Me['role'][]; isPublic?: boolean };

export const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Home', shortLabel: 'Home', icon: 'map', title: 'Home', isPublic: true },
  { href: '/lost', label: 'I lost something', shortLabel: 'Lost', icon: 'search', title: 'Trace: report a lost item' },
  { href: '/found', label: 'I found something', shortLabel: 'Found', icon: 'camera', title: 'Snap & Seal: log a found item' },
  { href: '/reports', label: 'My reports', shortLabel: 'Reports', icon: 'clipboard', title: 'My reports' },
  { href: '/items', label: 'Items I found', shortLabel: 'Items', icon: 'box', title: 'Items I found' },
  { href: '/desk', label: 'Point desk', shortLabel: 'Desk', icon: 'handover', title: 'Point desk', roles: ['STAFF', 'ADMIN'] },
  { href: '/venue', label: 'Venue dashboard', shortLabel: 'Venue', icon: 'chart', title: 'Venue dashboard', roles: ['VENUE', 'STAFF', 'ADMIN'] },
  { href: '/admin', label: 'Admin', shortLabel: 'Admin', icon: 'crown', title: 'Admin', roles: ['ADMIN'] },
  { href: '/profile', label: 'Profile', shortLabel: 'Profile', icon: 'user', title: 'Profile' },
  { href: '/legal', label: 'Privacy & rules', shortLabel: 'Rules', icon: 'shield', title: 'Privacy, legal & house rules', isPublic: true },
  { href: '/status', label: 'Status', shortLabel: 'Status', icon: 'activity', title: 'Status: 2 KPIs', isPublic: true },
];

export const SIGNED_OUT_ITEMS: NavItem[] = [
  { href: '/login', label: 'Sign in', shortLabel: 'Sign in', icon: 'signIn', title: 'Sign in', isPublic: true },
  { href: '/register', label: 'Create account', shortLabel: 'Join', icon: 'userAdd', title: 'Create an account', isPublic: true },
];

export const isCurrentPath = (path: string, href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`));

export const isPublicPath = (path: string) => [...NAV_ITEMS, ...SIGNED_OUT_ITEMS].some(item => item.isPublic && item.href === path);

export function getNavItems(me: Me | null) {
  if (!me) return [...NAV_ITEMS.filter(item => item.isPublic), ...SIGNED_OUT_ITEMS];
  return NAV_ITEMS.filter(item => !item.roles || item.roles.includes(me.role));
}

export function getPageTitle(path: string) {
  if (path.startsWith('/reports/')) return 'Report';
  return [...NAV_ITEMS, ...SIGNED_OUT_ITEMS].find(item => isCurrentPath(path, item.href))?.title ?? 'REVIA';
}
