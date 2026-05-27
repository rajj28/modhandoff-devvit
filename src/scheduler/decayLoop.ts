import { Devvit, JobContext } from '@devvit/public-api';
import { updateBaseline, getBaseline } from '../utils/riskScorer.js';
import { getCommentVelocity } from '../utils/velocityTracker.js';

export const DECAY_JOB = 'modguard_decay_loop';

export function registerDecayScheduler(): void {
  Devvit.addSchedulerJob({
    name: DECAY_JOB,
    onRun: async (_event, context: JobContext) => {
      try {
        const subredditName = context.subredditName;
        if (!subredditName) return;

        const posts = await context.reddit.getHotPosts({
          subredditName,
          limit: 5,
        });

        let totalVelocity = 0;
        let count = 0;
        for await (const post of posts) {
          const v = await getCommentVelocity(context.redis, post.id);
          totalVelocity += v;
          count++;
        }

        if (count > 0) {
          const avgVelocity = totalVelocity / count;
          await updateBaseline(context.redis, subredditName, avgVelocity);
        }
      } catch (err) {
        console.error('[ModGuard DecayLoop]', err);
      }
    },
  });
}
