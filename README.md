# Kanban

A personal project board that lives in your browser. Plan the day across projects, move work between columns and review progress without an account.

![An Alpine board with a hiking project and seven tasks](docs/images/board.png)

## Start locally

Use Node.js 24 and pnpm 12.4.1. The repository tracks `pnpm-lock.yaml`.

```sh
npm install --global pnpm@12.4.1
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000) and choose **Open my boards**. Start with a blank board, guide cards or a personal, software or content template. Your data belongs to the current origin and browser profile. Changing the hostname or port opens a different workspace.

**Before upgrading from 0.2**, download a JSON backup in Settings and close older tabs. The first workspace visit migrates IndexedDB to version 3. A previous app build cannot read the new schema. To downgrade, import a compatible backup into a separate profile using the previous build. Keep the upgraded profile intact.

## Daily workflow

![The Today view groups cards by deadline across projects](docs/images/today.png)

- **Today** gathers overdue, due today, upcoming and other high-priority open cards. **Calendar** lets you inspect a date.
- **Boards** support quick add, inline rename, custom icons, accent colors, duplication, column limits and saved filters. Open cards untouched for a week show an idle badge. Clear filters before dragging. On long boards choose **Show more** or search the full list.
- **Card details** include Markdown preview, subtasks, deadlines, recurrence, archive and a 25-minute focus timer. Leaving focus stops the timer. Finish a recurring card to create its successor in the first open column.
- **Stats** tracks recent completions and average recorded time in each column. **History** can restore up to 30 snapshots per board from this tab. Reloading or receiving another tab's changes clears these snapshots.

| Shortcut | Action |
| --- | --- |
| Ctrl / Cmd + K | Search cards, switch boards and run actions |
| ? | View keyboard shortcuts |
| / | Search the current board |
| N / E | Create a card / edit the focused card |
| Ctrl / Cmd + Z | Undo a board edit |
| Ctrl / Cmd + Shift + Z | Redo |

## Keeping your data safe

**Settings → Export backup** downloads a JSON file. Keep a copy outside your browser. JSON restore replaces all boards after confirmation. It includes archived cards, checklists and recorded transitions. Saved filters, local preferences and session undo history stay in the browser.

CSV and Markdown imports **add** boards. CSV accepts a header row with `title` and optional `board,column,description,priority,due,labels,done,archived`. Use YYYY-MM-DD dates, comma-separated labels and true/false flags. Markdown accepts `# Board`, `## Column` and `- [ ] Task` or `- [x] Task`. These formats group rows by name and omit advanced fields. Use JSON for a complete board backup.

Optional recovery snapshots retain seven days of local copies while the workspace is open. They share the browser's storage lifetime. Reset removes them. A separate reminder can prompt a JSON download after a week.

**Sync through a file** is available when the browser supports file pickers with write access. Create a new JSON file in a private shared folder. On another device, wait for the folder to finish syncing and load the file. Save and load explicitly in Settings. There is no server merge or background upload. A changed file blocks saving until reviewed. Avoid simultaneous writers. Treat all exported files as private, unencrypted data.

No third-party analytics load. Optional action totals stay on device and can be erased by turning them off.

## Verification

```sh
pnpm verify
pnpm format:check
pnpm build
pnpm start
```

In another terminal with the production app running, use the following commands.

```sh
pnpm playwright install chromium firefox webkit
pnpm e2e
pnpm smoke
pnpm bench
pnpm perf
```

Set `BASE_URL` for a different local port. Smoke uses installed Chrome locally. The browser suite uses disposable profiles and runs editor, drag, undo, mobile import and two-tab tests across all three engines. Chromium also runs accessibility and offline checks. See [architecture](docs/ARCHITECTURE.md), [contributing](CONTRIBUTING.md) and [release notes](CHANGELOG.md).
