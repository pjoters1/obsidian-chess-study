# Roadmap

## Planned for v0.3.0 · Board Vision

Board Vision will help learners see why a move changes the position. The priorities below give the implementation order for the planned release.

| Priority | Scope | Planned behavior |
| --- | --- | --- |
| 1 | Square control and inspection | Add a toggleable heatmap for squares controlled by the learner’s side, the opposing side, or both. Give the categories a readable legend and let users inspect a square to see its attackers and defenders. |
| 2 | Piece safety and move impact | Show attack and defense indicators and flag undefended and potentially hanging pieces. Visualize how a move changes control and piece relationships so learners can connect a move to its consequences. |
| 3 | Tactical relationships | Show indicators for pins, forks, and discovered attacks. |

### Training and release requirements

- Count Board Vision assistance as a hint in scheduled training, extra training, and focused trouble-spot practice. Record at most one hint per decision, including when assistance is already visible as the next decision begins.
- A hinted decision resets the trouble spot's clean streak even when the learner plays the correct move. Extra training and focused trouble-spot practice leave SRS unchanged.
- Allow unrestricted assistance in Review mode without recording hints or changing progress.
- Keep overlays readable and easy to toggle on Linux desktop and iOS. Check that square inspection and taps work on narrow screens and that overlays leave board interaction usable.
- Compute assistance locally and check it on positions involving both sides, contested squares, changes after moves, and each tactical relationship. Verify that opening an existing vault preserves repertoires, notes, group assignments, and progress.

See the [testing and release guide](docs/TESTING.md) for compatibility checks and the BRAT release procedure.
