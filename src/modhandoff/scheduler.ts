import { Devvit, JobContext } from '@devvit/public-api';
import { keys } from './keys.js';
import { getChecklist, getChecklistUsers, getRoles } from './store.js';

export const ONBOARDING_REMINDER_JOB = 'modhandoff_onboarding_reminder';
export const OPS_ASSISTANT_JOB = 'modhandoff_ops_assistant';

export function registerModHandoffScheduler(): void {
  Devvit.addSchedulerJob({
    name: ONBOARDING_REMINDER_JOB,
    onRun: async (_event, context: JobContext) => {
      const subredditName = context.subredditName ?? (await context.reddit.getCurrentSubredditName());
      const users = await getChecklistUsers(context.redis, subredditName);
      if (users.length === 0) return;

      const now = Date.now();
      const lastReminderAt = Number((await context.redis.get(keys.lastReminderAt(subredditName))) ?? '0');
      // avoid spam: once every 12h
      if (now - lastReminderAt < 12 * 60 * 60 * 1000) return;

      for (const username of users) {
        const state = await getChecklist(context.redis, subredditName, username);
        if (!state || state.completedAt) continue;
        const total = Object.keys(state.items).length;
        const done = Object.values(state.items).filter(Boolean).length;
        if (done >= total) continue;

        await context.reddit.sendPrivateMessage({
          to: username,
          subject: `ModHandoff reminder for r/${subredditName}`,
          text: `Your onboarding checklist is ${done}/${total} complete. Please continue with your assigned mentor.`,
        });
      }

      await context.redis.set(keys.lastReminderAt(subredditName), String(now));
    },
  });

  Devvit.addSchedulerJob({
    name: OPS_ASSISTANT_JOB,
    onRun: async (_event, context: JobContext) => {
      const subredditName = context.subredditName ?? (await context.reddit.getCurrentSubredditName());
      const roles = await getRoles(context.redis, subredditName);

      // Identify who to notify (prefer escalation owner, else wiki owner, else first moderator)
      let notifyUser =
        roles.escalationOwner ??
        roles.wikiOwner ??
        roles.modmailOwner ??
        roles.queueOwner ??
        undefined;

      if (!notifyUser) {
        try {
          const mods = await context.reddit.getModerators({ subredditName, limit: 1 }).all();
          notifyUser = (mods[0] as any)?.username ?? (mods[0] as any)?.name;
        } catch {
          notifyUser = undefined;
        }
      }

      const missingRoles: string[] = [];
      if (!roles.queueOwner) missingRoles.push('Queue owner');
      if (!roles.modmailOwner) missingRoles.push('Modmail owner');
      if (!roles.automodOwner) missingRoles.push('Automod owner');
      if (!roles.wikiOwner) missingRoles.push('Wiki owner');
      if (!roles.escalationOwner) missingRoles.push('Escalation owner');

      const users = await getChecklistUsers(context.redis, subredditName);
      const stalled: string[] = [];
      const now = Date.now();
      for (const u of users) {
        const state = await getChecklist(context.redis, subredditName, u);
        if (!state || state.completedAt) continue;
        const total = Object.keys(state.items).length;
        const done = Object.values(state.items).filter(Boolean).length;
        if (done >= total) continue;
        if (now - state.updatedAt > 48 * 60 * 60 * 1000) stalled.push(`u/${state.username} (${done}/${total})`);
      }

      if (!notifyUser) return;
      if (missingRoles.length === 0 && stalled.length === 0) return;

      const lines = [
        `ModHandoff Ops Assistant for r/${subredditName}`,
        '',
        ...(missingRoles.length ? ['Missing role owners:', ...missingRoles.map((r) => `- ${r}`), ''] : []),
        ...(stalled.length ? ['Stalled onboarding (no updates >48h):', ...stalled.map((s) => `- ${s}`)] : []),
        '',
        'Fix: open the subreddit menu → ModHandoff: Assign Role Owners / Start New Mod Onboarding.',
      ];

      await context.reddit.sendPrivateMessage({
        to: notifyUser,
        subject: `ModHandoff Ops Assistant: r/${subredditName}`,
        text: lines.join('\n'),
      });

      await context.redis.set(keys.lastReminderAt(subredditName), String(Date.now()));
    },
  });
}

