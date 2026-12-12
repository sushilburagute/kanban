# Kanban Workspace

Plan projects on personal boards stored in your browser. Try the trail cards at `/`. Choose a card and change its status. The demo resets on reload and never touches your workspace.

## Run locally

Use Node.js 24 and Yarn Classic 1.22 with the checked-in `yarn.lock`.

```sh
yarn install --frozen-lockfile
yarn dev
```

Open [localhost:3000](http://localhost:3000). Choose **Open my boards** to create a board or return to your first one.

## Work with cards

- Create an empty board or include starter tasks. Add or reorder columns and choose which count as done.
- Click a card to edit it. Press `/` to search titles, descriptions and labels. Combine search with priority, label and due date filters. Clear filters to drag cards again.
- Open **Stats** to check completion across boards and see each column’s card count.
- Open **Settings** to change the theme, back up your work or reset the workspace.

## Backups and privacy

Boards and cards live in IndexedDB for this browser profile and origin. A different hostname or port opens a separate workspace. There is no account or automatic sync.

Choose **Settings → Export backup** before clearing site data, switching browsers or resetting. The JSON contains your card text, so keep it private. To restore, choose **Import backup**, review the summary and select **Import and replace**. This replaces every board in the current workspace. Reset has no undo.

The app loads Google Analytics. Custom events can include board, column and task IDs, priority, label counts and whether a deadline exists. The event calls omit titles, descriptions and label text. See [architecture](docs/ARCHITECTURE.md) for details.

## Development

| Command | Purpose |
| --- | --- |
| `yarn lint` | Run ESLint |
| `yarn typecheck` | Check TypeScript without emitting files |
| `yarn test` | Run the Node test suite with tsx |
| `yarn verify` | Run lint, type checks and tests |
| `yarn build` | Build the Next.js production app |
| `yarn start` | Serve the production build |

Before submitting a change, run `yarn verify` and `yarn build`. For storage changes, also test a backup round trip with disposable data in a separate browser profile.

Run `yarn smoke` with Chrome installed and the production app running on localhost:3000. Set `BASE_URL` to test another local port. The test uses disposable profiles and blocks third-party requests and service workers.
