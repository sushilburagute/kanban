# Release notes

## 0.3.0 (unreleased)

- Added Today, calendar, workspace search and commands, daily trend summaries and session history.
- Added inline editing, focus timer, subtasks, recurring work, Markdown previews, saved filters, archive, WIP limits, templates and board customization.
- Migrated IndexedDB to schema 3. Concurrent edits check a revision at commit. Back up before upgrading. Older builds cannot open the upgraded database.
- Added optional recovery snapshots and shared-file transfers. CSV and Markdown imports append boards. JSON replaces the workspace after confirmation.
- Removed third-party analytics. Optional action counts stay on device.
- Added the Alpine landing page, offline shell updates, browser coverage and performance checks.
