'use client';

import { useRef } from 'react';
import { Check, Video, ImageIcon, Star } from 'lucide-react';
import { Badge } from './ui/badge';
import { cn, titleCase } from '@/lib/utils';
import type { Asset } from '@/lib/types';

const sourceTone: Record<string, 'accent' | 'gold' | 'info' | 'neutral'> = {
  pexels: 'info',
  pixabay: 'accent',
  generated: 'gold',
  avatar: 'accent',
  upload: 'neutral',
};

export function AssetCard({
  asset,
  selected,
  onSelect,
}: {
  asset: Asset;
  selected: boolean;
  onSelect: (asset: Asset) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const isVideo = asset.kind === 'video';

  return (
    <button
      type="button"
      onClick={() => onSelect(asset)}
      aria-pressed={selected}
      onMouseEnter={() => isVideo && void videoRef.current?.play()}
      onMouseLeave={() => {
        if (isVideo && videoRef.current) {
          videoRef.current.pause();
          videoRef.current.currentTime = 0;
        }
      }}
      className={cn(
        'group relative aspect-reel overflow-hidden rounded-xl border bg-ink-900 text-left transition-all',
        selected
          ? 'border-accent-400 shadow-glow'
          : 'border-line hover:border-line-strong hover:-translate-y-0.5',
      )}
    >
      {isVideo ? (
        <video
          ref={videoRef}
          src={asset.sourceUrl}
          muted
          loop
          playsInline
          preload="metadata"
          className="h-full w-full object-cover"
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={asset.sourceUrl}
          alt={asset.attribution?.author ?? 'candidate asset'}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      )}

      {/* top gradient + badges */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-1 bg-gradient-to-b from-ink-950/80 to-transparent p-2">
        <Badge tone={sourceTone[asset.source] ?? 'neutral'}>
          {asset.source}
        </Badge>
        <span className="inline-flex items-center gap-0.5 rounded-full bg-ink-950/70 px-1.5 py-0.5 text-2xs text-white/70">
          {isVideo ? (
            <Video className="h-3 w-3" />
          ) : (
            <ImageIcon className="h-3 w-3" />
          )}
        </span>
      </div>

      {/* bottom: score */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-ink-950/85 to-transparent p-2">
        <span className="inline-flex items-center gap-1 text-2xs font-medium text-gold-300">
          <Star className="h-3 w-3 fill-gold-400 text-gold-400" />
          {(asset.score * 100).toFixed(0)}
        </span>
        <span className="text-2xs text-white/50">{titleCase(asset.orientation)}</span>
      </div>

      {/* selected check */}
      <div
        className={cn(
          'absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full transition-all',
          selected
            ? 'scale-100 bg-accent-sheen opacity-100 shadow-glow'
            : 'scale-75 opacity-0',
        )}
      >
        <Check className="h-4 w-4 text-white" />
      </div>
    </button>
  );
}
