# Bots

![Bots](docs/chat.png)

*Chats, delegated tasks and the roster — every bot wears one of the animal portraits.*

A bot-team workbench for the DSH Worktable frame, modelled on
[dsh-bots](https://github.com/kadaliao/dsh-bots). Every bot is a real DeepSeek
Harness session wearing a persona: it can read files, run commands, search the
web and hand back artifacts, while the panel layers the team's business on top —
a roster, chats with threads, delegated tasks, a board filed under projects,
memory, token usage and schedules.

## What it does

- **Bots** — name, handle, role, avatar, persona, model, skills, abilities and a
  working folder. A bot's persona is a system-prompt section applied to its own
  Agent; its abilities become tool restrictions; its model is selected on that
  session only.
- **Animal portraits** — sixteen hand-drawn SVG animals (octopus, cat, fox,
  panda, bunny, bear, frog, owl, penguin, koala, dog, hamster, chick, pig, deer,
  raccoon) against a pastel tile. Pick one on a bot's Profile; the tile colour can
  be tinted. They are drawn, not uploaded, so they stay crisp at any size and
  need no image assets.

  ![Animal portraits](docs/avatars.png)
- **Teams** — four templates (one-person company, software squad, content
  studio, research desk), hired in one click with bilingual personas and
  role-appropriate abilities. A team has a **lead**; the dispatcher hands work
  to the lead, never past it.
- **A dispatcher** — the front desk. It does not do most work itself: it reads a
  request, picks the teammate who owns it (a named bot, a team by name, or the
  closest lead), opens a task and brings the report back into the chat.
- **Chats with threads** — the bot on the left, you on the right. Reply to any
  message to start a thread; replies are quoted, grouped under their root, and
  the bot answers in the thread's context.
- **Tasks** — a hand-off becomes a task worked in a session of its own, so one
  bot can work on several things at once. Four run at a time by default; the
  rest queue. Each task keeps its reports and can be opened in Harness, stopped,
  retried or messaged.
- **Board** — cards filed under projects, in To do / In progress / Done, with
  drag and drop. Starting a card opens a task for its assignee and moves the
  card when the report arrives.
- **Memory** — shared notes, per-bot notes, per-team notes and per-project
  notes. They are read on every turn, so an edit reaches the bot's next reply,
  and the shared and matching notes are already there when a new session starts.
- **Usage** — tokens by bot and by day; calls that report no usage are counted
  from text length and marked estimated.
- **Schedules** — daily, weekly, interval or one-off routines, run by the
  Host's timer. A schedule wakes a bot or opens a task for it.
- **Settings** — the shared working folder, how many tasks run at once, the
  prompt language and how bot-to-bot messages are shown.

## How it works

| Layer | What it owns |
| --- | --- |
| `index.js` | Cordis row, HTTP routes (`/api/dsh-nx-bot`), action table |
| `lib/engine.js` | sessions, persona decoration, message capture, routing, tasks, schedules, live state |
| `lib/store.js` | one JSON document with every entity, normalised and written atomically |
| `lib/teams.js` | the templates and the persona prompt |
| `lib/abilities.js` | ability groups and their tool names |
| `client.js` | the workbench UI (built from `src/part*.js`) |

A bot's home session is created through `sessionController.create()` on first
use. When its Agent comes up, the engine registers a `systemPrompt` section, a
tool deny list for the abilities switched off, and the bot's model. The panel
never renders Harness's conversation node: **Open in Harness** hands the
session id to the frame.

Work handed out gets `session-<uuid>` of its own, decorated as the same bot
with the task's brief in its prompt. The last assistant text of a turn is the
task's report, and it is posted back into the chat the request came from.

The store lives at `~/.dsh/data/dsh-nx-bot/state.json` (honours `DSH_HOME`).

## Install

```sh
dsh plugin --profile web add "link:<this directory>"
```

Then open the Worktable drawer and choose **Bots**. Hire a team, or create one
bot: the first bot becomes the dispatcher. Set a working folder in Settings (or
on the bot's Profile) before handing out work that touches files.

```yaml
# cordis.patch.yml
- insert:
    - id: dsh-nx-bot
      name: dsh-nx-bot
      config:
        workdir: ''      # shared workspace for bots without a folder
        maxTasks: 4      # tasks worked on at the same time
```

## Development

The browser half is assembled from fragments, because the frame loads one file
per bundle:

```sh
node scripts/build-client.js   # src/part*.js → client.js
npm test                        # store, engine, routes, browser render
```

Edit `src/part*.js`, run the build, then use the workbench's **Reload** control.
Host changes in `index.js` / `lib/` are picked up by the same reload.

## Known limits

- The panel does not render images or attachments yet; the conversation in
  Harness does. Task assignment is text-only.
- Routing is deterministic (a named bot, then a team by name, then the lead).
  There is no second model call deciding the owner.
- A task's report is its final assistant text; bots do not yet call a tool to
  report progress or ask a structured question.
- Schedules run while the Host runs; a missed occurrence is not replayed.
- Chat-app connectors (Telegram, Slack, Discord, Feishu) are not included.

## Licence

MIT.
