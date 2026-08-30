'use client';

import Link from 'next/link';
import { ArrowRight, Clapperboard, Sparkles, Wand2, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/lib/auth-context';

const FEATURES = [
  {
    icon: <Wand2 className="h-5 w-5" />,
    title: 'Topic → script → reel',
    body: 'AI writes the script and a validated scene plan. You review every beat.',
  },
  {
    icon: <Clapperboard className="h-5 w-5" />,
    title: 'Cinematic composition',
    body: 'Stock b-roll, a talking-head avatar, kinetic captions and a mood-matched score.',
  },
  {
    icon: <ShieldCheck className="h-5 w-5" />,
    title: 'You approve each stage',
    body: 'Human-in-the-loop checkpoints — nothing renders without your sign-off.',
  },
];

export default function LandingPage() {
  const { status } = useAuth();
  const authed = status === 'authenticated';

  return (
    <main className="relative min-h-screen overflow-hidden">
      {/* header */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Logo />
        <div className="flex items-center gap-3">
          {authed ? (
            <Link href="/app">
              <Button size="sm" rightIcon={<ArrowRight className="h-4 w-4" />}>
                Dashboard
              </Button>
            </Link>
          ) : (
            <>
              <Link href="/login">
                <Button size="sm" variant="ghost">
                  Log in
                </Button>
              </Link>
              <Link href="/register">
                <Button size="sm">Get started</Button>
              </Link>
            </>
          )}
        </div>
      </header>

      {/* hero */}
      <section className="mx-auto max-w-6xl px-6 pb-20 pt-16 sm:pt-24">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className="max-w-3xl"
        >
          <Badge tone="accent" className="mb-6">
            <Sparkles className="mr-1 h-3 w-3" /> AI short-form studio
          </Badge>
          <h1 className="text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            The <span className="text-gradient">reel studio</span> that writes,
            shoots and edits itself.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/55">
            Give ConGen a topic. Get a polished, Instagram-ready 9:16 reel —
            script, visuals, avatar and a cinematic render. You stay in control
            at every checkpoint.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link href={authed ? '/app' : '/register'}>
              <Button size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
                {authed ? 'Open dashboard' : 'Create your first reel'}
              </Button>
            </Link>
            {!authed && (
              <Link href="/login">
                <Button size="lg" variant="outline">
                  I have an account
                </Button>
              </Link>
            )}
          </div>
        </motion.div>

        {/* feature grid */}
        <div className="mt-20 grid gap-4 sm:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 + i * 0.08 }}
              className="glass rounded-2xl p-6 shadow-card"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-accent-500/15 text-accent-200">
                {f.icon}
              </div>
              <h3 className="text-base font-semibold">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-white/50">
                {f.body}
              </p>
            </motion.div>
          ))}
        </div>
      </section>
    </main>
  );
}
