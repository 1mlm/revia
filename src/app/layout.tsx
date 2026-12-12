import type { Metadata, Viewport } from 'next';
import './globals.css';
import Shell from '@/components/Shell';

export const metadata: Metadata = { title: 'REVIA · Lost & found for Morocco', description: "What's lost in Morocco finds its way home." };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0B1F1E' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><Shell>{children}</Shell></body></html>;
}
