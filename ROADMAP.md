# Roadmap

## v0.3.0 · Board Vision

All three Board Vision stages are implemented and the package is versioned for release. Manual checks in an existing Obsidian development vault on Linux and on an iOS device, followed by release approval, are pending.

| Stage | Scope | Behavior |
| --- | --- | --- |
| 1 | Square coverage and inspection | Toggle geometric coverage for either side, contested squares, or all three categories. Inspect any square to see which pieces cover it. |
| 2 | Piece safety and move impact | Inspect attacks, defenses, and potentially unfavorable exchanges. Compare square control, contested squares, and piece relationships across the last played move. |
| 3 | Tactical relationships | Toggle absolute pins, relative pins, forks, discovered attacks, and verified king skewer patterns. |

### Training and release requirements

- Count Board Vision assistance as a hint in scheduled training, extra training, and focused trouble-spot practice. Record at most one hint per decision, including when assistance is already visible as the next decision begins.
- A hinted decision resets the trouble spot's clean streak even when the learner plays the correct move. Extra training and focused trouble-spot practice leave SRS unchanged.
- Allow unrestricted assistance in Review mode without recording hints or changing progress.
- Keep overlays readable and easy to toggle on Linux desktop and iOS. Check that square inspection and taps work on narrow screens and that overlays leave board interaction usable.
- Compute assistance locally. Check coverage for both sides, contested squares, and changes after moves. Verify that opening an existing vault preserves repertoires, notes, group assignments, and progress.
- Verify each submitted legal learner move produces one outcome, including promotions and repeated attempts at the same decision. Check both repertoire colors and automatic replies.

See the [testing and release guide](docs/TESTING.md) for local deployment to a test vault, compatibility checks, and the BRAT release procedure.

## v0.4.0 · Learning and adaptive practice

Implemented the stage scheduler, enrollment, lessons, dashboard, mixed practice, hidden names, and divergence practice. Review auto-replies, Board Vision relationship corrections, and progress-save retry fixes are included. Automated migration checks cover both earlier release formats. The package is versioned for release. Development-vault and device checks have yet to be recorded.

### Remaining known issues and follow-up

| Area | Current limitation | Follow-up |
| --- | --- | --- |
| Exchange estimates | Analysis stops after the first capture and three legal recaptures on the same square. It can miss longer exchanges and moves elsewhere. | Add fixtures for misleading estimates and use them to evaluate improvements to the calculation and its explanation. |
| Tactical patterns | Skewer markers cover king skewers. Fork targets exclude pawns, and discoveries are identified from the last played move. | Review missed patterns against positions with clear positive and negative examples before expanding detection. |
| Mobile and narrow panes | Automated touch coverage runs in Chromium. Overlay readability, touch input, and clipboard, audio, and worker behavior still need verification in Obsidian on iOS. | Record device results and prioritize any reproducible usability or host issues. |

## v0.6.0 · Community plugin compatibility and publication

Dedicated compatibility and community plugin publication work is deferred to this release.
