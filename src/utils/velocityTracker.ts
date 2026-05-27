import { RedisClient } from '@devvit/public-api';

const VELOCITY_WINDOW_SECONDS = 600;
const BUCKET_SIZE_SECONDS = 60;

function currentBucket(): number {
  return Math.floor(Date.now() / 1000 / BUCKET_SIZE_SECONDS);
}

export async function recordComment(redis: RedisClient, postId: string): Promise<void> {
  const bucket = currentBucket();
  const key = `velocity:comments:${postId}:${bucket}`;
  await redis.incrBy(key, 1);
  await redis.expire(key, VELOCITY_WINDOW_SECONDS + BUCKET_SIZE_SECONDS);
}

export async function recordReport(redis: RedisClient, postId: string): Promise<void> {
  const bucket = currentBucket();
  const key = `velocity:reports:${postId}:${bucket}`;
  await redis.incrBy(key, 1);
  await redis.expire(key, VELOCITY_WINDOW_SECONDS + BUCKET_SIZE_SECONDS);
}

export async function getCommentVelocity(redis: RedisClient, postId: string): Promise<number> {
  const bucket = currentBucket();
  const bucketsInWindow = VELOCITY_WINDOW_SECONDS / BUCKET_SIZE_SECONDS;
  let total = 0;
  for (let i = 0; i < bucketsInWindow; i++) {
    const val = await redis.get(`velocity:comments:${postId}:${bucket - i}`);
    if (val) total += parseInt(val, 10);
  }
  return total;
}

export async function getReportVelocity(redis: RedisClient, postId: string): Promise<number> {
  const bucket = currentBucket();
  const bucketsInWindow = VELOCITY_WINDOW_SECONDS / BUCKET_SIZE_SECONDS;
  let total = 0;
  for (let i = 0; i < bucketsInWindow; i++) {
    const val = await redis.get(`velocity:reports:${postId}:${bucket - i}`);
    if (val) total += parseInt(val, 10);
  }
  return total;
}

export async function flagRaid(redis: RedisClient, postId: string): Promise<void> {
  await redis.set(`raid:${postId}`, '1');
  await redis.expire(`raid:${postId}`, 3600);
}

export async function clearRaidFlag(redis: RedisClient, postId: string): Promise<void> {
  await redis.del(`raid:${postId}`);
}

export async function isRaidFlagged(redis: RedisClient, postId: string): Promise<boolean> {
  return (await redis.get(`raid:${postId}`)) === '1';
}

export async function snoozePost(redis: RedisClient, postId: string, durationSeconds = 3600): Promise<void> {
  await redis.set(`snoozed:${postId}`, '1');
  await redis.expire(`snoozed:${postId}`, durationSeconds);
}

export async function isSnoozed(redis: RedisClient, postId: string): Promise<boolean> {
  return (await redis.get(`snoozed:${postId}`)) === '1';
}
