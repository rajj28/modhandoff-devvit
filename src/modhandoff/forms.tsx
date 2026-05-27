/** @jsx Devvit.createElement */
/** @jsxFrag Devvit.Fragment */
import { Devvit } from '@devvit/public-api';
import { CHECKLIST_ITEMS, type ChecklistState } from './types.js';
import { keys } from './keys.js';
import { appendReplay, getReplay, getRoles, setChecklist, setRoles } from './store.js';
import { syncRolesWiki, syncReplayWiki } from './wiki.js';

export const roleForm = Devvit.createForm(
  {
    title: 'ModHandoff: Assign Role Ownership',
    fields: [
      { type: 'string', name: 'queueOwner', label: 'Queue Owner (username without u/)' },
      { type: 'string', name: 'modmailOwner', label: 'Modmail Owner' },
      { type: 'string', name: 'automodOwner', label: 'Automod Owner' },
      { type: 'string', name: 'wikiOwner', label: 'Wiki Owner' },
      { type: 'string', name: 'escalationOwner', label: 'Escalation Owner' },
    ],
  },
  async (event, context) => {
    const values = event.values;
    const subredditName = context.subredditName ?? (await context.reddit.getCurrentSubredditName());
    const current = await getRoles(context.redis, subredditName);
    const updated = {
      ...current,
      queueOwner: values.queueOwner || current.queueOwner,
      modmailOwner: values.modmailOwner || current.modmailOwner,
      automodOwner: values.automodOwner || current.automodOwner,
      wikiOwner: values.wikiOwner || current.wikiOwner,
      escalationOwner: values.escalationOwner || current.escalationOwner,
      updatedAt: Date.now(),
      updatedBy: (await context.reddit.getCurrentUsername()) ?? 'unknown',
    };
    await setRoles(context.redis, subredditName, updated);
    await syncRolesWiki(context.reddit, subredditName, updated);
    context.ui.showToast('Role ownership updated.');
  }
);

export const onboardingForm = Devvit.createForm(
  {
    title: 'ModHandoff: Start Onboarding',
    fields: [{ type: 'string', name: 'username', label: 'New moderator username (without u/)' }],
  },
  async (event, context) => {
    const values = event.values;
    const username = (values.username ?? '').trim().replace(/^u\//i, '');
    if (!username) {
      context.ui.showToast('Username is required.');
      return;
    }
    const subredditName = context.subredditName ?? (await context.reddit.getCurrentSubredditName());
    const items: Record<string, boolean> = {};
    for (const item of CHECKLIST_ITEMS) items[item] = false;
    const state: ChecklistState = {
      username,
      items,
      startedAt: Date.now(),
      updatedAt: Date.now(),
    };
    await setChecklist(context.redis, subredditName, username, state);

    await context.reddit.sendPrivateMessage({
      to: username,
      subject: `Welcome to the mod team at r/${subredditName}`,
      text:
        `You have been added to ModHandoff onboarding.\n\n` +
        `Checklist:\n- ${CHECKLIST_ITEMS.join('\n- ')}\n\n` +
        `Please coordinate with the team lead to complete onboarding steps.`,
    });
    context.ui.showToast(`Onboarding started for u/${username}`);
  }
);

export const replayAnnotationForm = Devvit.createForm(
  {
    title: 'ModHandoff: Annotate Decision',
    fields: [
      { type: 'string', name: 'rule', label: 'Rule (short name, e.g. Rule 2: No spam)' },
      {
        type: 'select',
        name: 'outcome',
        label: 'Outcome',
        options: [
          { label: 'Approve', value: 'approve' },
          { label: 'Remove', value: 'remove' },
          { label: 'Ban', value: 'ban' },
          { label: 'Warn', value: 'warn' },
          { label: 'Lock', value: 'lock' },
          { label: 'Other', value: 'other' },
        ],
      },
      { type: 'paragraph', name: 'annotation', label: 'Annotation (what happened, why, what to do next)' },
    ],
  },
  async (event, context) => {
    const raw = event.values as unknown as { rule?: string; outcome?: string[]; annotation?: string };
    const values = {
      rule: raw.rule,
      outcome: raw.outcome?.[0],
      annotation: raw.annotation,
    };
    const subredditName = context.subredditName ?? (await context.reddit.getCurrentSubredditName());
    const actor = (await context.reddit.getCurrentUsername()) ?? 'unknown';
    const pendingKey = keys.pendingAnnotation(subredditName, actor);
    const targetId = await context.redis.get(pendingKey);
    await context.redis.del(pendingKey);

    await appendReplay(context.redis, subredditName, {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: Date.now(),
      actor,
      action: 'annotate_decision',
      targetId,
      rule: values.rule?.trim() || undefined,
      outcome: (values.outcome as any) || undefined,
      annotation: values.annotation?.trim() || undefined,
    });

    const replay = await getReplay(context.redis, subredditName);
    await syncReplayWiki(context.reddit, subredditName, replay);
    context.ui.showToast('Replay annotation saved.');
  }
);

