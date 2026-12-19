# Changelog

## Unreleased

## 0.4.0

- Replaced streak-based reviews with nine SRS stages, manual enrollment, lessons, pause and resume, and Burned reactivation. Added a read-only migration of legacy schedules with synchronization protection for simultaneous reviews.
- Added a learning dashboard with upcoming reviews, mastery, repertoire and group progress, and variation history.
- Added mixed practice with transpositions, optional hidden variation names, and focused practice at confusable divergences.
- Added optional automatic opponent replies in Review. Position navigation cancels a pending reply.
- Removed the Board Vision arrow cap, added selected-piece filtering, and distinguished checks and legal recaptures from geometric arrows.
- Made progress-save retries idempotent and separated move misses, failed decisions, and hints.

## 0.3.0

- Added offline Board Vision with live square coverage, square and piece inspection, attack and defense arrows, vulnerability markers, and short exchange estimates.
- Added Last move impact for learner moves, automatic opponent replies, and Review navigation. It shows how the move changed control, contested squares, attacks, defenses, and piece exposure.
- Added indicators for absolute and relative pins, forks, discovered attacks, and king skewers.
- Board Vision starts off and counts once per assisted practice decision, including when left on. Extra and focused practice preserve the review schedule, and Review is unrestricted.
- Fixed duplicate misses from repeated activation of a rejected promotion choice. The drill score and trouble spot history have separate labels.
- Added `npm run dev` to build and install Chess Study in an explicitly selected local Obsidian test vault.
- Added a manually dispatched release workflow that tests and builds versioned BRAT assets, including the generated `main.js.LEGAL.txt` and dependency licenses.
- Documented development, testing, and release procedures. See the [roadmap](ROADMAP.md) for known limitations.

## 0.2.0 · 2026-12-18

The first tagged version in this repository.

- Offline PGN import supports multiple games, nested variations, comments, custom starting positions, and a bundled 50-line English Opening repertoire.
- Drills track one attempt per completed variation, with separate move statistics and automatic hints after three rejected legal moves. Scheduled reviews use spaced repetition. Early starts and exact replays are extra training.
- Focused trouble-spot practice consolidates the same decision across transpositions and tracks recovery independently of SRS.
- Review mode supports move-by-move navigation and side-by-side variation comparison with divergences and later shared positions.
- Study notes are saved by variation, position, or group. Subgroups inherit ancestor notes, and custom group assignments keep existing line IDs.
- Clipboard prompts provide context for ChatGPT questions and comparisons. Optional local Stockfish analysis and synthesized move sounds run offline.
- Vault Markdown files hold repertoires, notes, group assignments, and per-device progress logs. Legacy v0.1 events remain readable. The scheduler may recalculate an older schedule by treating completions made before the next due time as extra practice.
