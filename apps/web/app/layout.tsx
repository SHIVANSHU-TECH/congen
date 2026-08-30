import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from './providers';
import { APP_NAME } from '@/lib/utils';

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} — AI reels, zero editing`,
    template: `%s · ${APP_NAME}`,
  },
  description:
    'Turn any topic into a polished, Instagram-ready 9:16 reel. Script, visuals, avatar and cinematic render — with you in control at every step.',
};

export const viewport: Viewport = {
  themeColor: '#050509',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
