# Chess Study development instructions

Chess Study is an offline Obsidian plugin for learning chess openings through understanding. Use repetition to reinforce move-order choices, strategic plans, and tactical ideas.

## Development requirements

- Support Obsidian on Linux desktop and iOS. Keep the board and controls responsive in narrow panes, and support both desktop piece dragging and touch input.
- Keep runtime features local and usable without internet access, an account, or API keys. ChatGPT integration copies a prompt to the clipboard and offers a selectable-text fallback. The user decides where to paste it.
- Preserve existing repertoires, notes, group assignments, and training progress across upgrades. Keep the plugin ID `chess-study` and preserve the vault data under `Chess Trainer/`. Treat stored IDs, note targets, and event formats as compatibility contracts. If a format must change, handle older data and verify the upgrade on a copy of an existing vault.
- Reuse the chess rules and position helpers in `src/core.js` and the persistence paths in `src/store.js`. See the [architecture guide](docs/ARCHITECTURE.md).
- Run relevant automated tests after changes. Follow the [testing and release guide](docs/TESTING.md) for build, desktop, and iOS checks. In the handoff, report checks run and any gaps.
- Update documentation when functionality changes. Record user-facing changes under **Unreleased** in [CHANGELOG.md](CHANGELOG.md) and keep [ROADMAP.md](ROADMAP.md) current.
- Obtain explicit approval before committing, pushing, creating or pushing a release tag, dispatching the publish workflow, or publishing a release.

## Learning rules

- Keep spaced repetition (SRS) independent of extra training. Only due scheduled reviews affect SRS. Early drills, exact replays, and focused trouble-spot practice leave the schedule alone.
- Count each completed variation as one attempt. Track individual move attempts, correct moves, and hints separately. Focused trouble-spot practice has its own log entries and does not count as a variation attempt.
- Reveal the expected move after three consecutive rejected legal moves at the same decision. Illegal moves do not count toward the threshold. Record at most one hint per decision.
- Recover a trouble spot after two consecutive unassisted correct decisions. A miss or hint resets that streak. Clean decisions can come from full variations or focused practice.
- Let subgroups inherit study notes from their parent groups. Keep saved notes for a previous group path when a line is reassigned.
- Variation comparison identifies move-order divergences and shared positions reached by transposition.
