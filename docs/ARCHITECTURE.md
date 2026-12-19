# Architecture

Chess Study is a JavaScript Obsidian plugin. The manifest declares plugin ID `chess-study`, minimum Obsidian version `1.5.0`, and mobile eligibility. The plugin registers a `chess-study-view` workspace view, opened from the ribbon or the **Open Chess Study** command.

## Runtime modules

| Module | Responsibility |
| --- | --- |
| [`src/main.js`](../src/main.js) | Obsidian plugin lifecycle, view and modals, board input, drill and Review state, hints, and clipboard actions. |
| [`src/core.js`](../src/core.js) | PGN parsing, legal move validation via chess.js, position and group indexing, trouble-spot aggregation, variation comparison, and prompt formatting. |
| [`src/srs.js`](../src/srs.js) | Stage scheduler, versioned legacy projection, enrollment replay, and dashboard counts. |
| [`src/adaptive.js`](../src/adaptive.js) | Mixed continuation tracking and ranking of confusable decisions. |
| [`src/vision.js`](../src/vision.js) | Square coverage, piece relationships, bounded legal exchange estimates, move deltas, and tactical patterns using chess.js. Coordinates are independent of display orientation. |
| [`src/store.js`](../src/store.js) | Scans and writes plugin data using Obsidian's Vault API. Validates records and merges data when loading. |
| [`src/engine.js`](../src/engine.js) | On-demand Stockfish 10 analysis in a local single-threaded Blob worker, using UCI. Searches up to three candidates and can search the expected or attempted move separately. Terminates the worker and revokes its URL after each analysis. |
| [`src/sound.js`](../src/sound.js) | Synthesizes move, capture, check, mate, and miss sounds with Web Audio. Audio starts after a user gesture, and the mute setting is device-local. |
| [`styles.css`](../styles.css) | Obsidian theme variables, responsive board and controls, and stacked comparison boards on narrow screens. |

[`build.mjs`](../build.mjs) copies the installed Stockfish script to the generated `src/engine-worker.txt`. esbuild bundles it and the English Opening PGN as text, bundles chess.js, and leaves `obsidian` for the host to supply. The ES2019 CommonJS bundle, its linked legal notices (`main.js.LEGAL.txt`), the manifest, styles, and dependency licenses are built under `release/chess-study/`. The [release workflow](../.github/workflows/release.yml) uploads all six files as release assets.

## Repertoires and positions

Import accepts pasted or uploaded PGN and the bundled 50-line English Opening PGN. The parser expands games and nested variations into linear paths and keeps tags, comments, the start FEN, and each move's SAN, UCI, and before/after FEN. It deduplicates paths by starting FEN and UCI sequence. Each line ID derives from that same identity, and each repertoire ID derives from the trimmed name, training color, and sorted playable line IDs.

The position key uses the first four FEN fields: piece placement, side to move, castling rights, and en passant. Ignoring the move counters lets equivalent positions share continuations and position notes within a repertoire. Variation comparison finds the common move prefix when the starts match and searches the position sequences for later shared positions.

## Training and progress

- A drill plays the opponent's reference moves automatically. Scheduled reviews and exact replays target one line. Mixed practice indexes each scoped line by position and ply. It samples distinct UCI replies, narrows continuations after each move, and adds compatible lines when their positions match by transposition. The visited-ply bound keeps repeated positions finite. Extra training retains its existing line-switch behavior.
- A rejected legal move leaves the board at the decision. Three consecutive rejections reveal the expected move. A hint is recorded once per decision and reset when the move advances. Saved study notes, variation comparison, and visible Board Vision coverage use the same hint tracking. With coverage left on, the next practice decision records a hint when it appears.
- Each completed variation contributes one attempt. Events also store move attempts, correct moves, hints, and decision records. Focused practice logs one decision as a `trouble` event and is excluded from variation totals and scheduling. Review mode navigates the reference moves without logging attempts. Its optional automatic reply captures the current board and cursor and is canceled when the user navigates. Mixed and divergence practice have their own event kinds.
- Tap or drag submits one legal move to the learner attempt handler. A promotion request can be fulfilled once at its original decision, so repeated activation of a stale choice cannot submit another attempt. Automatic moves use the position-advance path directly.
- Trouble spots aggregate completed decisions by position and expected move across transpositions. Two consecutive clean decisions recover a spot. A later miss or hint resets recovery. Both full variations and focused practice contribute decisions.

## Scheduler migration and synchronization

The vault format remains schema 1. Scheduler events carry `srsVersion: 1`. Existing files are read in place. For each variation, the projection replays pre-cutover scheduled events under the old intervals. Legacy extra and focused practice do not enroll a variation. The first versioned enrollment, scheduling, or lifecycle action is the cutover. Older records still remain in history.

| Legacy streak | New stage |
| --- | --- |
| 0 after a scheduled review | Apprentice I |
| 1 | Apprentice III |
| 2 | Apprentice IV |
| 3 | Guru I |
| 4 | Guru II |
| 5 or 6 | Master |

The projection preserves the last eligible legacy due time. It is deterministic and idempotent when the same records are loaded in a different order. Enrollment creates a lesson. A clean lesson activates Apprentice I. Pause keeps the stage and due time, and resume restores eligibility against that due time. Reactivation sets a Burned variation to Apprentice I and schedules it four hours later.

A lesson or due review captures the current scheduling token when it begins. The first eligible outcome in completion-time order consumes that token, using event IDs to break ties. Pause, resume, and reactivation also change the token. A concurrent or stale completion remains in the training history, but the scheduler applies only one outcome. A completion ID is assigned before the vault write and reused if saving is retried.

## Board Vision

- Coverage and defense use geometric reach. The relationship graph also annotates attacks with legal captures under each side’s turn. En passant is included for the actual side to move. A live check can restrict that side’s captures. Actual checks have a separate arrow style. The graph annotates a geometric defense when that defender can legally recapture after at least one available capture. Undefended markers exclude kings, and attacked-and-undefended markers use geometric reach so even a pinned attacker can be visible.
- Exchange estimates compare material gained from a legal capture and up to three legal recaptures on its destination. Either side may stop the exchange. This captures basic x-rays, pinned recaptures, king safety, and promotion values. A favorable estimate on a geometrically defended piece triggers the exchange marker. The estimate covers a short sequence on one square and omits other moves and long-term compensation.
- Move impact tracks a surviving piece back to its original square, including both castling pieces and the promoting pawn. It compares the presence of control by color, new attack and defense relationships, and whether an opponent’s favorable exchange became available. Drill and focused practice supply actual move results. Review supplies the prior ply of the displayed position.
- Absolute and relative pins use occupied squares along a slider’s ray. Forks require at least two plausible non-pawn targets, or a checked king and another plausible target. A discovered attack is a new line from a stationary slider opened by the last move. King skewer indicators require a direct check with a valuable piece behind the king and a follow-up capture available after each legal evasion. These are position patterns, with game outcomes outside their scope.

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
