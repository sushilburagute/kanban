# Kanban architecture

Next.js 16 App Router serves a React 19 interface. Tailwind CSS 4 and Radix primitives style the workspace. Zustand holds the active session. IndexedDB persists boards and cards in the browser.

```mermaid
flowchart LR
    Root[Root layout] --> Home[Home and sample card]
    Root --> Shell[Workspace layout]
    Shell --> Boards[Boards]
    Shell --> Stats[Stats]
    Shell --> Settings[Settings]
    Boards <--> Store[Zustand]
    Stats --> Store
    Settings --> Store
    Store <--> DB[(IndexedDB)]
    Settings <-->|Backup| File[JSON file]
    Root --> GA[Google Analytics]
```

## Route boundaries

| Route | Initial work |
| --- | --- |
| `/` | Render the landing page and hydrate the CSS 3D demo. Updating the sample cards updates component state only. |
| `/boards` | Read board metadata. Open the first board or show the creation prompt. |
| `/boards/[boardId]` | Load that board’s cards on demand. Apply filters before rendering the sortable lanes. |
| `/stats` | Request all boards’ cards and derive per-column totals and completion. |
| `/settings` | Manage appearance, JSON backup, replacement and reset. |

The root layout owns fonts, theme, analytics and production service worker registration. The `src/app/(workspace)` route group adds the sidebar and toasts without changing public URLs. Keeping the demo outside this layout avoids a workspace read on the landing page.

## Data flow

1. `src/hooks/use-workspace.ts` triggers hydration. Components subscribe to selected fields in `src/store/workspace.ts`.
2. A board edit calls a store action. Most edits update memory immediately and save asynchronously. A save warning means the latest change may disappear on reload.
3. `src/lib/storage.ts` opens database `kanban-board` version 2. The `boards` store holds metadata and column definitions keyed by board ID. The `tasks` store holds one array per board ID. Moving a card rewrites that array.
4. Settings exports persisted data. Restore validates the input before confirmation, then clears and repopulates both stores in a single transaction. The store replaces its in-memory snapshot after commit. If the transaction aborts, IndexedDB rolls back the replacement.

Each column has a `countsAsDone` flag. Completion follows that flag even when a user renames or reorders columns. Filtering disables card dragging so a partial view cannot reorder hidden cards.

## Limits and diagnostics

- **Storage** is scoped to one origin and browser profile. Avoid editing the same board in multiple tabs. Each tab has its own in-memory snapshot.
- **Offline access** depends on cached assets. In production, `public/sw.js` precaches the shell, caches static assets on demand and tries the network first for navigations. Test offline behavior after loading the relevant routes online.
- **Analytics** uses Google Analytics in the root layout. `src/lib/analytics.ts` skips custom events when `gtag` is unavailable. Calls in the store, sidebar and Settings include action names and metadata such as identifiers, board name length, priority and counts. Imported identifiers may originate outside the app. The [Web Vitals plan](RUM-WEB-VITALS.md) describes proposed collection.
- **Verification** uses `yarn verify` and `yarn build`. Browser checks should cover keyboard interaction, reduced motion, reload persistence and recovery from a rejected import.

Earlier design documents and decision records describe the original implementation. Use this page for the current runtime.
