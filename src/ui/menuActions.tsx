/** @jsx Devvit.createElement */
/** @jsxFrag Devvit.Fragment */
import { Devvit, Context } from '@devvit/public-api';
import {
  computeUserRiskScore,
  computeThreadRisk,
  getUserRemovalCount,
  getUserBanCount,
  getBaseline,
} from '../utils/riskScorer.js';
import {
  getCommentVelocity,
  getReportVelocity,
  snoozePost,
  clearRaidFlag,
} from '../utils/velocityTracker.js';
import { DECAY_JOB } from '../scheduler/decayLoop.js';

export function registerMenuActions(): void {
  const toRawId = (id: string): string => id.includes('_') ? id.split('_')[1] : id;
  const toFullname = (kind: 't1' | 't3', id: string): `t1_${string}` | `t3_${string}` =>
    (id.startsWith(`${kind}_`) ? id : `${kind}_${id}`) as `t1_${string}` | `t3_${string}`;

  // Post menu: inspect
  Devvit.addMenuItem({
    label: '🛡️ ModGuard: Inspect Post',
    location: 'post',
    forUserType: 'moderator',
    async onPress(event, context: Context) {
      const postId = toRawId(event.targetId);
      const subredditName = context.subredditName ?? '';
      try {
        const post = await context.reddit.getPostById(postId);
        const authorName = post.authorName ?? 'unknown';

        let accountAgeDays = 0;
        let localKarma = 0;
        try {
          const author = await context.reddit.getUserByUsername(authorName);
          if (author) {
            accountAgeDays = Math.floor(
              (Date.now() - (author.createdAt?.getTime() ?? Date.now())) / 86400000
            );
            localKarma = author.commentKarma ?? 0;
          }
        } catch { /* deleted */ }

        const [removalCount, banCount, commentVelocity, reportVelocity, baseline] =
          await Promise.all([
            getUserRemovalCount(context.redis, authorName, subredditName),
            getUserBanCount(context.redis, authorName, subredditName),
            getCommentVelocity(context.redis, postId),
            getReportVelocity(context.redis, postId),
            getBaseline(context.redis, subredditName),
          ]);

        const userRisk = computeUserRiskScore(accountAgeDays, localKarma, removalCount, banCount);
        const threadRisk = computeThreadRisk(commentVelocity, baseline, reportVelocity);

        context.ui.showToast(
          `🛡️ u/${authorName}: ${userRisk.riskLevel.toUpperCase()} (${userRisk.riskScore}/100)\n` +
          (userRisk.flags.length ? userRisk.flags.join(', ') + '\n' : '') +
          `Thread: ${threadRisk.riskLevel.toUpperCase()} | Spike: ${Math.round(threadRisk.velocityDelta)}%` +
          (threadRisk.isUnderRaid ? ' ⚠️ RAID' : '')
        );
      } catch {
        context.ui.showToast('ModGuard: Inspection failed.');
      }
    },
  });

  // Post menu: snooze
  Devvit.addMenuItem({
    label: '🛡️ ModGuard: Snooze (Organic Spike)',
    location: 'post',
    forUserType: 'moderator',
    async onPress(event, context: Context) {
      try {
        const postId = toRawId(event.targetId);
        await snoozePost(context.redis, postId, 3600);
        await clearRaidFlag(context.redis, postId);
        context.ui.showToast('💤 ModGuard: Thread snoozed for 60 min.');
      } catch {
        context.ui.showToast('❌ Snooze failed.');
      }
    },
  });

  // Comment menu: nuke + log
  Devvit.addMenuItem({
    label: '🛡️ ModGuard: Nuke Comment + Log',
    location: 'comment',
    forUserType: 'moderator',
    async onPress(event, context: Context) {
      const rawTarget = event.targetId;
      const commentId = toRawId(rawTarget);
      const subredditName = context.subredditName ?? '';
      try {
        let comment = null;
        const candidates = [rawTarget, commentId, toFullname('t1', commentId)];
        for (const id of candidates) {
          try {
            comment = await context.reddit.getCommentById(id);
            if (comment) break;
          } catch {
            // try next candidate format
          }
        }
        if (!comment) {
          throw new Error(`Unable to load comment by id (${rawTarget})`);
        }

        const authorName = comment.authorName ?? 'unknown';
        await comment.remove(false);
        try {
          await context.reddit.addModNote({
            subreddit: subredditName,
            user: authorName,
            note: 'ModGuard: Comment nuked via context menu.',
            label: 'SPAM_WARNING',
            redditId: toFullname('t1', commentId),
          });
          context.ui.showToast(`✅ Comment removed + note logged for u/${authorName}`);
        } catch {
          context.ui.showToast(`✅ Comment removed (note failed) for u/${authorName}`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'unknown error';
        context.ui.showToast(`❌ Nuke failed: ${msg.slice(0, 80)}`);
      }
    },
  });

  // Subreddit menu: setup
  Devvit.addMenuItem({
    label: '🛡️ ModGuard: Setup & Status',
    location: 'subreddit',
    forUserType: 'moderator',
    async onPress(_event, context: Context) {
      const subredditName = context.subredditName ?? '';
      try {
        const baseline = await getBaseline(context.redis, subredditName);
        await context.scheduler.runJob({
          name: DECAY_JOB,
          cron: '*/5 * * * *',
        });
        context.ui.showToast(
          `✅ ModGuard active on r/${subredditName}\n` +
          `Baseline: ${baseline.toFixed(1)} cmt/10min | Decay: every 5 min`
        );
      } catch {
        context.ui.showToast('✅ ModGuard ready (scheduler may already be running).');
      }
    },
  });
}
