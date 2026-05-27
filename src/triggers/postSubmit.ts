import { Devvit, TriggerContext } from '@devvit/public-api';
import { computeUserRiskScore, getUserRemovalCount, getUserBanCount, updateBaseline } from '../utils/riskScorer.js';

export function registerPostSubmitTrigger(): void {
  Devvit.addTrigger({
    event: 'PostSubmit',
    async onEvent(event, context: TriggerContext) {
      if (!event.post?.id || !event.author?.name) return;
      const subredditName = event.subreddit?.name;
      if (!subredditName) return;

      const authorName = event.author.name;
      const postId = event.post.id;

      try {
        const author = await context.reddit.getUserByUsername(authorName);
        if (!author) return;

        const accountAgeDays = Math.floor(
          (Date.now() - (author.createdAt?.getTime() ?? Date.now())) / 86400000
        );

        const [removalCount, banCount] = await Promise.all([
          getUserRemovalCount(context.redis, authorName, subredditName),
          getUserBanCount(context.redis, authorName, subredditName),
        ]);

        const localKarma = author.commentKarma ?? 0;
        const risk = computeUserRiskScore(accountAgeDays, localKarma, removalCount, banCount);

        if (risk.riskLevel === 'critical' || risk.riskLevel === 'high') {
          await context.reddit.addModNote({
            subreddit: subredditName,
            user: authorName,
            note: `ModGuard: ${risk.riskLevel.toUpperCase()} risk. Score ${risk.riskScore}/100. ${risk.flags.join('; ')}`,
            label: 'SPAM_WARNING',
            redditId: `t3_${postId}`,
          });
        }

        await updateBaseline(context.redis, subredditName, 1);
      } catch (err) {
        console.error('[ModGuard PostSubmit]', err);
      }
    },
  });
}
