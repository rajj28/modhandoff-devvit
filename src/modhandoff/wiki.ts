import type { RedditAPIClient } from '@devvit/public-api';
import { wikiPages } from './keys.js';
import type { ChecklistState, ReplayEntry, RoleOwnership } from './types.js';

async function ensurePage(
  reddit: RedditAPIClient,
  subredditName: string,
  page: string,
  content: string,
  reason: string
): Promise<void> {
  try {
    await reddit.getWikiPage(subredditName, page);
  } catch {
    await reddit.createWikiPage({
      subredditName,
      page,
      content,
      reason,
    });
  }
}

export async function ensureBootstrapWiki(reddit: RedditAPIClient, subredditName: string): Promise<void> {
  await ensurePage(
    reddit,
    subredditName,
    wikiPages.runbook,
    [
      '# ModHandoff Runbook',
      '',
      'This page stores how moderation works in this community.',
      '',
      '## Queue Rules',
      '- Add your queue SOP here',
      '',
      '## Escalation Policy',
      '- Add incident escalation guidance here',
      '',
      '## Ban Appeal Policy',
      '- Add your ban appeal standards here',
    ].join('\n'),
    'Initialize ModHandoff runbook'
  );

  await ensurePage(
    reddit,
    subredditName,
    wikiPages.roles,
    '# ModHandoff Role Ownership\n\nRole ownership will be synced here by the app.',
    'Initialize ModHandoff roles'
  );

  await ensurePage(
    reddit,
    subredditName,
    wikiPages.onboarding,
    '# ModHandoff Onboarding\n\nNew mod onboarding checklist snapshots will be synced here.',
    'Initialize ModHandoff onboarding'
  );

  await ensurePage(
    reddit,
    subredditName,
    wikiPages.replay,
    '# ModHandoff Action Replay\n\nAnnotated moderation decisions are listed here.',
    'Initialize ModHandoff replay'
  );

  await ensurePage(
    reddit,
    subredditName,
    wikiPages.handoffPacket,
    '# ModHandoff Handoff Packet\n\nUse the menu action to generate the latest packet.',
    'Initialize ModHandoff handoff packet'
  );
}

export async function syncRolesWiki(
  reddit: RedditAPIClient,
  subredditName: string,
  roles: RoleOwnership
): Promise<void> {
  const content = [
    '# ModHandoff Role Ownership',
    '',
    `Updated: ${new Date(roles.updatedAt).toISOString()}`,
    '',
    `- Queue Owner: ${roles.queueOwner ?? 'Unassigned'}`,
    `- Modmail Owner: ${roles.modmailOwner ?? 'Unassigned'}`,
    `- Automod Owner: ${roles.automodOwner ?? 'Unassigned'}`,
    `- Wiki Owner: ${roles.wikiOwner ?? 'Unassigned'}`,
    `- Escalation Owner: ${roles.escalationOwner ?? 'Unassigned'}`,
  ].join('\n');

  await reddit.updateWikiPage({
    subredditName,
    page: wikiPages.roles,
    content,
    reason: 'Sync role ownership from ModHandoff',
  });
}

export async function syncReplayWiki(
  reddit: RedditAPIClient,
  subredditName: string,
  entries: ReplayEntry[]
): Promise<void> {
  const lines = ['# ModHandoff Action Replay', ''];
  for (const entry of entries.slice(0, 30)) {
    lines.push(
      `- ${new Date(entry.createdAt).toISOString()} | ${entry.action} | actor: u/${entry.actor}` +
        (entry.rule ? ` | rule: ${entry.rule}` : '') +
        (entry.outcome ? ` | outcome: ${entry.outcome}` : '') +
        (entry.targetUser ? ` | target: u/${entry.targetUser}` : '') +
        (entry.annotation ? ` | note: ${entry.annotation}` : '')
    );
  }

  await reddit.updateWikiPage({
    subredditName,
    page: wikiPages.replay,
    content: lines.join('\n'),
    reason: 'Sync action replay from ModHandoff',
  });
}

export async function syncOnboardingWiki(
  reddit: RedditAPIClient,
  subredditName: string,
  states: ChecklistState[]
): Promise<void> {
  const lines = ['# ModHandoff Onboarding', ''];
  if (states.length === 0) {
    lines.push('- No active onboarding checklists.');
  } else {
    for (const s of states) {
      const total = Object.keys(s.items).length;
      const done = Object.values(s.items).filter(Boolean).length;
      lines.push(
        `- u/${s.username} | ${done}/${total} | updated: ${new Date(s.updatedAt).toISOString()}` +
          (s.completedAt ? ` | completed: ${new Date(s.completedAt).toISOString()}` : '')
      );
    }
  }
  await reddit.updateWikiPage({
    subredditName,
    page: wikiPages.onboarding,
    content: lines.join('\n'),
    reason: 'Sync onboarding checklists from ModHandoff',
  });
}

export async function writeHandoffPacketWiki(
  reddit: RedditAPIClient,
  subredditName: string,
  packetMarkdown: string
): Promise<void> {
  await reddit.updateWikiPage({
    subredditName,
    page: wikiPages.handoffPacket,
    content: packetMarkdown,
    reason: 'Generate ModHandoff handoff packet',
  });
}

