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
| `npm test` | Covers PGN parsing, chess rules, grouping, stage transitions, simultaneous SRS reviews, legacy migration, mixed branches, confusable decisions, trouble-spot recovery, variation comparison, vault persistence, sound event routing, and Board Vision coverage, legal exchanges, move impact, and tactical false positives. |
| `npm run build` | Builds the packaged plugin under `release/chess-study/` and generates `src/engine-worker.txt`, which the browser test also imports. |
| `npm run test:browser` | Uses Playwright, bundled headless Chromium, and an Obsidian stub. Exercises desktop drag, mobile tap and layout, drills and replay, hints, notes and groups, prompt copying, variation comparison, Board Vision overlays and Review navigation, enrollment and lesson retry, hidden-name mixed practice, duplicate promotion input and progress-save retry for both colors, and local Stockfish analysis. The harness writes its bundle and screenshots to `/tmp`. |

Run `npm test` after code changes. Run the build and browser suite for changes affecting the board, UI, session behavior, bundled dependencies, or packaging. The release workflow runs `npm test` and `npm run build`. Run the browser suite before dispatching it.

## Local development deployment

After installing dependencies with `npm ci`, run this from the repository root with the path to an existing test vault that you have opened in Obsidian:

```sh
CHESS_STUDY_DEV_VAULT="/path/to/Obsidian Test Vault" npm run dev
```

The command requires an explicit vault path and an `.obsidian` directory inside it. It runs the build and copies the six release files from `release/chess-study/` into the vault's `.obsidian/plugins/chess-study/` directory, creating the plugin directory as needed. The deployment directories inside the vault must be regular directories. Only the release files are replaced, so existing plugin settings and `Chess Trainer/` data are preserved.

Enable Chess Study for a fresh install. After an update, reload the plugin by disabling and re-enabling it in Obsidian.

## Obsidian smoke test

Use a test vault for a fresh install and a copy of a vault with existing Chess Study data for an upgrade. Use `npm run dev` for local package testing with the default `.obsidian` configuration directory. For a vault with a custom configuration directory, copy the built `chess-study` directory to its configured plugin directory. Use BRAT for installation and updates from published releases. Keep the existing `Chess Trainer/` data when upgrading.

1. On Linux desktop and on iOS, enable Chess Study and open it from the command palette. Confirm the upgrade still finds existing repertoires, custom assignments, inherited notes, and recorded progress.
2. Go offline after installation. Import a PGN or use the bundled English Opening lines. Play with desktop drag and with iOS taps. Check setup and study panels at narrow widths and verify both boards in a comparison remain usable.
3. Start a due scheduled drill. Verify the automatic hint appears after three rejected legal moves at the same decision. Complete the line and check the single variation attempt and the updated due time. Replay it and run focused trouble-spot practice, checking that both leave the due time alone. Confirm two unassisted correct decisions recover an existing spot.
4. In Review, navigate the line and open a comparison. Check the first divergence and later shared position on a pair of known transpositions. Save and reopen a note, and confirm a note saved to a parent group is visible in a subgroup.
5. Check clipboard copying and the selectable-text fallback when clipboard access is denied. Try sounds and local Stockfish analysis on both platforms. If the worker fails, verify drills and Review remain usable. Close and reopen Obsidian and verify saved data is still present.

The Chromium mobile viewport covers responsive layout and touch interactions. Confirm Obsidian host behavior, clipboard, audio, and worker support on an actual iOS device.

## v0.4.0 learning and migration smoke test

- Open copies of existing v0.2 and v0.3 vaults. Compare IDs, group assignments, notes, trouble spots, and history. Confirm that previously scheduled variations retain their due dates and that lines without scheduled history remain unenrolled.
- Import a small PGN. Enroll a single variation, a subset, and a group. Pause and resume a variation. Complete an assisted lesson and retry cleanly. Check the four-hour due time and the dashboard's upcoming and mastery counts.
- Start the same due review on two devices before syncing. Complete both, sync both ways, then reopen. Confirm each completion remains in history and the variation advances or demotes once.
- Try mixed practice with a transposition and with names hidden. Pair two lines in Compare, practice a divergence, and verify the review schedule. In Review, play your move, navigate before the automatic reply, and confirm the chosen position stays displayed.
- Check unrestricted Board Vision arrows in dense positions, the selected-piece filter, a legal recapture, and the check marker with both board orientations.

## Board Vision smoke test

- Verify Board Vision starts unchecked. Check all four layers on a narrow pane, including a contested square. Flip the board and confirm the colors still follow the repertoire side. Inspect an occupied square and an empty square, then turn inspection off and play a move. Confirm the overlays update after the move and any automatic reply.
- Enable the piece overlays independently and inspect a pinned piece. Confirm a geometric attack uses a dashed arrow and that a defended queen can still show exchange risk when attacked by a pawn. Toggle the tactical patterns independently. Check that an intervening blocker suppresses a pin and that a legal interposition suppresses the king skewer indicator.
- Turn on Last move impact before making a move. Verify it initially shows no impact. Play a move that opens a line, then wait for the opponent’s reply and check that the board and summary switch to that reply. In Review, jump forward and back and check the move that led to the displayed position. Verify the controls and overlays remain readable alongside the board on iOS.
- In a White and a Black drill, reject a legal move once by drag or tap, then repeat it as a distinct attempt. Include a rejected underpromotion. Verify one miss per submission, an arrow on the third miss, and no attempt added by an automatic reply. Complete the variation and check its trouble spot history and single variation attempt.
- In scheduled training, extra training, and focused trouble-spot practice, use Board Vision and play the correct move. Verify that assistance records one hint per decision and resets an existing trouble spot's clean streak. Repeat with assistance already visible when the next decision begins.
- Confirm a hinted scheduled review demotes once and uses the resulting stage interval. Check that assisted extra training and focused trouble-spot practice leave the SRS stage and due time unchanged.
- In Review, use the same assistance and verify it records no hints or progress.

## Publishing a release

1. Choose the next semantic version and finalize its entry in [CHANGELOG.md](../CHANGELOG.md). Set the same version in `manifest.json`, `package.json`, and `package-lock.json`. To update both npm files in one step, use `npm version X.Y.Z --no-git-tag-version` with the selected version. Keep the manifest ID `chess-study`.
2. Run all automated checks and the install and upgrade smoke tests. Verify the built manifest and all six release assets (`main.js`, `main.js.LEGAL.txt`, `manifest.json`, `styles.css`, `LICENSE-Stockfish.txt`, and `LICENSE-chess.js.txt`).
3. Obtain explicit approval before committing, pushing, tagging, or publishing. Once approved, commit and push the release changes and manually run **Build and publish release** for the intended ref using [the existing workflow](../.github/workflows/release.yml).
4. Verify the workflow result and GitHub Release. The workflow reads the manifest version, uses the bare version as the tag (for example, `0.2.0`), and targets the dispatched commit when creating the release. If a release already exists for that version, the workflow skips publication. Confirm the release points to the intended commit and includes all assets from step 2.
5. Use BRAT in test vaults to verify fresh installation and an update from the previous release. Open the updated plugin and confirm the same plugin ID and intact vault data.
