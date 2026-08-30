'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Sparkles, Crown, Zap, Wand2 } from 'lucide-react';
import {
  Brief,
  CaptionStyle as CaptionStyleEnum,
  ContentStyle as ContentStyleEnum,
  Tone as ToneEnum,
  CREDITS,
} from '@congen/shared';
import { apiClient, ApiError } from '@/lib/api-client';
import { STEPS, maxReachableStep } from '@/lib/status';
import { cn, titleCase } from '@/lib/utils';
import { useToast } from '@/lib/toast';
import { useAuth } from '@/lib/auth-context';
import { Stepper } from '@/components/ui/stepper';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field } from '@/components/ui/input';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { DURATION_OPTIONS } from '@/lib/status';

type Errors = Partial<Record<string, string>>;

export default function CreatePage() {
  const router = useRouter();
  const toast = useToast();
  const { refresh } = useAuth();

  const [topic, setTopic] = useState('');
  const [notes, setNotes] = useState('');
  const [durationSeconds, setDurationSeconds] = useState<number>(30);
  const [contentStyle, setContentStyle] = useState('educational');
  const [tone, setTone] = useState('energetic');
  const [customStyle, setCustomStyle] = useState('');
  const [customTone, setCustomTone] = useState('');
  const [captionStyle, setCaptionStyle] = useState('pill');
  const [renderTier, setRenderTier] = useState<'standard' | 'premium'>(
    'standard',
  );
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);

  const styleOptions = useMemo(
    () =>
      ContentStyleEnum.options.map((v) => ({ value: v, label: titleCase(v) })),
    [],
  );
  const toneOptions = useMemo(
    () => ToneEnum.options.map((v) => ({ value: v, label: titleCase(v) })),
    [],
  );
  const captionOptions = useMemo(
    () =>
      CaptionStyleEnum.options.map((v) => ({ value: v, label: titleCase(v) })),
    [],
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});

    const candidate = {
      topic,
      notes: notes || undefined,
      durationSeconds,
      contentStyle,
      tone,
      customStyle: contentStyle === 'custom' ? customStyle : undefined,
      customTone: tone === 'custom' ? customTone : undefined,
      captionStyle,
      renderTier,
      language: 'en',
    };

    const parsed = Brief.safeParse(candidate);
    if (!parsed.success) {
      const fieldErrors: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    setSubmitting(true);
    try {
      const { project } = await apiClient.createProject(parsed.data);
      toast.success('Reel created', 'Generating your script & scene plan…');
      void refresh();
      router.push(`/app/projects/${project.id}`);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'Failed to create the project';
      toast.error('Could not create reel', message);
      setSubmitting(false);
    }
  }

  return (
    <div>
      <Link
        href="/app"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-white/50 transition-colors hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> Back to projects
      </Link>

      <div className="mb-8">
        <Stepper steps={STEPS} current={0} maxReachable={maxReachableStep('draft')} />
      </div>

      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          Start with a brief
        </h1>
        <p className="mt-1 text-sm text-white/50">
          The more direction you give, the sharper the script. You&apos;ll review
          everything before it renders.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-6" noValidate>
        <Card>
          <CardContent className="space-y-5 pt-6">
            <Field
              label="Topic"
              required
              error={errors.topic}
              hint="What is the reel about? A sentence or a full idea."
              htmlFor="topic"
            >
              <Textarea
                id="topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Why the deep ocean is scarier than space — 3 facts that will keep you up at night"
                rows={3}
                invalid={!!errors.topic}
              />
            </Field>
            <Field
              label="Notes"
              error={errors.notes}
              hint="Optional: must-include facts, links, angle, or things to avoid."
              htmlFor="notes"
            >
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional extra context…"
                rows={2}
              />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-5 pt-6">
            <Field label="Duration" required>
              <div className="grid grid-cols-4 gap-2">
                {DURATION_OPTIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDurationSeconds(d)}
                    className={cn(
                      'rounded-xl border py-3 text-center transition-all',
                      durationSeconds === d
                        ? 'border-accent-400 bg-accent-500/15 text-white shadow-glow'
                        : 'border-line-strong bg-ink-800/60 text-white/60 hover:border-white/25',
                    )}
                  >
                    <span className="block text-lg font-semibold">{d}s</span>
                  </button>
                ))}
              </div>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Content style" error={errors.contentStyle}>
                <Select
                  value={contentStyle}
                  onChange={(e) => setContentStyle(e.target.value)}
                  options={styleOptions}
                />
              </Field>
              <Field label="Tone" error={errors.tone}>
                <Select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  options={toneOptions}
                />
              </Field>
            </div>

            {(contentStyle === 'custom' || tone === 'custom') && (
              <div className="grid gap-4 sm:grid-cols-2">
                {contentStyle === 'custom' && (
                  <Field
                    label="Custom style"
                    required
                    error={errors.customStyle}
                    htmlFor="customStyle"
                  >
                    <Input
                      id="customStyle"
                      value={customStyle}
                      onChange={(e) => setCustomStyle(e.target.value)}
                      placeholder="Describe the style…"
                      invalid={!!errors.customStyle}
                    />
                  </Field>
                )}
                {tone === 'custom' && (
                  <Field
                    label="Custom tone"
                    required
                    error={errors.customTone}
                    htmlFor="customTone"
                  >
                    <Input
                      id="customTone"
                      value={customTone}
                      onChange={(e) => setCustomTone(e.target.value)}
                      placeholder="Describe the tone…"
                      invalid={!!errors.customTone}
                    />
                  </Field>
                )}
              </div>
            )}

            <Field label="Caption style" error={errors.captionStyle}>
              <Select
                value={captionStyle}
                onChange={(e) => setCaptionStyle(e.target.value)}
                options={captionOptions}
              />
            </Field>
          </CardContent>
        </Card>

        {/* Render tier */}
        <Card>
          <CardContent className="pt-6">
            <p className="mb-3 text-xs font-medium uppercase tracking-wider text-white/55">
              Render tier
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <TierOption
                active={renderTier === 'standard'}
                onClick={() => setRenderTier('standard')}
                icon={<Zap className="h-5 w-5" />}
                name="Standard"
                cost={CREDITS.standardRender}
                blurb="Fast, high-quality 1080×1920 render."
              />
              <TierOption
                active={renderTier === 'premium'}
                onClick={() => setRenderTier('premium')}
                icon={<Crown className="h-5 w-5" />}
                name="Premium"
                cost={CREDITS.premiumRender}
                blurb="Extra polish: richer motion & generated fallbacks."
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3">
          <Link href="/app">
            <Button type="button" variant="ghost">
              Cancel
            </Button>
          </Link>
          <Button
            type="submit"
            size="lg"
            loading={submitting}
            leftIcon={<Wand2 className="h-4 w-4" />}
          >
            Generate script
          </Button>
        </div>
      </form>
    </div>
  );
}

function TierOption({
  active,
  onClick,
  icon,
  name,
  cost,
  blurb,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  name: string;
  cost: number;
  blurb: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'flex flex-col gap-2 rounded-2xl border p-4 text-left transition-all',
        active
          ? 'border-accent-400 bg-accent-500/10 shadow-glow'
          : 'border-line-strong bg-ink-800/50 hover:border-white/25',
      )}
    >
      <div className="flex items-center justify-between">
        <span
          className={cn(
            'flex h-9 w-9 items-center justify-center rounded-lg',
            active ? 'bg-accent-500/25 text-accent-100' : 'bg-white/[0.05] text-white/60',
          )}
        >
          {icon}
        </span>
        <span className="inline-flex items-center gap-1 text-sm font-medium text-gold-300">
          <Sparkles className="h-3.5 w-3.5" />
          {cost} credit{cost === 1 ? '' : 's'}
        </span>
      </div>
      <div>
        <p className="font-semibold text-white">{name}</p>
        <p className="mt-0.5 text-sm text-white/50">{blurb}</p>
      </div>
    </button>
  );
}
