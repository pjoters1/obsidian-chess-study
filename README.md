# Chess Study for Obsidian — v0.4.0

A personal, offline chess repertoire trainer for Obsidian on desktop and mobile. No API key, server, subscription or automatic connection to ChatGPT is required. The plugin copies a context-rich question to the clipboard; paste it into ChatGPT yourself.

## Install on Arch Linux / desktop

1. Download the six plugin assets from the GitHub release. If upgrading, close Obsidian or disable Chess Study before replacing the plugin files. Keep the `Chess Trainer/` vault folder, which holds your repertoires, notes, and progress.
2. Open your Obsidian vault folder in your file manager. Show hidden folders (Ctrl+H in Dolphin).
3. Put the downloaded files in `chess-study` under the vault's `.obsidian/plugins/` folder. A standard installation looks like this:

   ```text
   YOUR-VAULT/
     .obsidian/
       plugins/
         chess-study/
           manifest.json
           main.js
           main.js.LEGAL.txt
           styles.css
           LICENSE-Stockfish.txt
           LICENSE-chess.js.txt
   ```

   If using a custom Obsidian configuration directory, substitute that directory.
4. Restart Obsidian. Go to Settings → Community plugins. Turn off Restricted mode if necessary, then enable **Chess Study** in the installed plugin list.
5. Open the command palette (Ctrl+P), select **Chess Study: Open Chess Study**, or click the book ribbon icon.

The executable JavaScript is already bundled. You do not need Node, npm, Python, Stockfish, an API key, or any other runtime installation.

## Install / sync to iPhone

The plugin manifest allows mobile use. With Obsidian Sync on the same vault, on both devices open Settings → Sync → vault configuration sync and enable **Installed community plugin list** and **Active community plugin list** if you want the same plugins enabled. Allow the plugin folder and vault data to synchronize, then restart (force-quit and reopen on iPhone) and check that Chess Study appears under Community plugins. On mobile, open the command palette and search for "Open Chess Study".

If syncing all installed community plugins is not desired, keep active plugin list syncing off and enable Chess Study manually on each device after the files arrive. Obsidian configuration folders and selective sync choices may differ between devices. Standard Sync's current per-file size limit is 5 MB; the bundled main.js in this release is under 2 MB.

Official reference: https://obsidian.md/help/sync/settings

The app is tested in desktop Chromium and an emulated mobile Chromium viewport; actual Obsidian/iOS installation and iOS clipboard/worker behavior still need confirmation on your devices. If the engine cannot start on iOS, the rest of the trainer remains usable.

## First session

