# Changelog

## Unreleased

- Added a manually dispatched GitHub Actions workflow that tests, builds, and publishes versioned BRAT release assets. This workflow was added after the `0.2.0` tag.
- Future GitHub releases include the generated `main.js.LEGAL.txt` alongside the dependency licenses.
- Documented development, architecture, testing, and release procedures. See the [roadmap](ROADMAP.md) for planned features.

## 0.2.0 · 2026-12-18

The first tagged version in this repository.

- Offline PGN import supports multiple games, nested variations, comments, custom starting positions, and a bundled 50-line English Opening repertoire.
- Drills track one attempt per completed variation, with separate move statistics and automatic hints after three rejected legal moves. Scheduled reviews use spaced repetition. Early starts and exact replays are extra training.
- Focused trouble-spot practice consolidates the same decision across transpositions and tracks recovery independently of SRS.
- Review mode supports move-by-move navigation and side-by-side variation comparison with divergences and later shared positions.
- Study notes are saved by variation, position, or group. Subgroups inherit ancestor notes, and custom group assignments keep existing line IDs.
- Clipboard prompts provide context for ChatGPT questions and comparisons. Optional local Stockfish analysis and synthesized move sounds run offline.
- Vault Markdown files hold repertoires, notes, group assignments, and per-device progress logs. Legacy v0.1 events remain readable. The scheduler may recalculate an older schedule by treating completions made before the next due time as extra practice.
