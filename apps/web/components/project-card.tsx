'use client';

import Link from 'next/link';
import { Film, MoreVertical, Trash2, Clock } from 'lucide-react';
import { useState } from 'react';
import { Card } from './ui/card';
import { StatusBadge } from './status-badge';
import { Badge } from './ui/badge';
import { timeAgo } from '@/lib/utils';
import type { ProjectSummary } from '@/lib/types';

export function ProjectCard({
  project,
  onDelete,
}: {
  project: ProjectSummary;
  onDelete?: (id: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <Card interactive className="group relative overflow-hidden">
      <Link
        href={`/app/projects/${project.id}`}
        className="flex gap-4 p-4"
        aria-label={`Open ${project.title}`}
      >
        {/* 9:16 thumbnail */}
        <div className="relative aspect-reel w-[72px] shrink-0 overflow-hidden rounded-lg border border-line bg-ink-900">
          {project.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={project.thumbnailUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-white/20">
              <Film className="h-6 w-6" />
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start justify-between gap-2">
            <StatusBadge status={project.status} />
            <Badge tone={project.renderTier === 'premium' ? 'gold' : 'neutral'}>
              {project.renderTier}
            </Badge>
          </div>
          <h3 className="mt-2 line-clamp-2 text-[0.95rem] font-semibold leading-snug text-white group-hover:text-accent-100">
            {project.title || 'Untitled reel'}
          </h3>
          <p className="mt-auto flex items-center gap-1.5 pt-3 text-xs text-white/40">
            <Clock className="h-3 w-3" />
            {timeAgo(project.updatedAt)}
          </p>
        </div>
      </Link>

      {onDelete && (
        <div className="absolute right-2 top-2">
          <button
            aria-label="Project actions"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen((o) => !o);
            }}
            className="rounded-lg p-1.5 text-white/40 opacity-0 transition-opacity hover:bg-white/10 hover:text-white focus-visible:opacity-100 group-hover:opacity-100"
          >
            <MoreVertical className="h-4 w-4" />
          </button>
          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={(e) => {
                  e.preventDefault();
                  setMenuOpen(false);
                }}
              />
              <div className="glass-strong absolute right-0 top-9 z-20 w-40 rounded-xl p-1 shadow-pop">
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    setMenuOpen(false);
                    onDelete(project.id);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-danger transition-colors hover:bg-danger/10"
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
