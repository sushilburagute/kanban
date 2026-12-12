# Kanban architecture

Next.js 16 App Router serves React 19. The landing route hydrates the illustrated demo independently. Workspace routes share a sidebar, command launcher, save status, recovery scheduler and Zustand store.

```mermaid
flowchart LR
    Boards --> Store[Zustand command queue]
    Views[Today, Calendar, Stats] --> Store
    Store --> Transaction[Check revision and write changes]
    Transaction --> DB[(IndexedDB v3)]
    Transaction --> Notify[BroadcastChannel]
    Notify --> Tabs[Other tabs refresh]
    DB --> Export[Consistent read]
    Export --> Files[JSON, CSV, Markdown]
    Files --> Validate[Validate and confirm]
    Validate --> Store
```

## Storage and conflict handling

The `kanban-board` upgrade copies prior per-board arrays and the legacy welcome board into individual cards inside the version-change transaction. Failed migration aborts the upgrade. Close older tabs if the upgrade is blocked.

| Store | Key | Use |
| --- | --- | --- |
| boards | id | Columns, WIP limits, icons, accents |
| cards | [boardId, id] | Card data, subtasks, recurrence and transitions. Indexes by board and column/order |
| metadata | revision | Monotonic workspace revision shared by all tabs |

The store serializes commands. A write compares the expected revision and commits changed records plus the incremented revision in one transaction. State is published after commit. A concurrent card creation can replay once. Conflicting edits trigger refresh and a warning. A failed retryable edit leaves the committed state visible and exposes Retry. Browser notifications use BroadcastChannel with storage-event fallback and a focus refresh. Cross-tab refresh clears stale undo history.

Undo/redo and History use immutable snapshots in memory, capped at 30 entries per board. Card transitions persist separately on each card. Stats derives seven calendar days of completions from recorded transitions and excludes unfinished visits from average durations. Legacy records lack complete transition history. Archived cards are excluded from the active agenda.

## Files and recovery

JSON v1 validation rejects malformed workspace replacements. CSV and Markdown add new boards with fresh IDs. The revision captured during review guards the final write. Local daily snapshots use the separate `kanban-recovery` database, with one snapshot per UTC date. The scheduler checks on entry and hourly while open. File sync keeps the selected file handle only in Settings, checks contents before writing, and cannot prevent external edits between comparison and close. Shared-folder transport belongs to the user.

## Offline and performance

The production build generates `public/offline-assets.json` from browser chunks. If the build adapter does not expose the chunk directory, the manifest is empty and the service worker follows lazy chunk references in the cached Turbopack scripts during installation. A versioned service worker caches page shells, artwork, fonts and editor chunks. Offline board URLs can reuse the boards shell and select an ID from the path. The update prompt lets users finish edits before activation. The first installation requires connectivity.

Cards load on demand per board. Cross-board views request all boards. Columns mount 40 cards at a time and search the full dataset. `pnpm bench` imports 1,000 cards and measures reload, search and pointer drag on a disposable board. `pnpm perf` runs Lighthouse against the landing page. Local reports go to `performance-results/`. [Performance checks](RUM-WEB-VITALS.md) describes limits and budgets. Lab measurements cannot establish field INP or device battery use.

Earlier design notes are historical. This file describes the current implementation.
