# ModHandoff (a.k.a. Modhandshake)

**A mod team onboarding + knowledge-transfer tool for every subreddit.**

ModHandoff solves the universal moderation pain point: **institutional knowledge loss** when moderators join/leave. It turns your mod team’s process into a **living runbook**, a **role ownership board**, an **onboarding checklist**, and a **replay feed of annotated past decisions**.

---

## What It Does

### 1) Living runbook (Wiki-backed)
- Initializes wiki pages:
  - `wiki/modhandoff/runbook`
  - `wiki/modhandoff/roles`
  - `wiki/modhandoff/onboarding`
  - `wiki/modhandoff/replay`
  - `wiki/modhandoff/handoff-packet`

### 2) Role ownership board
- Assign owners for queue / modmail / automod / wiki / escalations.
- Syncs into `wiki/modhandoff/roles` so ownership survives mod turnover.

### 3) New mod onboarding checklist
- Start onboarding for a username.
- Sends a welcome PM with the checklist.
- Progress can be marked step-by-step.
- Syncs into `wiki/modhandoff/onboarding`.

### 4) Mod action replay + training annotations
- Captures modlog actions into a replay feed (Redis-backed).
- “Annotate Decision” form records:
  - rule
  - outcome
  - moderator annotation
- Syncs into `wiki/modhandoff/replay`.

### 5) One-click handoff packet
- Generates `wiki/modhandoff/handoff-packet` **and** posts a “handoff packet” snapshot with:
  - owners
  - onboarding status
  - recent replay entries
  - canonical wiki links

### 6) Ops assistant automation
- Scheduled job pings a lead when:
  - key owners are missing, or
  - onboarding is stalled (>48h without progress)

---

## Architecture

```
AppInstall ──► Bootstrap wiki pages
ModAction  ──► Append replay entry ──► (optional) sync replay wiki
Menu forms ──► Update roles/checklists ──► Sync wiki
Scheduler  ──► Reminders + Ops assistant PMs
Handoff packet ──► Generate wiki + post snapshot
```

---

## System Architecture (data + flows)

**Storage**
- **Redis/KV (Devvit `context.redis`)**: canonical state for roles, onboarding checklists, replay entries, and pending form context.
- **Subreddit Wiki**: human-readable, durable outputs:
  - `wiki/modhandoff/runbook` (team SOP)
  - `wiki/modhandoff/roles` (ownership)
  - `wiki/modhandoff/onboarding` (progress)
  - `wiki/modhandoff/replay` (training trail)
  - `wiki/modhandoff/handoff-packet` (single “everything you need” page)

**Event pipeline**
- **`AppInstall` trigger**: creates the wiki page scaffold.
- **`ModAction` trigger**: appends entries to the replay feed, and can auto-start onboarding when a new moderator is added.

**Mod workflows**
- **Menu items + forms** update Redis state and sync wiki.
- **Handoff packet generator** compiles owners + onboarding + replay into a single wiki page and a shareable snapshot post.

**Automation**
- **Reminder scheduler** nudges onboarding users.
- **Ops assistant scheduler** pings a lead when owners are missing or onboarding stalls.

---

## Installation

```bash
npm install
npx devvit upload
```

Then on your subreddit menu run:
- **ModHandoff: Sync Wiki + Schedule Reminders**

---

## Judging Criteria Alignment

| Criterion | How ModHandoff Delivers |
|-----------|----------------------|
| **Community Impact** | Prevents onboarding failures, dropped responsibilities, and inconsistent enforcement — saves hours per week for every mod team. |
| **Polish** | One-click setup, forms-based workflows, wiki-backed persistence, PM notifications. |
| **Reliable UX** | Works fully inside Devvit + wiki. Data persists across time and mod turnover. |
| **Ecosystem Impact** | Introduces a new category: **moderation continuity tooling** (handoff packets + replay training) that Reddit doesn’t provide natively. |

---

## Target Communities (i.e., everyone)

1. **Any subreddit with mod turnover** — handoff packets + runbooks reduce “bus factor”
2. **Multi-mod teams** — role ownership prevents dropped modmail/queue coverage
3. **High-volume subs** — replay annotations improve consistency and training at scale

---

## Developer Platform Feedback

Wiki + KV storage are excellent for durable community knowledge. A first-class “dashboard post / block UI” primitive for moderator-only admin panels (with built-in data fetching and pagination patterns) would make continuity tools like ModHandoff even more powerful and easier to maintain.

---

## Future Plans

- **True mod-only dashboard (Blocks UI)**: a single “Control Center” post with tabs for Roles, Onboarding, Replay, and Handoff Packet.
- **Replay as training library**:
  - tag decisions with **rule**, **severity**, and **recommended action**
  - searchable “show me all examples of Rule X”
- **Mentor workflows**: assign a mentor to each new mod; DM both parties with progress summaries.
- **Coverage scheduling**: simple “who is on-duty” rota and automatic handoff to the next owner when someone goes inactive.
- **Safer escalation packets**: generate admin-ready incident summaries with links, timestamps, and prior similar cases from replay.
