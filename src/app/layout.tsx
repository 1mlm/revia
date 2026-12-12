import type { Metadata, Viewport } from 'next';
import { Outfit } from 'next/font/google';
import '../../shadcn/styles/globals.css';
import Shell from '@/components/Shell';

const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit' });

export const metadata: Metadata = { title: 'REVIA · Lost & found for Morocco', description: "What's lost in Morocco finds its way home.", icons: { icon: '/icon.svg' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={outfit.variable}>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
