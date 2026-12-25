## Round 144d

**Status:** stopped after the real-input dry run; no tutorial was recorded.

- **Branch:** `round144d`, based on `origin/round-144c` with `origin/main` `46c8685` merged.
- **Commit:** pending.
- **Duration:** not recorded; per-chapter durations and shortest result hold do not apply.
- **As written:** steps 1, 2.1–2.4, 3.1 and 3.2 passed with real mouse and keyboard input.
- **Different:** step 3.3. Clicking A and then the foot does not complete a distance. The app prompts: “Click a third point for the angle at the second, or press Enter for the distance.”
- **Not exercised:** steps 3.3–7.3, including the hidden-foot label, distance deletion, Objects-eye toggles, save and LaTeX compilation.
- **Additional source finding:** the picture-only TikZ download is hard-coded as `hyperfig-figure.tex`, not `triangle.tex`. This was not reached in the dry run and is not the reason for the early stop.
- **CI:** pending.
- **Tests:** dry-run steps through 3.2 passed; step 3.3 failed as described. `node --check scripts/record-tutorial-d.mjs` passed. No application source was changed.

See `steps.md`, `dry-run.json` and `dry-run-notes.md` for the exact step log.
