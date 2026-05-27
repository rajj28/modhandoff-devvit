import { Devvit, TriggerContext } from '@devvit/public-api';
import { CHECKLIST_ITEMS } from './types.js';
import { appendReplay, getChecklist, setChecklist } from './store.js';
import { ensureBootstrapWiki } from './wiki.js';

export function registerModHandoffTriggers(): void {
  Devvit.addTrigger({
    event: 'AppInstall',
    async onEvent(_event, context: TriggerContext) {
      const subredditName = context.subredditName ?? (await context.reddit.getCurrentSubredditName());
      await ensureBootstrapWiki(context.reddit, subredditName);
    },
  });

  Devvit.addTrigger({
    event: 'ModAction',
    async onEvent(event, context: TriggerContext) {
      const modEvent = event as unknown as {
        action?: string;
        moderator?: { name?: string };
        targetUser?: { name?: string };
        targetThingId?: string;
        description?: string;
        details?: string;
        subreddit?: { name?: string };
      };
      const subredditName = modEvent.subreddit?.name ?? context.subredditName;
      if (!subredditName) return;

      await appendReplay(context.redis, subredditName, {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: Date.now(),
        actor: modEvent.moderator?.name ?? 'unknown',
        action: modEvent.action ?? 'unknown',
        targetUser: modEvent.targetUser?.name,
        targetId: modEvent.targetThingId ?? undefined,
        reason: modEvent.description ?? modEvent.details ?? undefined,
      });

      // "onModeratorAdded" equivalent through ModAction signal
      if (modEvent.action === 'addmoderator' && modEvent.targetUser?.name) {
        const username = modEvent.targetUser.name;
        const existing = await getChecklist(context.redis, subredditName, username);
        if (!existing) {
          const items: Record<string, boolean> = {};
          for (const item of CHECKLIST_ITEMS) items[item] = false;
          await setChecklist(context.redis, subredditName, username, {
            username,
            items,
            startedAt: Date.now(),
            updatedAt: Date.now(),
          });
        }
        await context.reddit.sendPrivateMessage({
          to: username,
          subject: `You were added as a moderator in r/${subredditName}`,
          text:
            `Welcome! ModHandoff has created your onboarding checklist.\n` +
            `Please connect with your team lead and review the runbook wiki.`,
        });
      }
    },
  });
}

