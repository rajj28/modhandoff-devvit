import { RedisClient } from '@devvit/public-api';

export const RISK_LEVELS = {
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  CRITICAL: 'critical',
} as const;
export type RiskLevel = (typeof RISK_LEVELS)[keyof typeof RISK_LEVELS];

export interface UserRiskProfile {
  riskLevel: RiskLevel;
  riskScore: number;
  flags: string[];
  accountAgeDays: number;
  localKarma: number;
  removalCount: number;
  banCount: number;
}

export interface ThreadRiskProfile {
  riskLevel: RiskLevel;
  commentVelocity: number;
  reportVelocity: number;
  isUnderRaid: boolean;
  velocityDelta: number;
}

export function computeUserRiskScore(
  accountAgeDays: number,
  localKarma: number,
  removalCount: number,
  banCount: number
): UserRiskProfile {
  const flags: string[] = [];
  let score = 0;

  if (accountAgeDays < 7) {
    score += 40;
    flags.push('Account under 7 days old');
  } else if (accountAgeDays < 30) {
    score += 15;
    flags.push('Account under 30 days old');
  }

  if (localKarma < 0) {
    score += 25;
    flags.push('Negative local karma');
  } else if (localKarma < 10) {
    score += 10;
    flags.push('Very low local karma');
  } else if (localKarma > 100) {
    score = Math.max(0, score - 10);
  }

  if (removalCount >= 3) {
    score += 30;
    flags.push(`${removalCount} prior removals in this subreddit`);
  } else if (removalCount >= 1) {
    score += 15;
    flags.push(`${removalCount} prior removal(s) in this subreddit`);
  }

  if (banCount > 0) {
    score += 20;
    flags.push(`Banned ${banCount} time(s) previously`);
  }

  score = Math.min(100, score);

  let riskLevel: RiskLevel;
  if (score >= 70) riskLevel = 'critical';
  else if (score >= 45) riskLevel = 'high';
  else if (score >= 20) riskLevel = 'medium';
  else riskLevel = 'low';

  return { riskLevel, riskScore: score, flags, accountAgeDays, localKarma, removalCount, banCount };
}

export function computeThreadRisk(
  commentVelocity: number,
  baselineVelocity: number,
  reportVelocity: number
): ThreadRiskProfile {
  const velocityDelta =
    baselineVelocity > 0
      ? ((commentVelocity - baselineVelocity) / baselineVelocity) * 100
      : commentVelocity > 0 ? 400 : 0;

  const isUnderRaid = velocityDelta > 400 || reportVelocity > 5;

  let riskLevel: RiskLevel;
  if (velocityDelta > 500 || reportVelocity > 10) riskLevel = 'critical';
  else if (velocityDelta > 300 || reportVelocity > 5) riskLevel = 'high';
  else if (velocityDelta > 150 || reportVelocity > 2) riskLevel = 'medium';
  else riskLevel = 'low';

  return { riskLevel, commentVelocity, reportVelocity, isUnderRaid, velocityDelta };
}

export async function getUserRemovalCount(
  redis: RedisClient,
  username: string,
  subredditName: string
): Promise<number> {
  const val = await redis.get(`removals:${subredditName}:${username}`);
  return val ? parseInt(val, 10) : 0;
}

export async function incrementUserRemovalCount(
  redis: RedisClient,
  username: string,
  subredditName: string
): Promise<void> {
  const key = `removals:${subredditName}:${username}`;
  await redis.incrBy(key, 1);
  await redis.expire(key, 60 * 60 * 24 * 90);
}

export async function getUserBanCount(
  redis: RedisClient,
  username: string,
  subredditName: string
): Promise<number> {
  const val = await redis.get(`bans:${subredditName}:${username}`);
  return val ? parseInt(val, 10) : 0;
}

export async function incrementUserBanCount(
  redis: RedisClient,
  username: string,
  subredditName: string
): Promise<void> {
  const key = `bans:${subredditName}:${username}`;
  await redis.incrBy(key, 1);
  await redis.expire(key, 60 * 60 * 24 * 365);
}

export async function getBaseline(redis: RedisClient, subredditName: string): Promise<number> {
  const val = await redis.get(`baseline:${subredditName}`);
  return val ? parseFloat(val) : 5;
}

export async function updateBaseline(
  redis: RedisClient,
  subredditName: string,
  currentVelocity: number
): Promise<void> {
  const key = `baseline:${subredditName}`;
  const stored = await redis.get(key);
  const prev = stored ? parseFloat(stored) : currentVelocity;
  const alpha = 0.1;
  const next = alpha * currentVelocity + (1 - alpha) * prev;
  await redis.set(key, next.toFixed(2));
}
