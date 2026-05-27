export type RoleOwnership = {
  queueOwner?: string;
  modmailOwner?: string;
  automodOwner?: string;
  wikiOwner?: string;
  escalationOwner?: string;
  updatedAt: number;
  updatedBy?: string;
};

export type ChecklistState = {
  username: string;
  items: Record<string, boolean>;
  startedAt: number;
  completedAt?: number;
  updatedAt: number;
};

export type ReplayEntry = {
  id: string;
  createdAt: number;
  actor: string;
  action: string;
  targetUser?: string;
  targetId?: string;
  reason?: string;
  annotation?: string;
  rule?: string;
  outcome?: 'approve' | 'remove' | 'ban' | 'warn' | 'lock' | 'other';
};

export const CHECKLIST_ITEMS: readonly string[] = [
  'Read runbook wiki',
  'Review subreddit rules',
  'Shadow mod queue for 1 hour',
  'Handle 5 queue items with senior mod review',
  'Acknowledge escalation process',
] as const;

