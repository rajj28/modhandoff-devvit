export const keys = {
  roles: (subredditName: string) => `modhandoff:roles:${subredditName}`,
  checklist: (subredditName: string, username: string) =>
    `modhandoff:checklist:${subredditName}:${username.toLowerCase()}`,
  checklistUsers: (subredditName: string) => `modhandoff:checklistUsers:${subredditName}`,
  replay: (subredditName: string) => `modhandoff:replay:${subredditName}`,
  pendingAnnotation: (subredditName: string, actor: string) =>
    `modhandoff:pendingAnnotation:${subredditName}:${actor.toLowerCase()}`,
  lastReminderAt: (subredditName: string) => `modhandoff:lastReminderAt:${subredditName}`,
  dashboardPostId: (subredditName: string) => `modhandoff:dashboardPostId:${subredditName}`,
};

export const wikiPages = {
  runbook: 'modhandoff/runbook',
  roles: 'modhandoff/roles',
  onboarding: 'modhandoff/onboarding',
  replay: 'modhandoff/replay',
  handoffPacket: 'modhandoff/handoff-packet',
};

