# Round 144d amendment 2 dry-run notes

The amended draft was run from an empty disk with real mouse and keyboard input. No scene file was loaded and no application file was changed.

## Result

Stopped at step 7.3. Steps 1, 2.1–2.5, 3.1–3.3, 4.1–4.3, 5.1–5.2, 6.1, 6.2, 6.4, 6.5, 7.1 and 7.2 passed.

For step 2.4, clicking the original geodesic away from the foot selects the intended line. Accepting the native positive-direction confirmation places the point to the right of the foot at exact distance 1. The prompt and Enter keystroke from amendment 2 complete step 3.3.

For step 7.1, Ctrl+S is ignored while the scene-name input retains focus. The field already contains `triangle`, but no download or dialog occurs. Pressing Tab to commit the field and then pressing the same Ctrl+S downloads `triangle.json`; the status bar confirms `Saved triangle.json`. This is the only added keystroke, not another save method.

Step 7.2 uses Output `picture`, Size `Width` and `0.6\linewidth`. The actual download is `hyperfig-figure.tex`. It contains a TikZ picture and inline HyperFig macros. It does not use TikZ's `calc` library, so the recorder's earlier requirement for `\usetikzlibrary{calc}` was an incorrect test assumption and was removed.

## Compilation blocker

Step 7.3 applies the draft's single `$A$` to `$A_0$` string replacement and creates `paper.tex` with article class and only `\usepackage{tikz}`. The visible point label is exported as `\ensuremath{A}`, not literal `$A$`; the first literal `$A$` is in a comment, so that replacement does not change the visible label.

The required compilation also fails before any PDF is produced. The exact fatal error in the full dry run is:

```text
! Undefined control sequence.
<recently read> \operatorname

l.334 ...}{west}{$\operatorname{area}(P1) = 0.47$}

!  ==> Fatal error occurred, no output PDF file produced!
```

The exported area and distance labels use `\operatorname`, which is unavailable with the storyboard's TikZ-only preamble. The angle labels additionally interpolate LaTeX point labels inside an existing math expression, for example `$\angle($H$;B,$A$) = \frac{\pi}{2}$`; pdflatex warns `Missing character: There is no ; in font nullfont!` there before reaching the fatal `\operatorname` error.

The right angle is exported as `\frac{\pi}{2}`. The other two angle values are decimals (`0.50` and `0.61`). No PDF was produced, so the requested visual verification of `A_0` in the PDF could not be performed. No package, label or application workaround was attempted.

Step 7.4 was not reached. No tutorial video, SRT, contact sheets or per-step recording frames were produced. `hyperfig-figure.tex`, `paper.tex` and `paper.log` are retained as reproduction evidence.
