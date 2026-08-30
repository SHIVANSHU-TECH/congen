'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Clapperboard, RefreshCw, AlertTriangle } from 'lucide-react';
import { apiClient, ApiError } from '@/lib/api-client';
import type { ProjectSummary } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/empty-state';
import { ProjectCard } from '@/components/project-card';
import { useToast } from '@/lib/toast';

export default function DashboardPage() {
  const toast = useToast();
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setError(null);
    try {
      const { projects } = await apiClient.listProjects(signal);
      setProjects(projects);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setError(
        err instanceof ApiError ? err.message : 'Failed to load projects',
      );
      setProjects([]);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const id = deleteTarget.id;
    // Optimistic removal.
    setProjects((prev) => prev?.filter((p) => p.id !== id) ?? null);
    try {
      await apiClient.deleteProject(id);
      toast.success('Project deleted');
    } catch (err) {
      toast.error(
        'Could not delete project',
        err instanceof ApiError ? err.message : undefined,
      );
      void load();
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Your reels
          </h1>
          <p className="mt-1 text-sm text-white/50">
            Every project moves through script, visuals, avatar and render — you
            approve each step.
          </p>
        </div>
        <Link href="/app/create">
          <Button leftIcon={<Plus className="h-4 w-4" />}>New Reel</Button>
        </Link>
      </div>

      <div className="mt-8">
        {projects === null ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Card key={i} className="p-4">
                <div className="flex gap-4">
                  <Skeleton className="aspect-reel w-[72px] rounded-lg" />
                  <div className="flex-1 space-y-3 py-1">
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : error ? (
          <EmptyState
            icon={<AlertTriangle className="h-6 w-6 text-danger" />}
            title="Couldn't load your projects"
            description={error}
            action={
              <Button
                variant="secondary"
                onClick={() => void load()}
                leftIcon={<RefreshCw className="h-4 w-4" />}
              >
                Try again
              </Button>
            }
          />
        ) : projects.length === 0 ? (
          <EmptyState
            icon={<Clapperboard className="h-6 w-6" />}
            title="No reels yet"
            description="Start with a topic and let ConGen draft the script, source visuals and compose your first cinematic reel."
            action={
              <Link href="/app/create">
                <Button leftIcon={<Plus className="h-4 w-4" />}>
                  Create your first reel
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                onDelete={() =>
                  setDeleteTarget(p)
                }
              />
            ))}
          </div>
        )}
      </div>

      <Modal
        open={!!deleteTarget}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete this reel?"
        description={`"${deleteTarget?.title || 'Untitled reel'}" and its assets will be permanently removed. This cannot be undone.`}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={confirmDelete}>
              Delete
            </Button>
          </>
        }
      />
    </div>
  );
}
