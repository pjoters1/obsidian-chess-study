# Architecture

Chess Study is a JavaScript Obsidian plugin. The manifest declares plugin ID `chess-study`, minimum Obsidian version `1.5.0`, and mobile eligibility. The plugin registers a `chess-study-view` workspace view, opened from the ribbon or the **Open Chess Study** command.

## Runtime modules

| Module | Responsibility |
| --- | --- |
| [`src/main.js`](../src/main.js) | Obsidian plugin lifecycle, view and modals, board input, drill and Review state, hints, and clipboard actions. |
| [`src/core.js`](../src/core.js) | PGN parsing, legal move validation via chess.js, position and group indexing, SRS, trouble-spot aggregation, variation comparison, and prompt formatting. |
| [`src/store.js`](../src/store.js) | Scans and writes plugin data using Obsidian's Vault API. Validates records and merges data when loading. |
| [`src/engine.js`](../src/engine.js) | On-demand Stockfish 10 analysis in a local single-threaded Blob worker, using UCI. Searches up to three candidates and can search the expected or attempted move separately. Terminates the worker and revokes its URL after each analysis. |
| [`src/sound.js`](../src/sound.js) | Synthesizes move, capture, check, mate, and miss sounds with Web Audio. Audio starts after a user gesture, and the mute setting is device-local. |
| [`styles.css`](../styles.css) | Obsidian theme variables, responsive board and controls, and stacked comparison boards on narrow screens. |

[`build.mjs`](../build.mjs) copies the installed Stockfish script to the generated `src/engine-worker.txt`. esbuild bundles it and the English Opening PGN as text, bundles chess.js, and leaves `obsidian` for the host to supply. The ES2019 CommonJS bundle, its linked legal notices (`main.js.LEGAL.txt`), the manifest, styles, and dependency licenses are built under `release/chess-study/`. The [release workflow](../.github/workflows/release.yml) uploads all six files as release assets.

## Repertoires and positions

Import accepts pasted or uploaded PGN and the bundled 50-line English Opening PGN. The parser expands games and nested variations into linear paths and keeps tags, comments, the start FEN, and each move's SAN, UCI, and before/after FEN. It deduplicates paths by starting FEN and UCI sequence. Each line ID derives from that same identity, and each repertoire ID derives from the trimmed name, training color, and sorted playable line IDs.

The position key uses the first four FEN fields: piece placement, side to move, castling rights, and en passant. Ignoring the move counters lets equivalent positions share continuations and position notes within a repertoire. Variation comparison finds the common move prefix when the starts match and searches the position sequences for later shared positions.

## Training and progress

- A drill plays the opponent's reference moves automatically. Scheduled reviews and exact replays target one line. In extra training with all variations selected, a legal move can switch to another indexed line in the selected group.
- A rejected legal move leaves the board at the decision. Three consecutive rejections reveal the expected move. A hint is recorded once per decision and reset when the move advances. Showing saved study notes or opening variation comparison during a practice decision uses the same hint tracking.
- Each completed variation contributes one attempt. Events also store move attempts, correct moves, hints, and decision records. Focused practice logs one decision as a `trouble` event and is excluded from variation totals and scheduling. Review mode navigates the reference moves without logging attempts.
- SRS is derived from each line's events in chronological order, with event ID as the tie-breaker. Extra events leave SRS alone. Eligible scheduled and legacy events must have started and finished when due, using completion time for older events without a start time. This also prevents overlapping reviews on two devices from advancing the same due interval twice. Perfect reviews advance through 1, 3, 7, 14, 30, and 60 days. A miss or hint resets the streak and schedules a retry in 10 minutes.
- Trouble spots aggregate completed decisions by position and expected move across transpositions. Two consecutive clean decisions recover a spot. A later miss or hint resets recovery. Both full variations and focused practice contribute decisions.

## Vault storage

The store reads files within the four data directories under `Chess Trainer/`. Each record file has a Markdown heading and a fenced JSON block. The current schema marker is `1`.

| Directory | Data and identity |
| --- | --- |
| `Repertoires/` | One file per repertoire with the source PGN, training color, and parsed lines. Duplicate imports are detected by repertoire ID. |
| `Progress/` | Append-only event logs named `Device-<device>-<YYYY-MM>.md`, grouped by UTC month. Device identity is kept in local storage when available. Loading merges events by unique event ID. |
| `Notes/` | Saved variation, position, and group notes keyed by repertoire ID, scope, and target. Targets are line IDs, position keys, or group paths. If copies share a key, loading selects the latest timestamp. |
| `Groups/` | One group assignment file per repertoire. It maps stable line IDs to custom group paths. Custom paths override automatic classification. A parent group includes its descendants, and group notes are inherited along the path. Reassignment keeps notes stored under the old path. |

The view reloads after vault create, modify, or delete events affecting plugin data. The store reports malformed files as warnings and skips them. Existing writes use `Vault.process` where available, with a read/modify fallback. Repertoires, saved notes, group assignments, and completed attempts travel with the vault. In-progress drills and unsaved note drafts live in the open view.

## Offline behavior

Question and comparison prompts are assembled locally from the selected chess context. Clipboard access is attempted on user action, with a selectable-text dialog as a fallback. The integration makes no ChatGPT API calls. Optional Stockfish and audio failures leave the main trainer usable. Vault synchronization, if configured, is handled outside the plugin.
