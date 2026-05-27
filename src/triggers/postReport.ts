import { Devvit, TriggerContext } from '@devvit/public-api';
import { computeThreadRisk, getBaseline } from '../utils/riskScorer.js';
import { recordReport, getReportVelocity, flagRaid, isRaidFlagged, isSnoozed } from '../utils/velocityTracker.js';

export function registerPostReportTrigger(): void {
  Devvit.addTrigger({
    event: 'PostReport',
    async onEvent(event, context: TriggerContext) {
      if (!event.post?.id) return;
      const subredditName = event.subreddit?.name;
      if (!subredditName) return;

      const postId = event.post.id;

      try {
        await recordReport(context.redis, postId);

        if (await isSnoozed(context.redis, postId)) return;
        if (await isRaidFlagged(context.redis, postId)) return;

        const [reportVelocity, baseline] = await Promise.all([
          getReportVelocity(context.redis, postId),
          getBaseline(context.redis, subredditName),
        ]);

        const threadRisk = computeThreadRisk(0, baseline, reportVelocity);

        if (threadRisk.riskLevel === 'critical' || threadRisk.riskLevel === 'high') {
          await flagRaid(context.redis, postId);
          // Add a mod note on the post to alert team
          await context.reddit.addModNote({
            subreddit: subredditName,
            user: 'unknown',
            note: `ModGuard: Report flood detected — ${reportVelocity} reports in 10min. Possible coordinated abuse.`,
            label: 'SPAM_WARNING',
            redditId: `t3_${postId}`,
          });
        }
      } catch (err) {
        console.error('[ModGuard PostReport]', err);
      }
    },
  });
}