* Click **Import PGN**. Set a repertoire name and training colour, then choose a PGN file or paste PGN text. Multiple games and parenthesized nested variations are supported.
* The modal also offers **Use my 50 English Opening lines**. This is your previously prepared 50-line English repertoire PGN, bundled with the plugin.
* **Drill** trains your side; the opponent automatically follows the reference line. Choose a drill group, specific variation, or all variations. Tap the piece and then its destination; on desktop drag only the piece, leaving its square in place. The speaker button enables or mutes synthesized local sounds for moves, captures, checks, checkmates and missed repertoire moves.
* Scheduled reviews and exact replays target a specific variation. Other legal repertoire moves are identified as belonging to another line; a rejected choice counts as a missed target, not a chess blunder. In extra training with all variations selected, another known continuation within the current group can switch to its line.
* A legal move outside the repertoire is not necessarily a chess mistake. It stays on the decision position, records a missed repertoire attempt, and lets you compare it with the expected move.
* **Hint** draws an arrow for the repertoire move. After three consecutive legal rejected moves at the same decision, the arrow appears automatically and disappears after the correct move. A hint is counted at most once per decision. Use **Review** to inspect either side’s moves and PGN comments. **Automatically play opponent moves** is on by default. Seeking to a position cancels a pending automatic reply.
* During a drill or review, **Setup** reveals the configuration and mode selectors. On mobile this keeps the board prominent.
* Each completed variation counts as **one attempt**. Perfect variations, missed moves, hints and move accuracy are tracked separately.
* **Extra training** and **Replay variation** let you practice any imported line, including paused, unenrolled, and Burned lines. Mixed practice, divergence practice, trouble spots, and Review also leave the review schedule alone.
* **Study notes**: save pasted ChatGPT explanations as variation, exact-position and group notes. Position notes are reused across transpositions in the same repertoire. Related variations at the current position with saved notes are listed in a collapsible section. Revealing existing notes during your turn records a hint; saved notes are hidden again after making the correct move. Unsaved drafts are kept while the view is open but must be saved for synchronization.
* **Group notes**: use Setup → Group notes to write explanations for a whole opening family or subsection. Variations inherit notes from their group and all parent groups; the Study notes panel lets you select and edit any of those levels. Group notes are stored by repertoire and group path, so renaming or reassigning a group does not delete its old notes.
* **Trouble spots**: choose the Trouble spots mode to practice directly at a decision you previously missed or hinted. Identical positions with the same expected move are combined across transpositions; distinct continuations remain separate. Select a specific spot or train the weakest automatically, within your current group/variation selection. Two consecutive clean completions at the position mark it recovered (including clean full-variation decisions); a later miss or hint makes it unresolved again. Include recovered spots to revisit them. Focused practice is logged separately and does not count as a variation attempt or alter SRS.
* **Compare variations**: open from Setup or the coach. The two boards start at their first divergence, show where their moves differ, and identify a later shared position if one exists. Navigate both boards together or independently, and copy both full lines, FENs, shared positions and your question for ChatGPT. On narrow mobile screens the two boards stack. Opening comparison during a drill turn counts as a hint.
* **Drill groups**: English lines automatically receive major and nested opening families (e.g. King's English / Four Knights and Anglo-Indian / Anglo-Grünfeld). Other PGNs use Opening/Variation tags when available. Use **Organize groups** to bulk-select lines and assign custom paths using /. Group selection includes all nested subgroups; group assignments preserve repertoire IDs, progress and notes.
* The coach panel offers preset questions and a custom question. Copy your question, then paste it into ChatGPT. Use **Use previous decision** after making a move if you want its earlier position instead of the current position.
* Optionally select **Analyze with Stockfish** before copying. The bundled single-threaded Stockfish 10 engine runs locally on demand and compares up to three candidates, including a separate forced search for the expected or attempted move if needed. Scores are from the side-to-move perspective and finite-depth estimates, not definitive conclusions. It is an older lightweight engine selected for cross-platform compatibility.

## Learning and scheduled reviews

1. Import a repertoire, then use **Enroll variation**, **Enroll variations**, or **Enroll group** in Setup to choose what goes into Lessons.
2. In **Lessons**, choose a batch size, study each line, and select **Practice lesson**. A clean recall starts Apprentice I. A miss or hint leaves the lesson available to retry.
3. Use **Dashboard** to see available lessons, due and upcoming reviews, mastery, and progress by repertoire or group. Select a mastery category or a variation to see details and history.
4. In **Drill**, choose **Scheduled reviews** to practice exact due lines. Choose **Pause learning** or **Resume learning** for an individual variation. **Reactivate at Apprentice I** puts a Burned line back on the schedule.

| Stage | Review interval |
| --- | --- |
| Apprentice I | 4 hours |
| Apprentice II | 8 hours |
| Apprentice III | 24 hours |
| Apprentice IV | 48 hours |
| Guru I | 7 days |
| Guru II | 14 days |
| Master | 30 days |
| Enlightened | 90 days |
| Burned | No scheduled review |

A perfect due review advances one stage. A review with a miss or hint drops one stage at Apprentice and two at Guru or higher, with Apprentice I as the floor. Each review has one scheduling outcome. The result sets the interval from completion. A perfect Enlightened review burns the variation.

**Mixed practice** samples distinct opponent moves within the selected repertoire and group, accepts each compatible learner move, and follows branches that reconnect by transposition. It reveals the compatible variations at the end. **Hide variation names during training** is on by default for mixed practice and optional elsewhere. During practice it also hides advance move counts and openings for notes, comparisons, and the coach. Hints remain available.

**Confusable variations** prioritizes logged mix-ups with known repertoire alternatives alongside longer shared openings. Practice either side of the divergence directly from **Compare variations**, or choose a pair in Setup.

Existing scheduled lines enter the new scheduler at a conservatively mapped stage with their previous due dates. Lines with no previous scheduling history remain available for manual enrollment. [Migration details](docs/ARCHITECTURE.md#scheduler-migration-and-synchronization)

## Board Vision

- **Coverage** shows your repertoire side in blue, the opponent in red, and shared squares in purple in the combined layer. Each side-only layer includes its share of contested squares. Choose **Coverage off** to use other assistance on a plain board.
- **Piece relationships** has separate toggles for attack arrows, defense arrows, undefended pieces, attacked and undefended pieces, and potentially unfavorable exchanges on defended pieces. Dashed red arrows show geometric attacks, solid red shows captures if that side could move, and gold shows check. Dashed teal arrows show geometric defense. Solid teal indicates a legal recapture after at least one available capture. The exchange estimate uses piece values and up to three legal recaptures on the same square. More defenders can still leave a piece vulnerable to a cheaper attacker or a pinned recapture.
- **Inspect squares** shows the pieces covering any square. Select an occupied square for that piece’s attacks, defenses, and exchange estimate. Use **Only show selected piece relationships** to limit arrows to the piece you select or inspect. Turn inspection off to resume moving pieces.
- **Last move impact** shows control gained and lost by both sides, contested-square changes, new attacks and defenses, and pieces that became vulnerable to a favorable capture. It follows the most recent played move, including the opponent’s reply. In Review it follows the move that led to the displayed position.
- **Tactical patterns** has separate indicators for absolute pins, relative pins, forks, discovered attacks from the last move, and king skewers that survive every legal reply. Forks are limited to pieces and kings. Exchange estimates and tactical patterns are local teaching aids. The calculation focuses on the current position and short exchanges.

Board Vision starts off. If you leave assistance visible, each new practice decision counts as one hint. A hint breaks a trouble spot’s clean streak, and extra or focused practice leaves the review schedule alone. Review permits unrestricted assistance.

## Data and privacy

The plugin writes normal Markdown files below your vault's `Chess Trainer/` folder:
* `Repertoires/`: one data file for each imported repertoire, including the original PGN and parsed legal lines.
* `Progress/`: monthly learning and practice events separated by device identity. When the vault syncs, the trainer merges event IDs across devices instead of overwriting a shared progress counter.
* `Notes/`: saved variation, exact-position and group notes.
* `Groups/`: custom group assignments. Do not edit these JSON blocks manually. Back up the folder like other vault notes.

The plugin makes no network requests, never reads unrelated notes, and sends nothing to ChatGPT. Sounds are generated locally using Web Audio and muted if the platform does not support it; the mute choice is per device. Clipboard copying may require a direct user action; if the platform denies access, a selectable text modal is provided. Only completed drills are persisted; unfinished practice is not resumed after closing a view.

## Development

Source is provided in the separate source archive. On Linux with Node 22+ and npm:

```sh
npm ci
npm test
npm run build
```

The compiled plugin is created in `release/chess-study/`. Do not copy node_modules into your vault. On compatible Linux x86-64 hosts, `npm run test:browser` after building also runs the desktop/mobile Chromium interface tests using the bundled test-only Chromium dependency.

Development is focused on offline repertoire study. Integrating AI, remote opening databases, a live engine opponent, full branching-tree editing, and automatic ChessGM imports are outside the current scope. Opening names come from your PGN tags, and engine performance varies by device. See the [roadmap](ROADMAP.md) for Board Vision limitations and follow-up.

## Third-party components

- chess.js 1.4.0: BSD-2-Clause. https://github.com/jhlywa/chess.js
- Stockfish.js 10.0.2: GPL-3.0. Used as an independent web worker via UCI, with the upstream unmodified JavaScript engine bundled for offline use. Exact corresponding source and build scripts: https://github.com/niklasf/stockfish.js/tree/e105072e84cf8ee5dd5219e2c5be29c3b8bf8a5a (including the referenced upstream Stockfish submodule). NPM release: https://www.npmjs.com/package/stockfish.js/v/10.0.2. License text is included in the release.
