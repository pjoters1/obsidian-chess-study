# Testing and release

## Automated checks

Use Node.js 24 and npm to match the release workflow. From the repository root on a compatible Linux x86-64 host, run:

```sh
npm ci
npm test
npm run build
npm run test:browser
```

| Check | Coverage |
| --- | --- |
| `npm test` | Runs `tests/core.test.mjs`, `tests/store.test.mjs`, and `tests/sound.test.mjs`. Covers PGN parsing, chess rules, grouping, SRS and legacy events, trouble-spot recovery, variation comparison, vault persistence, and sound event routing. |
| `npm run build` | Builds the packaged plugin under `release/chess-study/` and generates `src/engine-worker.txt`, which the browser test also imports. |
| `npm run test:browser` | Uses Playwright, bundled headless Chromium, and an Obsidian stub. Exercises desktop drag, mobile tap and layout, drills and replay, hints, notes and groups, prompt copying, variation comparison, and local Stockfish analysis. The harness writes its bundle and screenshots to `/tmp`. |

Run `npm test` after code changes. Run the build and browser suite for changes affecting the board, UI, session behavior, bundled dependencies, or packaging. The release workflow runs `npm test` and `npm run build`. Run the browser suite before dispatching it.

## Obsidian smoke test

Use a test vault for a fresh install and a copy of a vault with existing Chess Study data for an upgrade. For local package testing, copy the built `chess-study` directory to the test vault's configured plugin directory (normally `.obsidian/plugins/`). Use BRAT for installation and updates from published releases. Keep the existing `Chess Trainer/` data when upgrading.

1. On Linux desktop and on iOS, enable Chess Study and open it from the command palette. Confirm the upgrade still finds existing repertoires, custom assignments, inherited notes, and recorded progress.
2. Go offline after installation. Import a PGN or use the bundled English Opening lines. Play with desktop drag and with iOS taps. Check setup and study panels at narrow widths and verify both boards in a comparison remain usable.
3. Start a due scheduled drill. Verify the automatic hint appears after three rejected legal moves at the same decision. Complete the line and check the single variation attempt and the updated due time. Replay it and run focused trouble-spot practice, checking that both leave the due time alone. Confirm two unassisted correct decisions recover an existing spot.
4. In Review, navigate the line and open a comparison. Check the first divergence and later shared position on a pair of known transpositions. Save and reopen a note, and confirm a note saved to a parent group is visible in a subgroup.
5. Check clipboard copying and the selectable-text fallback when clipboard access is denied. Try sounds and local Stockfish analysis on both platforms. If the worker fails, verify drills and Review remain usable. Close and reopen Obsidian and verify saved data is still present.

The Chromium mobile viewport covers responsive layout and touch interactions. Confirm Obsidian host behavior, clipboard, audio, and worker support on an actual iOS device.

## Planned Board Vision checks

- In scheduled training, extra training, and focused trouble-spot practice, use Board Vision and play the correct move. Verify that assistance records one hint per decision and resets an existing trouble spot's clean streak. Repeat with assistance already visible when the next decision begins.
- Confirm a hinted scheduled review follows the retry schedule. Check that assisted extra training and focused trouble-spot practice leave the SRS streak and due time unchanged.
- In Review, use the same assistance and verify it records no hints or progress.

## Publishing a release

1. Choose the next semantic version and finalize its entry in [CHANGELOG.md](../CHANGELOG.md). Set the same version in `manifest.json`, `package.json`, and `package-lock.json`. To update both npm files in one step, use `npm version X.Y.Z --no-git-tag-version` with the selected version. Keep the manifest ID `chess-study`.
2. Run all automated checks and the install and upgrade smoke tests. Verify the built manifest and all six release assets (`main.js`, `main.js.LEGAL.txt`, `manifest.json`, `styles.css`, `LICENSE-Stockfish.txt`, and `LICENSE-chess.js.txt`).
3. Obtain explicit approval before committing, pushing, tagging, or publishing. Once approved, commit and push the release changes and manually run **Build and publish release** for the intended ref using [the existing workflow](../.github/workflows/release.yml).
4. Verify the workflow result and GitHub Release. The workflow reads the manifest version, uses the bare version as the tag (for example, `0.2.0`), and targets the dispatched commit when creating the release. If a release already exists for that version, the workflow skips publication. Confirm the release points to the intended commit and includes all assets from step 2.
5. Use BRAT in test vaults to verify fresh installation and an update from the previous release. Open the updated plugin and confirm the same plugin ID and intact vault data.
