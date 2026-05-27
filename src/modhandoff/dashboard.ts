import type { Context } from '@devvit/public-api';
import { wikiPages } from './keys.js';
import { getChecklistUsers, getReplay, getRoles } from './store.js';

export async function createOrRefreshDashboardPost(context: Context): Promise<void> {
  const subredditName = context.subredditName ?? (await context.reddit.getCurrentSubredditName());
  const [roles, replay, checklistUsers] = await Promise.all([
    getRoles(context.redis, subredditName),
    getReplay(context.redis, subredditName),
    getChecklistUsers(context.redis, subredditName),
  ]);

  const body = [
    '## ModHandoff Dashboard',
    '',
    '### Role Ownership',
    `- Queue: ${roles.queueOwner ?? 'Unassigned'}`,
    `- Modmail: ${roles.modmailOwner ?? 'Unassigned'}`,
    `- Automod: ${roles.automodOwner ?? 'Unassigned'}`,
    `- Wiki: ${roles.wikiOwner ?? 'Unassigned'}`,
    `- Escalations: ${roles.escalationOwner ?? 'Unassigned'}`,
    '',
    '### Onboarding',
    `- Active onboarding users: ${checklistUsers.length}`,
    '',
    '### Action Replay',
    replay.length === 0
      ? '- No replay entries yet'
      : replay
          .slice(0, 8)
          .map(
            (r) =>
              `- ${new Date(r.createdAt).toLocaleString()} | ${r.action} by u/${r.actor}` +
              (r.targetUser ? ` on u/${r.targetUser}` : '')
          )
          .join('\n'),
    '',
    '### Wiki Shortcuts',
    `- Runbook: /r/${subredditName}/wiki/${wikiPages.runbook}`,
    `- Roles: /r/${subredditName}/wiki/${wikiPages.roles}`,
    `- Onboarding: /r/${subredditName}/wiki/${wikiPages.onboarding}`,
    `- Replay: /r/${subredditName}/wiki/${wikiPages.replay}`,
  ].join('\n');

  await context.reddit.submitPost({
    subredditName,
    title: 'ModHandoff Dashboard Snapshot',
    text: body,
  });
}

