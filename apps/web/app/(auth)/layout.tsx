import Link from 'next/link';
import { Sparkles, Clapperboard, Wand2 } from 'lucide-react';
import { Logo } from '@/components/logo';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden border-r border-line lg:block">
        <div className="absolute inset-0 bg-grid-faint [background-size:32px_32px] opacity-40" />
        <div className="absolute -left-24 top-1/3 h-96 w-96 rounded-full bg-accent-600/20 blur-3xl" />
        <div className="absolute -right-10 bottom-10 h-72 w-72 rounded-full bg-gold-400/10 blur-3xl" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Link href="/">
            <Logo />
          </Link>
          <div className="max-w-md">
            <h2 className="text-3xl font-semibold leading-tight tracking-tight">
              From a single idea to a{' '}
              <span className="text-gradient">scroll-stopping reel</span>.
            </h2>
            <ul className="mt-8 space-y-4">
              {[
                { icon: <Wand2 className="h-4 w-4" />, t: 'AI script + validated scene plan' },
                { icon: <Clapperboard className="h-4 w-4" />, t: 'Cinematic 9:16 composition' },
                { icon: <Sparkles className="h-4 w-4" />, t: 'You approve every stage' },
              ].map((item) => (
                <li key={item.t} className="flex items-center gap-3 text-white/70">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.05] text-accent-200">
                    {item.icon}
                  </span>
                  {item.t}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-white/30">
            © {new Date().getFullYear()} ConGen. Crafted for creators.
          </p>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Link href="/">
              <Logo />
            </Link>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
