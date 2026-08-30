'use client';

import { useRef, useState } from 'react';
import { Play, Film } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface VideoPlayerProps {
  src?: string | null;
  poster?: string | null;
  className?: string;
  /** Message shown when there is no src yet. */
  emptyLabel?: string;
}

/** 9:16 vertical reel player. Native controls, cinematic frame. */
export function VideoPlayer({
  src,
  poster,
  className,
  emptyLabel = 'No video yet',
}: VideoPlayerProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  return (
    <div
      className={cn(
        'relative mx-auto aspect-reel w-full max-w-[300px] overflow-hidden rounded-2xl border border-line-strong bg-ink-900 shadow-pop',
        className,
      )}
    >
      {src ? (
        <>
          <video
            ref={ref}
            src={src}
            poster={poster ?? undefined}
            controls
            playsInline
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            className="h-full w-full bg-black object-contain"
          />
          {!playing && (
            <button
              type="button"
              aria-label="Play video"
              onClick={() => void ref.current?.play()}
              className="group absolute inset-0 flex items-center justify-center bg-gradient-to-t from-ink-950/40 to-transparent"
            >
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-accent-sheen shadow-glow transition-transform group-hover:scale-105">
                <Play className="ml-1 h-7 w-7 fill-white text-white" />
              </span>
            </button>
          )}
        </>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-white/30">
          <Film className="h-10 w-10" />
          <p className="text-sm">{emptyLabel}</p>
        </div>
      )}
    </div>
  );
}
