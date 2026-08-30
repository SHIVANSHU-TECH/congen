'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LabeledInput } from '@/components/ui/input';
import { useAuth } from '@/lib/auth-context';
import { ApiError } from '@/lib/api-client';
import { useToast } from '@/lib/toast';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const params = useSearchParams();
  const { login, register } = useAuth();
  const toast = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === 'register';
  const redirect = params.get('redirect') || '/app';

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isRegister) {
        await register(email, password, name || undefined);
        toast.success('Welcome to ConGen', 'Your account is ready.');
      } else {
        await login(email, password);
      }
      router.push(redirect);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Something went wrong. Please try again.';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">
        {isRegister ? 'Create your account' : 'Welcome back'}
      </h1>
      <p className="mt-1.5 text-sm text-white/50">
        {isRegister
          ? 'Start turning ideas into reels in minutes.'
          : 'Log in to your reel studio.'}
      </p>

      <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
        {isRegister && (
          <LabeledInput
            label="Name"
            type="text"
            autoComplete="name"
            placeholder="Ada Lovelace"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
        <LabeledInput
          label="Email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@studio.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <LabeledInput
          label="Password"
          type="password"
          required
          minLength={isRegister ? 8 : undefined}
          autoComplete={isRegister ? 'new-password' : 'current-password'}
          placeholder="••••••••"
          hint={isRegister ? 'At least 8 characters' : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {isRegister ? 'Create account' : 'Log in'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-white/50">
        {isRegister ? 'Already have an account?' : "Don't have an account?"}{' '}
        <Link
          href={isRegister ? '/login' : '/register'}
          className="font-medium text-accent-300 hover:text-accent-200"
        >
          {isRegister ? 'Log in' : 'Sign up'}
        </Link>
      </p>
    </div>
  );
}
