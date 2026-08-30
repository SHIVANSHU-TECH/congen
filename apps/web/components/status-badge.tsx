import { Badge } from './ui/badge';
import { PROJECT_STATUS_META } from '@/lib/status';
import type { ProjectStatus } from '@/lib/types';

export function StatusBadge({ status }: { status: ProjectStatus }) {
  const meta = PROJECT_STATUS_META[status];
  const active = status === 'rendering';
  return (
    <Badge tone={meta.tone} dot pulse={active}>
      {meta.label}
    </Badge>
  );
}
