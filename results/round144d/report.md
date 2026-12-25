## Round 144d

**Status:** stopped at step 7.3 of the amended real-input dry run; no tutorial was recorded.

- **Branch:** `round-144d`, based on `origin/round-144c` with `origin/main` `f0097c84d628bd5f8c5cf626ba4e9a2a8fca531f` merged.
- **Commit:** the recording-code and dry-run commit containing this report; no separate report-only CI commit will be made.
- **Duration:** not recorded; chapter durations and result-hold measurements do not apply.
- **As written:** steps 1, 2.1–2.5, 3.1–3.3, 4.1–4.3, 5.1–5.2, 6.1, 6.2, 6.4, 6.5, 7.1 and 7.2 passed with real mouse and keyboard input.
- **Save-focus diagnosis:** Ctrl+S is ignored while `#sceneName` has focus. Tab commits `triangle`; the same Ctrl+S then downloads `triangle.json` and the app displays `Saved triangle.json`.
- **TikZ download:** Output `picture`, Size `Width`, text `0.6\linewidth` downloaded `hyperfig-figure.tex` with inline HyperFig macros. The export does not need TikZ's `calc` library.
- **Different at 7.3:** the required paper with only `\usepackage{tikz}` does not compile. The exported area label uses `\operatorname{area}`; pdflatex reports `! Undefined control sequence.` at line 334 and produces no PDF. The angle labels also contain nested math delimiters and produce a warning. The visible point is exported as `\ensuremath{A}`, so the draft’s single literal `$A$` replacement changes only a comment, not the visible label.
- **Angle values:** the right angle is exported as `\frac{\pi}{2}`; the other two angle values are decimal (`0.50` and `0.61`).
- **Not exercised:** step 7.4 and verification of `A_0` in a compiled PDF. No video, SRT, contact sheets or recording frames were made.
- **Reproduction inputs:** `hyperfig-figure.tex`, `paper.tex` and `paper.log` are included. `paper.pdf` does not exist.
- **Tests:** `node --check scripts/record-tutorial-d.mjs` and `node scripts/check-budgets.mjs` pass. Formatting is checked before commit. No application source was changed.
- **CI:** the recording-code commit is pushed once for the ordinary HyperFig test workflow; its run id is reported in chat rather than creating a report-only commit.

See `steps.md`, `dry-run.json` and `dry-run-notes.md` for the exact step log.
