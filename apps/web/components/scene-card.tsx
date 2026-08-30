'use client';

import { useMemo, useState } from 'react';
import {
  Pencil,
  Check,
  X,
  Plus,
  Volume2,
  Music,
  Sparkles,
  Clapperboard,
  Search,
} from 'lucide-react';
import {
  Layout as LayoutEnum,
  Motion as MotionEnum,
  Sfx as SfxEnum,
  BgmMood as BgmMoodEnum,
  VisualType as VisualTypeEnum,
} from '@congen/shared';
import { Card } from './ui/card';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { Input, Field } from './ui/input';
import { Select, type SelectOption } from './ui/select';
import { cn, titleCase } from '@/lib/utils';
import type { Scene, ScenePatch } from '@/lib/types';

const opts = (values: readonly string[]): SelectOption[] =>
  values.map((v) => ({ value: v, label: titleCase(v) }));

const VISUAL_OPTS = opts(VisualTypeEnum.options);
const LAYOUT_OPTS = opts(LayoutEnum.options);
const MOTION_OPTS = opts(MotionEnum.options);
const SFX_OPTS = opts(SfxEnum.options);
const BGM_OPTS = opts(BgmMoodEnum.options);

function highlightCaption(
  caption: string,
  emphasis: Scene['caption_emphasis'],
) {
  if (!emphasis?.length) return caption;
  // Build a case-insensitive splitter over emphasis phrases.
  const escaped = emphasis
    .map((e) => e.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .filter(Boolean);
  if (!escaped.length) return caption;
  const re = new RegExp(`(${escaped.join('|')})`, 'ig');
  const parts = caption.split(re);
  return parts.map((part, i) => {
    const match = emphasis.find(
      (e) => e.text.toLowerCase() === part.toLowerCase(),
    );
    return match ? (
      <span
        key={i}
        className="font-semibold"
        style={{ color: match.color ?? '#ffd24c' }}
      >
        {part}
      </span>
    ) : (
      <span key={i}>{part}</span>
    );
  });
}

export interface SceneCardProps {
  scene: Scene;
  index: number;
  onSave: (sceneId: number, patch: ScenePatch) => Promise<void>;
}

export function SceneCard({ scene, index, onSave }: SceneCardProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<ScenePatch>({});
  const [emphasisInput, setEmphasisInput] = useState('');
  const [emphasisError, setEmphasisError] = useState<string | null>(null);

  const value = useMemo(() => ({ ...scene, ...draft }), [scene, draft]);
  const dur = (scene.end - scene.start).toFixed(1);

  function set<K extends keyof ScenePatch>(key: K, v: ScenePatch[K]) {
    setDraft((d) => ({ ...d, [key]: v }));
  }

  function beginEdit() {
    setDraft({});
    setEmphasisInput('');
    setEmphasisError(null);
    setEditing(true);
  }

  function addEmphasis() {
    const text = emphasisInput.trim();
    if (!text) return;
    const caption = value.caption ?? '';
    if (!caption.toLowerCase().includes(text.toLowerCase())) {
      setEmphasisError('Phrase must appear in the caption');
      return;
    }
    const current = value.caption_emphasis ?? [];
    if (current.some((e) => e.text.toLowerCase() === text.toLowerCase())) {
      setEmphasisInput('');
      return;
    }
    set('caption_emphasis', [...current, { text }]);
    setEmphasisInput('');
    setEmphasisError(null);
  }

  function removeEmphasis(text: string) {
    set(
      'caption_emphasis',
      (value.caption_emphasis ?? []).filter((e) => e.text !== text),
    );
  }

  async function save() {
    if (Object.keys(draft).length === 0) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      await onSave(scene.id, draft);
      setEditing(false);
      setDraft({});
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card
      className={cn(
        'overflow-hidden transition-shadow',
        editing && 'ring-1 ring-accent-400/40',
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div className="flex items-center gap-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-500/15 text-xs font-semibold text-accent-200">
            {index + 1}
          </span>
          <span className="text-xs text-white/40">
            {scene.start.toFixed(1)}s – {scene.end.toFixed(1)}s
            <span className="ml-2 text-white/30">({dur}s)</span>
          </span>
        </div>
        {editing ? (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setDraft({});
                setEditing(false);
              }}
              leftIcon={<X className="h-3.5 w-3.5" />}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              loading={saving}
              onClick={save}
              leftIcon={<Check className="h-3.5 w-3.5" />}
            >
              Save
            </Button>
          </div>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            onClick={beginEdit}
            leftIcon={<Pencil className="h-3.5 w-3.5" />}
          >
            Edit
          </Button>
        )}
      </div>

      <div className="space-y-4 p-5">
        {editing ? (
          <>
            <Field label="Narration">
              <Textarea
                value={value.narration}
                onChange={(e) => set('narration', e.target.value)}
                rows={3}
              />
            </Field>
            <Field label="Caption" hint="Shown on screen (may condense narration)">
              <Input
                value={value.caption}
                onChange={(e) => set('caption', e.target.value)}
              />
            </Field>
            <Field
              label="Emphasis keywords"
              error={emphasisError ?? undefined}
              hint="Highlighted words — each must appear in the caption"
            >
              <div className="flex flex-wrap gap-2">
                {(value.caption_emphasis ?? []).map((e) => (
                  <span
                    key={e.text}
                    className="inline-flex items-center gap-1 rounded-full border border-gold-400/30 bg-gold-400/10 px-2.5 py-1 text-xs text-gold-300"
                  >
                    {e.text}
                    <button
                      onClick={() => removeEmphasis(e.text)}
                      aria-label={`Remove ${e.text}`}
                      className="text-gold-300/60 hover:text-gold-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <Input
                  value={emphasisInput}
                  onChange={(e) => setEmphasisInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addEmphasis();
                    }
                  }}
                  placeholder="Add a keyword…"
                  className="h-9"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={addEmphasis}
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add
                </Button>
              </div>
            </Field>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label="Visual">
                <Select
                  value={value.visual_type}
                  onChange={(e) =>
                    set('visual_type', e.target.value as Scene['visual_type'])
                  }
                  options={VISUAL_OPTS}
                />
              </Field>
              <Field label="Layout">
                <Select
                  value={value.layout}
                  onChange={(e) =>
                    set('layout', e.target.value as Scene['layout'])
                  }
                  options={LAYOUT_OPTS}
                />
              </Field>
              <Field label="Motion">
                <Select
                  value={value.motion}
                  onChange={(e) =>
                    set('motion', e.target.value as Scene['motion'])
                  }
                  options={MOTION_OPTS}
                />
              </Field>
              <Field label="SFX">
                <Select
                  value={value.sfx}
                  onChange={(e) => set('sfx', e.target.value as Scene['sfx'])}
                  options={SFX_OPTS}
                />
              </Field>
              <Field label="BGM mood">
                <Select
                  value={value.bgm_mood}
                  onChange={(e) =>
                    set('bgm_mood', e.target.value as Scene['bgm_mood'])
                  }
                  options={BGM_OPTS}
                />
              </Field>
              <Field label="Asset query">
                <Input
                  value={value.asset_query ?? ''}
                  onChange={(e) =>
                    set('asset_query', e.target.value || null)
                  }
                  placeholder="stock search…"
                  className="h-11"
                />
              </Field>
            </div>
          </>
        ) : (
          <>
            <div>
              <p className="text-[0.7rem] uppercase tracking-wider text-white/40">
                Narration
              </p>
              <p className="mt-1 text-sm leading-relaxed text-white/85">
                {scene.narration}
              </p>
            </div>
            <div>
              <p className="text-[0.7rem] uppercase tracking-wider text-white/40">
                Caption
              </p>
              <p className="mt-1 text-sm leading-relaxed text-white/70">
                {highlightCaption(scene.caption, scene.caption_emphasis)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge tone="accent">
                <Clapperboard className="mr-1 h-3 w-3" />
                {titleCase(scene.visual_type)}
              </Badge>
              {scene.layout !== 'auto' && (
                <Badge>{titleCase(scene.layout)}</Badge>
              )}
              {scene.motion !== 'none' && (
                <Badge>
                  <Sparkles className="mr-1 h-3 w-3" />
                  {titleCase(scene.motion)}
                </Badge>
              )}
              {scene.sfx !== 'none' && (
                <Badge tone="info">
                  <Volume2 className="mr-1 h-3 w-3" />
                  {scene.sfx}
                </Badge>
              )}
              {scene.bgm_mood !== 'neutral' && (
                <Badge tone="gold">
                  <Music className="mr-1 h-3 w-3" />
                  {scene.bgm_mood}
                </Badge>
              )}
              {scene.asset_query && (
                <Badge>
                  <Search className="mr-1 h-3 w-3" />
                  {scene.asset_query}
                </Badge>
              )}
            </div>
          </>
        )}
      </div>
    </Card>
  );
}
