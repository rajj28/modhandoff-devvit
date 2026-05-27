import { Devvit, Context } from '@devvit/public-api';
import { CHECKLIST_ITEMS } from './types.js';
import { createOrRefreshDashboardPost } from './dashboard.js';
import { onboardingForm, replayAnnotationForm, roleForm } from './forms.js';
import { keys } from './keys.js';
import { ONBOARDING_REMINDER_JOB, OPS_ASSISTANT_JOB } from './scheduler.js';
import { getAllChecklists, getChecklist, getReplay, getRoles, setChecklist } from './store.js';
import { ensureBootstrapWiki, syncOnboardingWiki, syncReplayWiki, writeHandoffPacketWiki } from './wiki.js';

export function registerModHandoffMenus(): void {
  Devvit.addMenuItem({
    label: 'ModHandoff: Open Dashboard Snapshot',
    location: 'subreddit',
    forUserType: 'moderator',
    async onPress(_event, context: Context) {
      await createOrRefreshDashboardPost(context);
      context.ui.showToast('ModHandoff dashboard snapshot posted.');
    },
  });

  Devvit.addMenuItem({
    label: 'ModHandoff: Assign Role Owners',
    location: 'subreddit',
    forUserType: 'moderator',
    onPress: (_event, context: Context) => context.ui.showForm(roleForm),
  });

  Devvit.addMenuItem({
    label: 'ModHandoff: Start New Mod Onboarding',
    location: 'subreddit',
    forUserType: 'moderator',
    onPress: (_event, context: Context) => context.ui.showForm(onboardingForm),
  });

  Devvit.addMenuItem({
    label: 'ModHandoff: Sync Wiki + Schedule Reminders',
    location: 'subreddit',
    forUserType: 'moderator',
    async onPress(_event, context: Context) {
      const subredditName = context.subredditName ?? (await context.reddit.getCurrentSubredditName());
      await ensureBootstrapWiki(context.reddit, subredditName);
      await context.scheduler.runJob({
        name: ONBOARDING_REMINDER_JOB,
        cron: '0 */6 * * *',
      });
      await context.scheduler.runJob({
        name: OPS_ASSISTANT_JOB,
        cron: '15 9 * * *',
      });
      context.ui.showToast('ModHandoff wiki synced, reminders + ops assistant scheduled.');
    },
  });

  Devvit.addMenuItem({
    label: 'ModHandoff: Mark Onboarding Step Complete',
    location: 'subreddit',
    forUserType: 'moderator',
    async onPress(_event, context: Context) {
      const subredditName = context.subredditName ?? (await context.reddit.getCurrentSubredditName());
      const username = (await context.reddit.getCurrentUsername()) ?? '';
      if (!username) {
        context.ui.showToast('No current user context.');
        return;
      }
      const state = await getChecklist(context.redis, subredditName, username);
      if (!state) {
        context.ui.showToast(`No checklist found for u/${username}.`);
        return;
      }

      const pending = CHECKLIST_ITEMS.find((item) => !state.items[item]);
      if (!pending) {
        context.ui.showToast('Checklist already complete.');
        return;
      }
      state.items[pending] = true;
      state.updatedAt = Date.now();
      if (Object.values(state.items).every(Boolean)) state.completedAt = Date.now();

      await setChecklist(context.redis, subredditName, username, state);
      const done = Object.values(state.items).filter(Boolean).length;
      context.ui.showToast(`Checklist progress: ${done}/${CHECKLIST_ITEMS.length}`);
    },
  });

  Devvit.addMenuItem({
    label: 'ModHandoff: Annotate Decision (Replay)',
    location: 'post',
    forUserType: 'moderator',
    async onPress(event, context: Context) {
      const subredditName = context.subredditName ?? (await context.reddit.getCurrentSubredditName());
      const actor = (await context.reddit.getCurrentUsername()) ?? 'unknown';
      await context.redis.set(keys.pendingAnnotation(subredditName, actor), event.targetId);
      context.ui.showForm(replayAnnotationForm);
    },
  });

  Devvit.addMenuItem({
    label: 'ModHandoff: Generate Handoff Packet (Wiki + Post)',
    location: 'subreddit',
    forUserType: 'moderator',
    async onPress(_event, context: Context) {
      const subredditName = context.subredditName ?? (await context.reddit.getCurrentSubredditName());
      const [roles, replay, checklists] = await Promise.all([
        getRoles(context.redis, subredditName),
        getReplay(context.redis, subredditName),
        getAllChecklists(context.redis, subredditName),
      ]);

      const packet = [
        '# ModHandoff Handoff Packet',
        '',
        `Generated: ${new Date().toISOString()}`,
        '',
        '## Role Owners',
        `- Queue: ${roles.queueOwner ?? 'Unassigned'}`,
        `- Modmail: ${roles.modmailOwner ?? 'Unassigned'}`,
        `- Automod: ${roles.automodOwner ?? 'Unassigned'}`,
        `- Wiki: ${roles.wikiOwner ?? 'Unassigned'}`,
        `- Escalations: ${roles.escalationOwner ?? 'Unassigned'}`,
        '',
        '## Active Onboarding',
        checklists.length === 0
          ? '- None'
          : checklists
              .filter((c) => !c.completedAt)
              .slice(0, 10)
              .map((c) => {
                const total = Object.keys(c.items).length;
                const done = Object.values(c.items).filter(Boolean).length;
                return `- u/${c.username}: ${done}/${total} (updated ${new Date(c.updatedAt).toLocaleString()})`;
              })
              .join('\n'),
        '',
        '## Recent Decisions (Replay)',
        replay.length === 0
          ? '- None yet'
          : replay
              .slice(0, 10)
              .map((r) => {
                const bits = [
                  new Date(r.createdAt).toLocaleString(),
                  r.action,
                  `by u/${r.actor}`,
                  r.rule ? `rule: ${r.rule}` : '',
                  r.outcome ? `outcome: ${r.outcome}` : '',
                  r.annotation ? `note: ${r.annotation}` : '',
                ].filter(Boolean);
                return `- ${bits.join(' | ')}`;
              })
              .join('\n'),
        '',
        '## Canonical Docs',
        `- Runbook: /r/${subredditName}/wiki/modhandoff/runbook`,
        `- Roles: /r/${subredditName}/wiki/modhandoff/roles`,
        `- Onboarding: /r/${subredditName}/wiki/modhandoff/onboarding`,
        `- Replay: /r/${subredditName}/wiki/modhandoff/replay`,
      ].join('\n');

      await writeHandoffPacketWiki(context.reddit, subredditName, packet);
      await syncOnboardingWiki(context.reddit, subredditName, checklists);
      await syncReplayWiki(context.reddit, subredditName, replay);

      await context.reddit.submitPost({
        subredditName,
        title: 'ModHandoff: Handoff Packet (auto-generated)',
        text: packet,
      });
      context.ui.showToast('Handoff packet generated (wiki + post).');
    },
  });

  Devvit.addMenuItem({
    label: 'ModHandoff: Show Ownership Snapshot',
    location: 'subreddit',
    forUserType: 'moderator',
    async onPress(_event, context: Context) {
      const subredditName = context.subredditName ?? (await context.reddit.getCurrentSubredditName());
      const roles = await getRoles(context.redis, subredditName);
      context.ui.showToast(
        `Queue: ${roles.queueOwner ?? '—'} | Modmail: ${roles.modmailOwner ?? '—'} | ` +
        `Automod: ${roles.automodOwner ?? '—'}`
      );
    },
  });
}

