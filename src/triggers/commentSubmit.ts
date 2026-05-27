import { Devvit, TriggerContext } from '@devvit/public-api';
import { computeUserRiskScore, computeThreadRisk, getUserRemovalCount, getUserBanCount, getBaseline } from '../utils/riskScorer.js';
import {
  recordComment,
  getCommentVelocity,
  flagRaid,
  isRaidFlagged,
  isSnoozed,
} from '../utils/velocityTracker.js';

export function registerCommentSubmitTrigger(): void {
  Devvit.addTrigger({
    event: 'CommentSubmit',
    async onEvent(event, context: TriggerContext) {
      if (!event.comment?.id || !event.author?.name || !event.post?.id) return;
      const subredditName = event.subreddit?.name;
      if (!subredditName) return;

      const authorName = event.author.name;
      const postId = event.post.id;

      try {
        await recordComment(context.redis, postId);

        if (await isSnoozed(context.redis, postId)) return;

        const [commentVelocity, baseline] = await Promise.all([
          getCommentVelocity(context.redis, postId),
          getBaseline(context.redis, subredditName),
        ]);

        const threadRisk = computeThreadRisk(commentVelocity, baseline, 0);

        if (threadRisk.isUnderRaid && !(await isRaidFlagged(context.redis, postId))) {
          await flagRaid(context.redis, postId);
          const post = await context.reddit.getPostById(postId);
          await post.lock();
          // Post a sticky mod comment warning
          await context.reddit.submitComment({
            id: `t3_${postId}`,
            text: `⚠️ **ModGuard**: Unusual activity detected (+${Math.round(threadRisk.velocityDelta)}% above baseline). Thread locked for review.`,
          });
          return;
        }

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

        if (risk.riskLevel === 'critical') {
          const comment = await context.reddit.getCommentById(event.comment.id);
          await comment.remove(false);
          await context.reddit.addModNote({
            subreddit: subredditName,
            user: authorName,
            note: `ModGuard: Auto-removed CRITICAL comment. Score ${risk.riskScore}/100. ${risk.flags.join('; ')}`,
            label: 'SPAM_WARNING',
            redditId: `t1_${event.comment.id}`,
          });
        }
      } catch (err) {
        console.error('[ModGuard CommentSubmit]', err);
      }
    },
  });
}
