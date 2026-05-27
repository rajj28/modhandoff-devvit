import { Devvit, TriggerContext } from '@devvit/public-api';
import { incrementUserRemovalCount, incrementUserBanCount } from '../utils/riskScorer.js';

export function registerModActionTrigger(): void {
  Devvit.addTrigger({
    event: 'ModAction',
    async onEvent(event, context: TriggerContext) {
      const subredditName = event.subreddit?.name;
      if (!subredditName) return;

      const targetUser = event.targetUser?.name;
      if (!targetUser) return;

      try {
        if (
          event.action === 'removecomment' ||
          event.action === 'removelink' ||
          event.action === 'spamcomment' ||
          event.action === 'spamlink'
        ) {
          await incrementUserRemovalCount(context.redis, targetUser, subredditName);
        }

        if (event.action === 'banuser') {
          await incrementUserBanCount(context.redis, targetUser, subredditName);
        }
      } catch (err) {
        console.error('[ModGuard ModAction]', err);
      }
    },
  });
}
