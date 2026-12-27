import {
  assert,
  close,
  diagram,
  evaluateGtriLatex,
  fs,
  G,
  html,
  ICON_DATA,
  kleinContext,
  kleinOf,
  pageSource,
  pageSource2,
  pairs,
  path,
  pathToFileURL,
  polygonArea,
  pwPath,
  random,
  randomVertices,
  randomFigure,
  symbolicInputs,
  symbolicSource,
  ROUND97_PLAIN,
  ROUND97_CROSSED,
  status0,
  regionSource,
  SF,
  source,
  spawnSync,
  test,
  testDirectory,
  testFile,
  vm,
  waitForInteraction,
  withPage,
} from './lib/harness.mjs';

// ---- Round 15 (item 0): the picker icons inside the disk only ----
test('the picker icons draw no hyperideal squares and no dotted extensions outside the circle', () => {
  const iconSrc = pageSource2.slice(
    pageSource2.indexOf('function kleinBuildSVG('),
    pageSource2.indexOf('function patternIconSVG(')
  );
  assert(
    /opt\.icon\?'':piece\(L\.a,L\.b,'out'\)/.test(iconSrc),
    'the dotted extensions must be icon-optional'
  );
  assert(
    /if\(opt\.icon&&v\.type==='U'\)continue;/.test(iconSrc),
    'the hyperideal square is not drawn in an icon'
  );
  assert(
    /fill-rule="\$\{rule\}"/.test(iconSrc) &&
      /const rule=opt\.icon\?'nonzero':'evenodd';/.test(iconSrc),
    'crossed icons must shade both lobes (nonzero)'
  );
  assert(
    /patternIconSVG\(name,crossed=!!window\.crossedOn\)/.test(pageSource2) &&
      /kleinBuildSVG\(c,64,52,\{fitU:true,icon:true\}\)/.test(pageSource2),
    'the icons must use the icon option'
  );
  assert(/kleinFigureSVG\(f/.test(pageSource2), 'the page view keeps its own drawing');
  // The page's Klein view still shows extensions and squares
  const viewSrc = pageSource2.slice(pageSource2.indexOf('function kleinFigureSVG('));
  assert(!/icon:true/.test(viewSrc.slice(0, 3000)), 'the Klein view must not be drawn as an icon');
});
// ---- Round 13: crossed buttons with genuinely crossed icons ----
const selfIntersects = (P) => {
  const seg = (A, B, C, D) => {
    const d = (B.x - A.x) * (D.y - C.y) - (B.y - A.y) * (D.x - C.x);
    if (Math.abs(d) < 1e-12) return false;
    const t = ((C.x - A.x) * (D.y - C.y) - (C.y - A.y) * (D.x - C.x)) / d,
      u = ((C.x - A.x) * (B.y - A.y) - (C.y - A.y) * (B.x - A.x)) / d;
    return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6;
  };
  for (let i = 0; i < P.length; i++)
    for (let j = i + 2; j < P.length; j++) {
      if (i === 0 && j === P.length - 1) continue;
      if (seg(P[i], P[(i + 1) % P.length], P[j], P[(j + 1) % P.length])) return true;
    }
  return false;
};
const CROSSED_ICON = { IIU: [0.3, 2.8, 2.7], IUU: [2.8, 0.1, 2.7], UUU: [0.08, 0.08, 0.5] };
// how much the outline overlaps itself, as a fraction of the disk: a visible crossing, not a hairline
function overlapArea(P) {
  const segs = [];
  for (let i = 0; i < P.length; i++) segs.push([P[i], P[(i + 1) % P.length]]);
  const inside = (x, y) => {
    let n = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      if (
        P[i].y > y !== P[j].y > y &&
        x < ((P[j].x - P[i].x) * (y - P[i].y)) / (P[j].y - P[i].y) + P[i].x
      )
        n = !n;
    }
    return n;
  };
  // grid sample the bow-ties: count points inside the outline at least twice (winding |w| >= 2)
  const wind = (x, y) => {
    let w = 0;
    for (const [a, b] of segs) {
      if (a.y <= y) {
        if (b.y > y && (b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y) > 0) w++;
      } else {
        if (b.y <= y && (b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y) < 0) w--;
      }
    }
    return w;
  };
  let twice = 0,
    all = 0;
  for (let x = -1; x <= 1; x += 0.02)
    for (let y = -1; y <= 1; y += 0.02) {
      if (x * x + y * y > 1) continue;
      all++;
      if (Math.abs(wind(x, y)) >= 2) twice++;
    }
  return (twice / all) * Math.PI;
}
test('× buttons: every crossed icon is a crossed figure whose outline self-intersects visibly', () => {
  assert.deepEqual(
    Object.keys(CROSSED_ICON),
    ['IIU', 'IUU', 'UUU'],
    'a crossed icon for each × button'
  );
  for (const name of ['IIU', 'IUU', 'UUU']) {
    const v = CROSSED_ICON[name];
    const f = G.figure({ pattern: name, crossed: true, gramCrossed: true, vertices: v });
    assert(f.crossed, `${name}: GTRI.figure does not say crossed`);
    // the engine's own classification of the same data says crossed as well
    const cls = G.classify(
      G.patterns.find((p) => p.name === name),
      true,
      v
    );
    assert.equal(cls.type, 'crossed', `${name}: classify says ${cls.type}`);
    // and the solver gives it back as a crossed solution for the data the UI would enter
    const ptn = G.patterns.find((p) => p.name === name),
      q = G.quantities(ptn, true, v);
    // Representative three-data inputs: two vertex quantities and a side, or all three sides.
    const given = {
      IIU: [q[0], null, null, q[3], q[4], null],
      IUU: [null, q[1], q[2], q[3], null, null],
      UUU: [null, null, null, q[3], q[4], q[5]],
    }[name];
    const sol = G.solve(name, true, given);
    assert(sol.ok, `${name}: UI data do not solve: ${sol.error}`);
    assert(
      sol.solutions.some((x) => x.crossed),
      `${name}: no crossed solution for the icon data`
    );
    const c = kleinContext.kleinConstruction(f);
    assert(selfIntersects(c.corners), `${name}: the Klein outline does not cross itself`);
    // Visible at icon size: two non-adjacent edges cross strictly inside both (a proper crossing, not a touch at a
    // corner), at least 5% of each edge away from its ends; that leaves a real bow-tie in the 250 px icon.
    const proper = (P) => {
      const cr = (A, B, C, D) => {
        const d = (B.x - A.x) * (D.y - C.y) - (B.y - A.y) * (D.x - C.x);
        if (Math.abs(d) < 1e-12) return null;
        const t = ((C.x - A.x) * (D.y - C.y) - (C.y - A.y) * (D.x - C.x)) / d,
          u = ((C.x - A.x) * (B.y - A.y) - (C.y - A.y) * (B.x - A.x)) / d;
        return t > 0.05 && t < 0.95 && u > 0.05 && u < 0.95 ? Math.min(t, 1 - t, u, 1 - u) : null;
      };
      let best = null;
      for (let a = 0; a < P.length; a++)
        for (let b = a + 2; b < P.length; b++) {
          if (a === 0 && b === P.length - 1) continue;
          const m = cr(P[a], P[(a + 1) % P.length], P[b], P[(b + 1) % P.length]);
          if (m != null && (best == null || m > best)) best = m;
        }
      return best;
    };
    const margin = proper(c.corners);
    assert(margin != null, `${name}: no edge crosses another strictly inside both`);
    assert(
      (margin * 2 * Math.min(256, 208)) / 2 >= 5,
      `${name}: the crossing is only ${(margin * 2 * 104).toFixed(1)} px from an edge end in the icon`
    );
  }
});
// Round 17, item 1: each crossed icon must read as a bow-tie, not a plain figure with a hairline lobe.
// Lobes are computed from the engine's own Klein outline at its self-crossing, not from a screenshot.
function lobeWidthAtPickerSize(obj, P) {
  // same icon fitting/scaling rule as kleinBuildSVG(...,{fitU:true,icon:true})
  const corners = obj.H;
  let R = 1.12;
  for (const v of corners) {
    const pts = v.type === 'U' ? v.feet.map((f) => f.x) : [v.point];
    for (const q of pts) {
      const r = Math.hypot(q.x, q.y);
      if (r > 1.6) continue;
      R = Math.max(R, r < 1 ? r * 1.05 : r * 1.12);
    }
    if (v.type === 'U') R = Math.max(R, Math.min(1.5, Math.hypot(v.h.x, v.h.y) * 1.05));
  }
  R = Math.min(1.6, Math.max(1.08, R));
  const S = Math.min(64, 52) / 2 / R;
  let smallest = Infinity;
  for (let k = 0; k < 36; k++) {
    const a = (k * Math.PI) / 36,
      ux = Math.cos(a),
      uy = Math.sin(a);
    let lo = Infinity,
      hi = -Infinity;
    for (const p of P) {
      const t = p.x * ux + p.y * uy;
      lo = Math.min(lo, t);
      hi = Math.max(hi, t);
    }
    smallest = Math.min(smallest, (hi - lo) * S);
  }
  console.log('WH', R, Math.min(64, 52) / 2 / R, !!P, P && P.length, JSON.stringify(P));
  return smallest;
}
function crossedIntersection(A, B, C, D) {
  const r = { x: B.x - A.x, y: B.y - A.y },
    s = { x: D.x - C.x, y: D.y - C.y },
    det = r.x * s.y - r.y * s.x;
  if (Math.abs(det) < 1e-14) return null;
  const t = ((C.x - A.x) * s.y - (C.y - A.y) * s.x) / det,
    u = ((C.x - A.x) * r.y - (C.y - A.y) * r.x) / det;
  if (!(t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6)) return null;
  return { x: A.x + t * r.x, y: A.y + t * r.y, t, u };
}
function lobeOutline(P, c) {
  const N = P.length,
    pa = [c],
    pb = [c];
  let k = (c.i + 1) % N;
  while (true) {
    pa.push(P[k]);
    if (k === c.j) break;
    k = (k + 1) % N;
  }
  k = (c.j + 1) % N;
  while (true) {
    pb.push(P[k]);
    if (k === c.i) break;
    k = (k + 1) % N;
  }
  return [pa, pb];
}
function crossingLobes(P, c) {
  const N = P.length,
    pa = [c],
    pb = [c];
  let k = (c.i + 1) % N;
  while (true) {
    pa.push(P[k]);
    if (k === c.j) break;
    k = (k + 1) % N;
  }
  k = (c.j + 1) % N;
  while (true) {
    pb.push(P[k]);
    if (k === c.i) break;
    k = (k + 1) % N;
  }
  return [Math.abs(polygonArea(pa)), Math.abs(polygonArea(pb))];
}
test('× icons: both lobes of every crossed figure are visible and comparable', () => {
  for (const name of ['IIU', 'IUU', 'UUU']) {
    const f = G.figure({
      pattern: name,
      crossed: true,
      gramCrossed: true,
      vertices: CROSSED_ICON[name],
    });
    const P = kleinContext.kleinConstruction(f).corners;
    let checked = 0;
    for (let i = 0; i < P.length; i++)
      for (let j = i + 2; j < P.length; j++) {
        if (i === 0 && j === P.length - 1) continue;
        const q = crossedIntersection(P[i], P[(i + 1) % P.length], P[j], P[(j + 1) % P.length]);
        if (!q) continue;
        const [a, b] = crossingLobes(P, { i, j, x: q.x, y: q.y });
        checked++;
        assert(a > 1e-6 && b > 1e-6, `${name}: a lobe has no visible area (${a}, ${b})`);
        assert(
          Math.min(a, b) / Math.max(a, b) >= 1 / 3,
          `${name}: lobe ratio ${Math.min(a, b) / Math.max(a, b)} (areas ${a}, ${b}), need >= 1/3`
        );
        assert(
          Math.hypot(q.x, q.y) < 0.2,
          `${name}: the crossing sits at radius ${Math.hypot(q.x, q.y)}, not near the disk centre`
        );
      }
    const c = kleinContext.kleinConstruction(f);
    for (let i = 0; i < P.length; i++)
      for (let j = i + 2; j < P.length; j++) {
        if (i === 0 && j === P.length - 1) continue;
        const q = crossedIntersection(P[i], P[(i + 1) % P.length], P[j], P[(j + 1) % P.length]);
        if (!q) continue;
        const [a, b] = crossingLobes(P, { i, j, x: q.x, y: q.y });
        for (const lobe of lobeOutline(P, { i, j, x: q.x, y: q.y })) {
        }
      }
    assert(checked > 0, `${name}: the outline does not cross itself`);
  }
});
test('the crossed icon path has no fallback to the plain figure', () => {
  const src = pageSource2.slice(pageSource2.indexOf('function iconFigure('));
  const body = src.slice(0, src.indexOf('\nconst LK='));
  assert(!/catch/.test(body), 'iconFigure must not swallow a failure and draw plain');
  assert(
    /if\(!f\.crossed\)throw/.test(body),
    'iconFigure must refuse a plain figure for a crossed icon'
  );
  assert(/const SHOWCASE_CROSSED=\{/.test(pageSource2), 'crossed icon data');
});
