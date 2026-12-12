# Contributing

Use the Node and Yarn versions in the repository. Run `yarn format`, `yarn verify` and `yarn build`. After UI or storage changes run the production browser tests in the README.

- Add migration fixtures and rollback tests when changing IndexedDB. Preserve older backups.
- Keep board data and identifiers out of remote telemetry. Use fictional data in screenshots.
- Test keyboard, touch-sized controls, light and dark themes, and reduced motion. Axe covers selected pages. Check focus order and interactive dialogs manually too.
- Review the board benchmark, Lighthouse report and JS transfer budget. Search timings include browser automation. Repeat on an idle machine before attributing changes to code.

## Release process

Update the SemVer version in package.json and CHANGELOG.md together. Checks run on pull requests, main pushes and version tags. A maintainer can publish by pushing a matching v-prefixed tag after review. The release job checks the tag against package.json and creates a GitHub release only after validation. No deployment or package registry publication is configured.
