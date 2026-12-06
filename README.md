# HyperFig

Precise drawings in the hyperbolic plane (Poincaré disk and upper half-plane): geodesics, circles,
hypercycles, horocycles, common perpendiculars, isometries and {p,q} tessellations, with exact formula
input (`ln(2)` stays `ln 2`) and TikZ / SVG / JSON export.

- `index.html`: the whole app, one offline file. Open it in a browser (`app.html` redirects old links, preserving query strings and hashes).
- `hypertrig.html`: HyperTrig, the generalized-triangles companion (`gtriangles.html` redirects to it).
- `test.mjs` and `hypertrig.test.mjs`: run `node test.mjs` and `node hypertrig.test.mjs`.
- `prompts/`: the specification (`hyperbolic-app-prompt-mvp.md` is v1, `hyperbolic-app-prompt.md` adds section 13).
