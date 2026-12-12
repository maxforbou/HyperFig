// ==== END GROUP ACTION ====
// ==== COORDINATE GRIDS (pure, Node-testable) ====
const GRID = (() => {
  const C = H.C;
  function polar(center, r, n = 3, k = 6, start = 0) {
    const items = [];
    for (let j = 1; j <= n; j++)
      items.push({
        kind: 'circle',
        center,
        radius: j * r,
        euclidean: H.hyperbolicCircle(center, j * r),
      });
    for (let i = 0; i < k; i++) {
      const end = H.rotatePoint(C(Math.cos(start), Math.sin(start)), center, (i * 2 * Math.PI) / k);
      items.push({
        kind: 'geodesic',
        geo: H.geodesicFromPoints(center, end),
        angle: start + (i * 2 * Math.PI) / k,
      });
    }
    return { mode: 'polar', center, items };
  }
  function fermi(axis, h = 0.25, n = 2, s = 0.5, m = 2, base = null) {
    const foot = base || H.pointToGeodesic(C(), axis).foot,
      items = [];
    for (let j = -n; j <= n; j++) {
      const distance = j * h,
        hc = distance === 0 ? null : H.hypercycle(axis, Math.abs(distance));
      items.push(
        distance === 0
          ? { kind: 'geodesic', geo: axis, base: true }
          : { kind: 'hypercycle', distance, circle: hc.branches[distance > 0 ? 0 : 1] }
      );
    }
    const perp = H.geodesicFromPoints(
      H.canonical(axis).inv(C(0, 1)),
      H.canonical(axis).inv(C(0, -1))
    );
    for (let j = -m; j <= m; j++) {
      const tr = ISO.translation(axis, j * s);
      items.push({
        kind: 'geodesic',
        geo: {
          ...H.geodesicFromPoints(
            ISO.apply(tr, perp.endpoints[0]),
            ISO.apply(tr, perp.endpoints[1])
          ),
        },
        distance: j * s,
        point: ISO.apply(tr, foot),
        perpendicular: true,
      });
    }
    return { mode: 'fermi', axis, base: foot, items };
  }
  function horocyclic(xi, h = 0.3, n = 2, s = 0.5, m = 2, base = C()) {
    const chart = (z) => H.uhp(H.mul(H.conj(xi), z)),
      w0 = chart(base),
      level = Math.log(w0.y),
      items = [];
    for (let j = -n; j <= n; j++)
      items.push({
        kind: 'horocycle',
        level: level + j * h,
        horocycle: H.horocycleLevel(xi, level + j * h),
        base: j === 0,
      });
    for (let j = -m; j <= m; j++) {
      const at = H.mul(xi, H.fromUhp(C(w0.x + j * s * w0.y, w0.y)));
      items.push({
        kind: 'geodesic',
        geo: H.geodesicFromPoints(at, xi),
        distance: j * s,
        point: at,
        base: j === 0,
      });
    }
    return { mode: 'horocyclic', xi, base, level, items };
  }
  return { polar, fermi, horocyclic };
})();
// ==== END COORDINATE GRIDS ====
const TOOLS = [
  ['select', 'Select / Move', 'V'],
  ['point', 'Point', 'P'],
  ['geodesic', 'Geodesic', 'G'],
  ['segment', 'Segment', 'J'],
  ['ray', 'Ray', ''],
  ['bisector', 'Perpendicular bisector', 'B'],
  ['angleBisector', 'Angle bisector', ''],
  ['perpendicular', 'Drop perpendicular', 'E'],
  ['atDistance', 'Point at distance', 'D'],
  ['midpoint', 'Midpoint', ''],
  ['circle', 'Circle', 'C'],
  ['arc', 'Arc', 'A'],
  ['polygon', 'Polygon (vertices or regular)', 'Y'],
  ['hypercycle', 'Hypercycle', 'H'],
  ['horocycle', 'Horocycle', 'O'],
  ['commonPerp', 'Common perpendicular', 'X'],
  ['reflect', 'Reflect', 'F'],
  ['rotate', 'Rotate', ''],
  ['translate', 'Translate', 'S'],
  ['newIsometry', 'New isometry', ''],
  ['applyIsometry', 'Apply isometry', 'I'],
  ['measure', 'Measure', 'R'],
  ['tessellation', '{P,Q} tessellation', ''],
  ['triangleTiling', '(p,q,r) triangle tiling', ''],
  ['generalizedTriangle', 'Generalized triangle', ''],
  ['coordinateGrid', 'Coordinate grid', 'N'],
  ['fundamental', 'Group action', ''],
  ['text', 'Text', 'T'],
  ['label', 'Label', 'L'],
  ['delete', 'Delete', 'Del'],
];
/* BEGIN GENERATED HYPERBOLIC ICONS */
const GENERATED_ICONS={
 select:"<path class=\"sf\" d=\"M4 1.8L4 13.4L6.9 10.6L8.9 14.6L10.9 13.7L8.9 9.8L12.8 9.8Z\" fill-opacity=\".15\"/><path class=\"st\" d=\"M4 1.8L4 13.4L6.9 10.6L8.9 14.6L10.9 13.7L8.9 9.8L12.8 9.8Z\"/>",
 point:"<circle class=\"sf result\" cx=\"8\" cy=\"8\" r=\"2.3\"/><path class=\"st thin\" d=\"M8 2.5V4.3M8 11.7V13.5M2.5 8H4.3M11.7 8H13.5\"/>",
 atDistance:"<path class=\"st thin\" d=\"M1.5 11.5Q8 9.2 14.5 11.5\"/><circle class=\"sf\" cx=\"3.2\" cy=\"10.9\" r=\"1.15\"/><circle class=\"sf result\" cx=\"12.8\" cy=\"10.9\" r=\"1.5\"/><path class=\"st thin\" d=\"M3.2 4.6V8.4M12.8 4.6V8.4\"/><path class=\"st result\" d=\"M3.6 6.5H12.4\"/><path class=\"st result\" d=\"M5.2 5.42L3.4 6.5L5.2 7.58\"/><path class=\"st result\" d=\"M10.8 7.58L12.6 6.5L10.8 5.42\"/>",
 geodesic:"<path class=\"st thin\" d=\"M8 1A7 7 0 1 1 7.99 1\"/><path class=\"st result\" d=\"M1.42 10.39A39.7 39.7 0 0 0 13.36 3.5\"/><circle class=\"sf\" cx=\"5.62\" cy=\"8.59\" r=\"1.15\"/><circle class=\"sf\" cx=\"9.7\" cy=\"6.23\" r=\"1.15\"/>",
 segment:"<path class=\"st result\" d=\"M3.2 12.2A13 13 0 0 1 12.8 4.6\"/><circle class=\"sf\" cx=\"3.2\" cy=\"12.2\" r=\"1.15\"/><circle class=\"sf\" cx=\"12.8\" cy=\"4.6\" r=\"1.15\"/>",
 ray:"<path class=\"st thin\" d=\"M14.78 7.51A13 13 0 0 0 8.49 1.22\"/><path class=\"st result\" d=\"M3 13L12.19 3.81\"/><circle class=\"sf\" cx=\"3\" cy=\"13\" r=\"1.15\"/><circle class=\"sf\" cx=\"7.6\" cy=\"8.4\" r=\"1.15\"/>",
 midpoint:"<path class=\"st\" d=\"M2.4 8.57A14 14 0 0 1 13.6 8.57\"/><circle class=\"sf\" cx=\"2.4\" cy=\"8.57\" r=\"1.15\"/><circle class=\"sf\" cx=\"13.6\" cy=\"8.57\" r=\"1.15\"/><path class=\"st thin\" d=\"M5.33 8.63L4.95 6.77M10.67 8.63L11.05 6.77\"/><circle class=\"sf result\" cx=\"8\" cy=\"7.4\" r=\"1.45\"/>",
 bisector:"<path class=\"st\" d=\"M2.3 10.66A14 14 0 0 1 13.7 10.66\"/><circle class=\"sf\" cx=\"2.3\" cy=\"10.66\" r=\"1.15\"/><circle class=\"sf\" cx=\"13.7\" cy=\"10.66\" r=\"1.15\"/><path class=\"st thin\" d=\"M5.28 10.69L4.89 8.83M10.72 10.69L11.11 8.83\"/><path class=\"st result\" d=\"M8 1.4V14.6\"/><path class=\"st thin\" d=\"M8 7.85H9.6V9.45\"/>",
 angleBisector:"<path class=\"st\" d=\"M2.5 13.1L14.4 13.1M2.5 13.1L9.66 2.37\"/><path class=\"st result\" d=\"M2.5 13.1L13.61 7.15\"/><path class=\"st thin\" d=\"M8.1 13.1A5.6 5.6 0 0 0 7.44 10.46M7.44 10.46A5.6 5.6 0 0 0 5.61 8.44M7.06 11.96L8.8 11.52M5.98 9.94L7.31 8.73\"/><circle class=\"sf\" cx=\"2.5\" cy=\"13.1\" r=\"1.15\"/>",
 perpendicular:"<path class=\"st\" d=\"M1.5 13A20 20 0 0 1 14.5 13\"/><path class=\"st result\" d=\"M8 3V11.4\"/><path class=\"st thin\" d=\"M8 9.4H10V11.3\"/><circle class=\"sf\" cx=\"8\" cy=\"3\" r=\"1.15\"/><circle class=\"sf result\" cx=\"8\" cy=\"11.4\" r=\"1.1\"/>",
 commonPerp:"<path class=\"st\" d=\"M2.2 1.8A9 9 0 0 1 2.2 14.2\"/><path class=\"st\" d=\"M13.8 1.8A9 9 0 0 0 13.8 14.2\"/><path class=\"st result\" d=\"M4.4 8H11.6\"/><path class=\"st thin\" d=\"M4.25 6.2H6.2V8\"/><path class=\"st thin\" d=\"M11.75 6.2H9.8V8\"/>",
 arc:"<path class=\"st result\" d=\"M3.76 12.24A6 6 0 1 1 12.24 12.24\"/><circle class=\"sf\" cx=\"3.76\" cy=\"12.24\" r=\"1.15\"/><circle class=\"sf\" cx=\"12.24\" cy=\"12.24\" r=\"1.15\"/>",
 circle:"<path class=\"st result\" d=\"M8 1.8A6.2 6.2 0 1 1 7.99 1.8\"/><path class=\"st thin\" d=\"M8 8L12.4 3.6\"/><circle class=\"sf\" cx=\"8\" cy=\"8\" r=\"1.2\"/><circle class=\"sf\" cx=\"12.4\" cy=\"3.6\" r=\"1.1\"/>",
 hypercycle:"<path class=\"st thin\" d=\"M8 1.2A6.8 6.8 0 1 1 7.99 1.2\"/><path class=\"st\" d=\"M1.2 8H14.8\"/><path class=\"st result\" d=\"M1.2 8A8.16 8.16 0 0 1 14.8 8\"/><path class=\"st thin\" d=\"M8 8V4.4\" style=\"stroke-dasharray:1.6 1.6\"/><path class=\"st thin\" d=\"M8 6.5H9.5V8\"/>",
 horocycle:"<path class=\"st thin\" d=\"M1.2 13.6H14.8\"/><path class=\"st result\" d=\"M8 13.6A5.9 5.9 0 1 1 8.01 13.6\"/><circle class=\"sf\" cx=\"8\" cy=\"13.6\" r=\"1.2\"/>",
 polygon:"<path class=\"sf result\" d=\"M8 2.7A22.17 22.17 0 0 1 2.39 6.78A22.17 22.17 0 0 1 4.53 13.37A22.17 22.17 0 0 1 11.47 13.37A22.17 22.17 0 0 1 13.61 6.78A22.17 22.17 0 0 1 8 2.7Z\" fill-opacity=\".22\"/><path class=\"st result\" d=\"M8 2.7A22.17 22.17 0 0 1 2.39 6.78A22.17 22.17 0 0 1 4.53 13.37A22.17 22.17 0 0 1 11.47 13.37A22.17 22.17 0 0 1 13.61 6.78A22.17 22.17 0 0 1 8 2.7Z\"/><circle class=\"sf\" cx=\"8\" cy=\"2.7\" r=\"1.05\"/><circle class=\"sf\" cx=\"2.39\" cy=\"6.78\" r=\"1.05\"/><circle class=\"sf\" cx=\"4.53\" cy=\"13.37\" r=\"1.05\"/><circle class=\"sf\" cx=\"11.47\" cy=\"13.37\" r=\"1.05\"/><circle class=\"sf\" cx=\"13.61\" cy=\"6.78\" r=\"1.05\"/>",
 tessellation:"<path class=\"st thin\" d=\"M8 1A7 7 0 1 1 7.99 1\"/><path class=\"st result\" d=\"M8 4.84A11.87 11.87 0 0 1 5 7.02A11.87 11.87 0 0 1 6.14 10.56A11.87 11.87 0 0 1 9.86 10.56A11.87 11.87 0 0 1 11 7.02A11.87 11.87 0 0 1 8 4.84Z\"/><path class=\"st result\" d=\"M8 4.84A11.87 11.87 0 0 1 5 7.02A11.87 11.87 0 0 0 3.42 4.67A2.8 2.8 0 0 0 4.36 2.98A2.8 2.8 0 0 0 6.25 2.61A11.87 11.87 0 0 0 8 4.84Z\"/><path class=\"st result\" d=\"M2.33 8A11.87 11.87 0 0 0 5 7.02A11.87 11.87 0 0 1 6.14 10.56A11.87 11.87 0 0 0 3.42 11.33A2.8 2.8 0 0 0 2.1 9.92A2.8 2.8 0 0 0 2.33 8Z\"/><path class=\"st result\" d=\"M8 14.2A2.8 2.8 0 0 0 6.25 13.39A11.87 11.87 0 0 0 6.14 10.56A11.87 11.87 0 0 1 9.86 10.56A11.87 11.87 0 0 0 9.75 13.39A2.8 2.8 0 0 0 8 14.2Z\"/><path class=\"st result\" d=\"M13.67 8A2.8 2.8 0 0 0 13.9 9.92A2.8 2.8 0 0 0 12.58 11.33A11.87 11.87 0 0 0 9.86 10.56A11.87 11.87 0 0 1 11 7.02A11.87 11.87 0 0 0 13.67 8Z\"/><path class=\"st result\" d=\"M8 4.84A11.87 11.87 0 0 0 9.75 2.61A2.8 2.8 0 0 0 11.64 2.98A2.8 2.8 0 0 0 12.58 4.67A11.87 11.87 0 0 0 11 7.02A11.87 11.87 0 0 1 8 4.84Z\"/>",
 triangleTiling:"<path class=\"sf result\" d=\"M8 8L14.37 5.36A6.9 6.9 0 0 1 10.64 1.63L8 8Z\" fill-opacity=\".22\"/><path class=\"st result\" d=\"M8 8L14.37 5.36A6.9 6.9 0 0 1 10.64 1.63L8 8Z\"/><path class=\"st result\" d=\"M8 8L10.64 1.63A6.9 6.9 0 0 1 5.36 1.63L8 8Z\"/><path class=\"sf result\" d=\"M8 8L5.36 1.63A6.9 6.9 0 0 1 1.63 5.36L8 8Z\" fill-opacity=\".22\"/><path class=\"st result\" d=\"M8 8L5.36 1.63A6.9 6.9 0 0 1 1.63 5.36L8 8Z\"/><path class=\"st result\" d=\"M8 8L1.63 5.36A6.9 6.9 0 0 1 1.63 10.64L8 8Z\"/><path class=\"sf result\" d=\"M8 8L1.63 10.64A6.9 6.9 0 0 1 5.36 14.37L8 8Z\" fill-opacity=\".22\"/><path class=\"st result\" d=\"M8 8L1.63 10.64A6.9 6.9 0 0 1 5.36 14.37L8 8Z\"/><path class=\"st result\" d=\"M8 8L5.36 14.37A6.9 6.9 0 0 1 10.64 14.37L8 8Z\"/><path class=\"sf result\" d=\"M8 8L10.64 14.37A6.9 6.9 0 0 1 14.37 10.64L8 8Z\" fill-opacity=\".22\"/><path class=\"st result\" d=\"M8 8L10.64 14.37A6.9 6.9 0 0 1 14.37 10.64L8 8Z\"/><path class=\"st result\" d=\"M8 8L14.37 10.64A6.9 6.9 0 0 1 14.37 5.36L8 8Z\"/>",
 generalizedTriangle:"<path class=\"st\" d=\"M10.97 14.12A14.15 14.15 0 0 1 14.78 7.51\" style=\"stroke-dasharray:1.9 1.5\"/><path class=\"st result\" d=\"M14.78 7.51A11.97 11.97 0 0 1 11.82 2.37\"/><path class=\"st\" d=\"M11.82 2.37A14.15 14.15 0 0 1 4.18 2.37\" style=\"stroke-dasharray:1.9 1.5\"/><path class=\"st result\" d=\"M4.18 2.37A11.97 11.97 0 0 1 1.22 7.51\"/><path class=\"st\" d=\"M1.22 7.51A14.15 14.15 0 0 1 5.03 14.12\" style=\"stroke-dasharray:1.9 1.5\"/><path class=\"st result\" d=\"M5.03 14.12A11.97 11.97 0 0 1 10.97 14.12\"/>",
 coordinateGrid:"<path class=\"st result\" d=\"M8 4.6A3.4 3.4 0 1 1 7.99 4.6\"/><path class=\"st result\" d=\"M8 1.4A6.6 6.6 0 1 1 7.99 1.4\"/><path class=\"st thin\" d=\"M8 8L13.72 11.3\"/><path class=\"st thin\" d=\"M8 8L8 14.6\"/><path class=\"st thin\" d=\"M8 8L2.28 11.3\"/><path class=\"st thin\" d=\"M8 8L2.28 4.7\"/><path class=\"st thin\" d=\"M8 8L8 1.4\"/><path class=\"st thin\" d=\"M8 8L13.72 4.7\"/><circle class=\"sf\" cx=\"8\" cy=\"8\" r=\"1.1\"/>",
 fundamental:"<path class=\"sf result\" d=\"M12.28 3.72A11.18 11.18 0 0 1 3.72 3.72A11.18 11.18 0 0 1 3.72 12.28A11.18 11.18 0 0 1 12.28 12.28A11.18 11.18 0 0 1 12.28 3.72Z\" fill-opacity=\".22\"/><path class=\"st result\" d=\"M12.28 3.72A11.18 11.18 0 0 1 3.72 3.72A11.18 11.18 0 0 1 3.72 12.28A11.18 11.18 0 0 1 12.28 12.28A11.18 11.18 0 0 1 12.28 3.72Z\"/><path class=\"st\" d=\"M6.9 5.83L9 4.57L6.9 3.31\"/><path class=\"st\" d=\"M5.83 10L4.57 7.9L3.31 10\"/><path class=\"st\" d=\"M5.83 8.2L4.57 6.1L3.31 8.2\"/><path class=\"st\" d=\"M6.9 12.69L9 11.43L6.9 10.17\"/><path class=\"st\" d=\"M12.69 10L11.43 7.9L10.17 10\"/><path class=\"st\" d=\"M12.69 8.2L11.43 6.1L10.17 8.2\"/>",
 reflect:"<path class=\"st\" d=\"M8 1.5V14.5\" style=\"stroke-dasharray:1.6 1.6\"/><path class=\"st\" d=\"M2 12.5L6 12.5L6 4.5Z\"/><path class=\"sf result\" d=\"M14 12.5L10 12.5L10 4.5Z\" fill-opacity=\".22\"/><path class=\"st result\" d=\"M14 12.5L10 12.5L10 4.5Z\"/>",
 rotate:"<circle class=\"sf\" cx=\"8\" cy=\"8.6\" r=\"1.1\"/><path class=\"st result\" d=\"M12.42 11.7A5.4 5.4 0 1 0 3.58 11.7\"/><path class=\"st result\" d=\"M1.23 10.65L3.58 11.7L3.4 9.14\"/>",
 translate:"<path class=\"st thin\" d=\"M1.3 14Q8 12.4 14.7 14\" style=\"stroke-dasharray:1.6 1.6\"/><path class=\"st\" d=\"M1.2 11.2L5.2 11.2L1.2 4.2Z\"/><path class=\"sf result\" d=\"M10.8 11.2L14.8 11.2L10.8 4.2Z\" fill-opacity=\".22\"/><path class=\"st result\" d=\"M10.8 11.2L14.8 11.2L10.8 4.2Z\"/><path class=\"st result\" d=\"M4.6 3.2Q7.2 2.3 9.6 3.2\"/><path class=\"st result\" d=\"M7.73 3.8L9.9 3.35L8.48 1.65\"/>",
 newIsometry:"<text class=\"sf\" x=\"6.0\" y=\"13.0\" font-size=\"5.6\" font-family=\"Georgia,Times New Roman,serif\" font-style=\"italic\" font-weight=\"bold\" text-anchor=\"middle\">iso</text><path class=\"st result\" d=\"M12 1.8V7.2M9.3 4.5H14.7\"/>",
 applyIsometry:"<text class=\"sf\" x=\"8\" y=\"11.3\" font-size=\"7.6\" font-family=\"Georgia,Times New Roman,serif\" font-style=\"italic\" font-weight=\"bold\" text-anchor=\"middle\">iso</text>",
 measure:"<path class=\"st\" d=\"M2.6 10.2L10.2 2.6L13.4 5.8L5.8 13.4Z\"/><path class=\"st thin\" d=\"M5.3 7.5L6.7 8.9M7 5.8L8 6.8M8.7 4.1L10.1 5.5\"/>",
 text:"<text class=\"sf\" x=\"8\" y=\"12.2\" font-size=\"10.5\" font-family=\"Georgia,Times New Roman,serif\" font-style=\"italic\" font-weight=\"bold\" text-anchor=\"middle\">A</text>",
 label:"<circle class=\"sf\" cx=\"4\" cy=\"12\" r=\"1.15\"/><text class=\"sf result\" x=\"10.4\" y=\"10.2\" font-size=\"8.6\" font-family=\"Georgia,Times New Roman,serif\" font-style=\"italic\" font-weight=\"bold\" text-anchor=\"middle\">A</text>",
 delete:"<path class=\"st\" d=\"M2.6 4H13.4M6 4V2.4H10V4M4 4L4.9 14.2H11.1L12 4M6.6 6.6V11.8M9.4 6.6V11.8\"/>"
};
/* END GENERATED HYPERBOLIC ICONS */
const ICONS = { ...GENERATED_ICONS };
function updateSnapButton() {
  const b = $('snapToggle');
  if (!b) return;
  const unsnapped = !state.snap;
  b.classList.toggle('active', unsnapped);
  b.setAttribute('aria-pressed', String(unsnapped));
  b.setAttribute('aria-checked', String(unsnapped));
}
function toggleSnap() {
  state.snap = !state.snap;
  hoverCandidate = null;
  snapPreview = null;
  snapAttachments = [];
  updateSnapButton();
  if (state.snap && lastPointer) updatePickerHover(lastPointer);
  else schedule();
}
function buildSnapToolControl(grid) {
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'snapToggle';
  b.className = 'tool';
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-label', 'Unsnap');
  b.setAttribute('aria-checked', 'false');
  b.dataset.tip = 'Unsnap';
  b.dataset.description = 'Turn snapping off independently of the selected construction tool';
  b.innerHTML =
    '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><!-- GENERATED BUTTON ICON snapToggle --><path class="st" d="M2.2 12.8L13.8 3.2"/><path class="st thin" d="M4.2 3.4L8 8" style="stroke-dasharray:1.6 1.6"/><circle class="sf result" cx="4.2" cy="3.4" r="1.3"/><!-- END GENERATED BUTTON ICON snapToggle --></svg>';
  grid.appendChild(b);
  updateSnapButton();
}
let movePlaneActive = false;
function syncMovePlaneButton() {
  const button = $('movePlaneBtn');
  if (button) {
    button.setAttribute('aria-pressed', String(movePlaneActive));
    button.classList.toggle('active', movePlaneActive);
  }
  const canvas = $('canvas');
  if (canvas) {
    if (movePlaneActive) canvas.style.cursor = drag?.kind === 'recentre' ? 'grabbing' : 'grab';
    else canvas.style.removeProperty('cursor');
  }
}
function setMovePlane(on) {
  movePlaneActive = !!on;
  syncMovePlaneButton();
  if (movePlaneActive)
    passiveMessage(
      'Move plane is on. Drag to move the plane; Shift+drag rotates. Click Move plane, press Escape, or choose a tool to leave.'
    );
}
function buildViewToolGroup(section, grid) {
  section.id = 'groupView';
  section.classList.add('view-tools');
  grid.insertAdjacentHTML(
    'beforeend',
    '   <button class="tool" id="fitBtn" data-tip="Zoom to fit" data-description="Fit the model and figure in the canvas" data-shortcut="Ctrl+0" aria-label="Zoom to fit (Ctrl+0)"><svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><!-- GENERATED BUTTON ICON fitBtn --><path class=\"st\" d=\"M2.4 6V2.4H6M10 2.4h3.6V6M13.6 10v3.6H10M6 13.6H2.4V10\"/><circle class=\"st thin\" cx=\"8\" cy=\"8\" r=\"2.6\"/><!-- END GENERATED BUTTON ICON fitBtn --></svg></button>'
  );
  const move = document.createElement('button');
  move.type = 'button';
  move.className = 'tool';
  move.id = 'movePlaneBtn';
  move.dataset.tip =
    'Move plane: drag to move the hyperbolic plane; Shift+drag rotates (also Alt+drag with any tool)';
  move.setAttribute('aria-label', move.dataset.tip);
  move.setAttribute('aria-pressed', 'false');
  move.innerHTML =
    '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><!-- GENERATED BUTTON ICON movePlaneBtn --><path class="st" d="M4.5 9.6V4.4A1.1 1.1 0 0 1 6.7 4.4V7.6V2.9A1.1 1.1 0 0 1 9 2.9V7.6V3.3A1.1 1.1 0 0 1 11.3 3.3V7.6V4.9A1.1 1.1 0 0 1 13.6 4.9V9.6C13.6 12.2 12.2 14.6 9.6 14.6H8.1C6.6 14.6 5.6 13.9 4.8 12.8L2.7 10C2.1 9.2 3.1 8.2 3.9 8.8L4.5 9.6"/><path class="st thin" d="M7.9 7.6V9.8M10.2 7.6V9.8"/><!-- END GENERATED BUTTON ICON movePlaneBtn --></svg>';
  grid.appendChild(move);
  const centre = document.createElement('button');
  centre.type = 'button';
  centre.className = 'tool';
  centre.id = 'centreSelectionBtn';
  centre.dataset.tip = 'Centre on selection';
  centre.dataset.description = 'Centre on selection (or Alt+drag the plane)';
  centre.setAttribute('aria-label', 'Centre on selection');
  centre.innerHTML =
    '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><!-- GENERATED BUTTON ICON centreSelectionBtn --><path class="st thin" d="M8 1.7A6.3 6.3 0 1 1 7.99 1.7"/><path class="st thin" d="M7.1 8H8.9M8 7.1V8.9"/><path class="st result" d="M11.4 4.6L8.71 7.29"/><path class="st result" d="M9.19 5.37L8.71 7.29L10.63 6.81"/><circle class="sf" cx="11.4" cy="4.6" r="1.25"/><!-- END GENERATED BUTTON ICON centreSelectionBtn --></svg>';
  grid.appendChild(centre);
  for (const [id, label, tip] of [
    ['zoomInBtn', '+', 'Zoom in'],
    ['zoomOutBtn', '−', 'Zoom out'],
  ]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tool';
    button.id = id;
    button.textContent = label;
    button.dataset.tip = tip;
    button.dataset.description = tip + ' about the canvas centre';
    button.setAttribute('aria-label', tip);
    grid.appendChild(button);
  }
  grid.insertAdjacentHTML(
    'beforeend',
    '   <button class="tool" id="themeBtn" data-tip="Dark mode" data-description="Switch between light and dark colours" data-shortcut="" aria-label="Dark mode" aria-pressed="false"><svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><!-- GENERATED BUTTON ICON themeBtn --><path class=\"st\" d=\"M13.2 10.1A5.6 5.6 0 0 1 5.9 2.8a5.6 5.6 0 1 0 7.3 7.3z\"/><!-- END GENERATED BUTTON ICON themeBtn --></svg></button>'
  );
}
function buildHeaderViewControls() {
  const section = document.createElement('section'),
    grid = document.createElement('div');
  grid.className = 'iconbar view-tools';
  grid.id = 'topViewGroup';
  grid.setAttribute('aria-label', 'View');
  buildViewToolGroup(section, grid);
  $('modelSwitch').insertAdjacentElement('afterend', grid);
}
let sideCollapsed = false;
try {
  sideCollapsed = localStorage.getItem('hyperfig.sideCollapsed') === 'true';
} catch (e) {}
function setSideCollapsed(collapsed) {
  sideCollapsed = !!collapsed;
  try {
    localStorage.setItem('hyperfig.sideCollapsed', String(sideCollapsed));
  } catch (e) {}
  $('app').dataset.sideCollapsed = String(sideCollapsed);
  const button = $('sideCollapse');
  button.setAttribute('aria-expanded', String(!sideCollapsed));
  button.dataset.tip = sideCollapsed ? 'Show right panel' : 'Hide right panel';
  button.setAttribute('aria-label', button.dataset.tip);
  button.textContent = sideCollapsed ? '«' : '»';
  const tip = $('toolTip');
  if (tip.style.display === 'block' && button.getAttribute('aria-describedby') === 'toolTip')
    tip.innerHTML = tooltipMarkup(button.dataset.tip, '', button.dataset.description);
  maintainFit();
  schedule();
}
const TOOL_GROUPS = [
  ['Select', ['select']],
  ['Points', ['point', 'atDistance', 'midpoint']],
  [
    'Lines',
    [
      'geodesic',
      'segment',
      'ray',
      'bisector',
      'angleBisector',
      'perpendicular',
      'commonPerp',
      'arc',
    ],
  ],
  ['Curves', ['circle', 'hypercycle', 'horocycle']],
  [
    'Shapes',
    [
      'polygon',
      'generalizedTriangle',
      'tessellation',
      'triangleTiling',
      'fundamental',
      'coordinateGrid',
    ],
  ],
  ['Transform', ['reflect', 'rotate', 'translate', 'newIsometry', 'applyIsometry']],
  ['Edit', ['text', 'label', 'measure', 'delete']],
];
const SHORTCUTS = Object.fromEntries(TOOLS.filter((t) => t[2]).map((t) => [t[0], t[2]]));
const HINTS = {
  select:
    'Click or drag a selection rectangle. Space+drag/middle-drag pans; wheel scrolls; Ctrl+wheel zooms. Home recentres.',
  point:
    'Click to place a point. Select it to edit exact x/y formulas. Click the boundary for an ideal point.',
  geodesic: 'Choose two points (blank clicks create them).',
  segment: 'Choose two endpoints (blank clicks create them). Only that geodesic segment is drawn.',
  ray: 'Two points: start point, then direction point. Or enter an exact CCW angle, choose the origin, then choose a geodesic or ray.',
  midpoint: 'Choose two points, or one segment. Ideal endpoints have no midpoint.',
  bisector: 'Choose two points.',
  angleBisector: 'Choose a point on one ray, the vertex, then a point on the other ray.',
  perpendicular: 'Choose a point, then a geodesic.',
  atDistance:
    'Choose origin point, then geodesic. Enter the exact distance above before finishing.',
  circle:
    'Centre-radius: choose centre then radius point; an exact quantity overrides the second radius. Through-3 mode: choose three points.',
  arc: 'Choose a curve, then two points on/near it.',
  polygon:
    'Choose Vertices or Regular. Vertices are clicked in order; Regular supports centre-first and centre-and-angle construction.',
  hypercycle:
    'Choose a base geodesic. With an exact quantity it finishes there; otherwise choose a point to set distance.',
  horocycle: 'Choose an ideal point; then a point, or enter a Busemann level above.',
  commonPerp:
    'Shortest segment between two ultraparallel geodesics; intersecting/asymptotic cases are reported explicitly.',
  reflect: 'Choose an object, then the mirror geodesic.',
  rotate:
    'Choose an object, then the centre point; use exact quantity for the angle in radians, or append deg / °.',
  translate: 'Choose an object, then a geodesic; use exact quantity for the translation distance.',
  measure: 'Choose length, angle, area, point–geodesic or geodesic–geodesic in Tool options.',
  tessellation: 'Set P, Q and Layers above, then click to create a vertex-corona regular tiling.',
  generalizedTriangle:
    'Enter the pattern and three data, Solve, then click to place the generalized triangle.',
  triangleTiling:
    'Set p, q, r in any order—r selects the polygon family—plus Layers, colouring and Draw, then click to tile.',
  text: 'Click anywhere to place text; $...$ for formulas; Enter to finish.',
  fundamental:
    'Choose Known surface, Glue my own polygon, Reflection {P,Q} or Reflection (p,q,r). Use the Group tab for layers, systoles, wrapping and orbits.',
  label: 'Choose an object and enter a LaTeX-ish label.',
  delete: 'Choose an object; its dependents are deleted too.',
};
HINTS.regularPolygon =
  'Choose centre and first vertex, or centre and interior angle. Set Sides and, in angle mode, an angle from 0 up to the Euclidean bound. Place at centre uses circumradius 1 in first-vertex mode.';
HINTS.coordinateGrid =
  'Choose polar, Fermi or horocyclic spacing and construct a linked, exactly spaced coordinate grid.';
HINTS.newIsometry =
  'Build and save a reflection, rotation, translation, glide, parabolic map, pair map, composition, inverse or matrix.';
HINTS.select =
  'Click or drag a selection rectangle. Alt+drag empty space moves the plane; Alt+Shift+drag rotates. Or toggle View → Move plane. Space+drag/middle-drag pans; Ctrl+wheel zooms.';
HINTS.applyIsometry =
  'Choose a saved isometry, then Copy linked images or Move free objects. With no selection, click objects one by one.';
