import type { RedisClient } from '@devvit/public-api';
import { keys } from './keys.js';
import type { ChecklistState, ReplayEntry, RoleOwnership } from './types.js';

function safeParse<T>(value: string | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export async function getRoles(redis: RedisClient, subredditName: string): Promise<RoleOwnership> {
  return safeParse<RoleOwnership>(await redis.get(keys.roles(subredditName)), {
    updatedAt: Date.now(),
  });
}

export async function setRoles(
  redis: RedisClient,
  subredditName: string,
  roles: RoleOwnership
): Promise<void> {
  await redis.set(keys.roles(subredditName), JSON.stringify(roles));
}

export async function getChecklist(
  redis: RedisClient,
  subredditName: string,
  username: string
): Promise<ChecklistState | undefined> {
  return safeParse<ChecklistState | undefined>(
    await redis.get(keys.checklist(subredditName, username)),
    undefined
  );
}

export async function setChecklist(
  redis: RedisClient,
  subredditName: string,
  username: string,
  state: ChecklistState
): Promise<void> {
  const userKey = keys.checklistUsers(subredditName);
  const existingUsers = safeParse<string[]>(await redis.get(userKey), []);
  if (!existingUsers.includes(username.toLowerCase())) {
    existingUsers.push(username.toLowerCase());
    await redis.set(userKey, JSON.stringify(existingUsers));
  }
  await redis.set(keys.checklist(subredditName, username), JSON.stringify(state));
}

export async function getChecklistUsers(redis: RedisClient, subredditName: string): Promise<string[]> {
  return safeParse<string[]>(await redis.get(keys.checklistUsers(subredditName)), []);
}

export async function appendReplay(
  redis: RedisClient,
  subredditName: string,
  entry: ReplayEntry,
  maxEntries = 100
): Promise<void> {
  const current = safeParse<ReplayEntry[]>(await redis.get(keys.replay(subredditName)), []);
  current.unshift(entry);
  if (current.length > maxEntries) current.length = maxEntries;
  await redis.set(keys.replay(subredditName), JSON.stringify(current));
}

export async function getReplay(redis: RedisClient, subredditName: string): Promise<ReplayEntry[]> {
  return safeParse<ReplayEntry[]>(await redis.get(keys.replay(subredditName)), []);
}

export async function getAllChecklists(
  redis: RedisClient,
  subredditName: string
): Promise<ChecklistState[]> {
  const users = await getChecklistUsers(redis, subredditName);
  const states: ChecklistState[] = [];
  for (const u of users) {
    const s = await getChecklist(redis, subredditName, u);
    if (s) states.push(s);
  }
  return states.sort((a, b) => b.updatedAt - a.updatedAt);
}

