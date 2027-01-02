let atDistanceChoice = null,
  directionGhostHost = null;
function clearAtDistanceChoice() {
  atDistanceChoice = null;
  if (directionGhostHost) directionGhostHost.remove();
  directionGhostHost = null;
}
function atDistanceCandidate(choice, sign) {
  const origin = resolve(choice.originId)?.point,
    carrier = resolve(choice.geodesicId),
    geo = carrier?.geo;
  if (!origin || !geo) return null;
  const frame = H.canonical(carrier.directedGeo || geo),
    foot = H.pointToGeodesic(origin, geo).foot,
    x = frame.phi(foot).x,
    distance = val(choice.expr) * sign,
    t = Math.tanh(H.artanh(x) + distance / 2);
  return frame.inv(H.C(t, 0));
}
function commitAtDistanceChoice(sign, event) {
  const choice = atDistanceChoice;
  if (!choice || (event && event.timeStamp <= choice.openedAt)) return null;
  const distance = val(choice.expr) * sign,
    signExpr = distance === val(choice.expr) ? choice.expr : H.Op('*', H.R(-1), choice.expr),
    originId = choice.originId,
    geodesicId = choice.geodesicId;
  clearAtDistanceChoice();
  steps = [];
  return addObject('point', {
    parents: [originId, geodesicId],
    mode: 'atDistance',
    distance: signExpr,
    style: 'accent',
  });
}
function selectAtDistanceGhost(sign, focus = false) {
  if (!atDistanceChoice || !directionGhostHost) return;
  atDistanceChoice.sign = sign;
  for (const ghost of directionGhostHost.querySelectorAll('.direction-ghost')) {
    const active = Number(ghost.dataset.sign) === sign;
    ghost.classList.toggle('active', active);
    if (active && focus) ghost.querySelector('.direction-ghost-label').focus();
  }
}
function atDistanceDirectionNames(originId, geodesicId) {
  const origin = resolve(originId)?.point,
    carrier = resolve(geodesicId),
    geo = carrier?.geo;
  if (!origin || !geo) return { 1: null, '-1': null };
  const frame = H.canonical(carrier.directedGeo || geo),
    originX = frame.phi(H.pointToGeodesic(origin, geo).foot).x,
    names = { 1: null, '-1': null };
  for (const o of state.objects) {
    if (o.type !== 'point' || !o.visible || !layerOK(o) || !String(o.label || '').trim()) continue;
    const point = resolve(o.id)?.point;
    if (!point || H.pointToGeodesic(point, geo).distance > 1e-8) continue;
    const side = frame.phi(point).x - originX;
    for (const sign of [1, -1])
      if (side * sign > 1e-9) {
        const distance = H.dist(origin, point);
        if (!names[sign] || distance < names[sign].distance)
          names[sign] = { label: o.label, distance };
      }
  }
  return { 1: names[1]?.label || null, '-1': names[-1]?.label || null };
}
function atDistanceGhostText(choice, sign) {
  const name = choice.directionNames?.[sign];
  if (name) return 'Towards ' + name;
  return sign > 0 ? 'This way' : 'Other way';
}
function atDistanceDirectionInstruction(choice) {
  const named = choice.directionNames?.[1] || choice.directionNames?.[-1];
  return `Choose ${named ? 'the point ' : ''}${atDistanceGhostText(choice, 1)} or ${atDistanceGhostText(choice, -1)}; arrows switch, Enter applies, Escape cancels.`;
}
function atDistanceGhostArrow(choice, sign) {
  const carrier = resolve(choice.geodesicId),
    point = atDistanceCandidate(choice, sign);
  if (!carrier?.geo || !point) return null;
  // Canonical distance increases opposite to endpoint sampling, so align the tangent with atDistanceCandidate.
  const samples = H.sampleGeodesic(carrier.directedGeo || carrier.geo, 64).reverse();
  let index = 0,
    distance = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const current = H.dist(samples[i], point);
    if (current < distance) {
      distance = current;
      index = i;
    }
  }
  const a = toScreen(samples[Math.max(0, index - 1)]),
    b = toScreen(samples[Math.min(samples.length - 1, index + 1)]),
    angle = (Math.atan2(sign * (b.y - a.y), sign * (b.x - a.x)) * 180) / Math.PI,
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'direction-ghost-arrow');
  svg.setAttribute('viewBox', '-9 -5 18 10');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M-7 0H7M2-4L7 0 2 4');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.4');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  path.setAttribute('transform', `rotate(${angle})`);
  svg.appendChild(path);
  return svg;
}
function renderAtDistanceChoices() {
  if (directionGhostHost) directionGhostHost.remove();
  directionGhostHost = null;
  const choice = atDistanceChoice;
  if (!choice) return;
  const host = document.createElement('div'),
    labels = [],
    bounds = { w: $('canvasWrap').clientWidth, h: $('canvasWrap').clientHeight };
  host.className = 'direction-choices';
  host.dataset.directionGhosts = '1';
  host.setAttribute('role', 'group');
  host.setAttribute('aria-label', 'Point at distance direction');
  for (const sign of [1, -1]) {
    const point = atDistanceCandidate(choice, sign);
    if (!point) continue;
    const screen = toScreen(point);
    if (![screen.x, screen.y].every(Number.isFinite)) continue;
    const ghost = document.createElement('div'),
      dot = document.createElement('button'),
      label = document.createElement('button'),
      text = atDistanceGhostText(choice, sign);
    const centre = {
      x: Math.max(9, Math.min(screen.x, bounds.w - 9)),
      y: Math.max(9, Math.min(screen.y, bounds.h - 9)),
    };
    ghost.className = 'direction-ghost' + (choice.sign === sign ? ' active' : '');
    ghost.dataset.sign = String(sign);
    ghost.style.left = centre.x - 9 + 'px';
    ghost.style.top = centre.y - 9 + 'px';
    dot.type = label.type = 'button';
    dot.className = 'direction-ghost-point';
    label.className = 'direction-ghost-label';
    dot.dataset.directionChoice = label.dataset.directionChoice = String(sign);
    dot.setAttribute('aria-label', text);
    label.textContent = text;
    if (!choice.directionNames?.[sign]) {
      const arrow = atDistanceGhostArrow(choice, sign);
      if (arrow) label.appendChild(arrow);
    }
    dot.onclick = label.onclick = (event) => commitAtDistanceChoice(sign, event);
    ghost.append(dot, label);
    host.appendChild(ghost);
    labels.push({ label, centre });
  }
  directionGhostHost = host;
  $('canvasWrap').appendChild(host);
  for (const { label, centre } of labels) {
    const width = label.offsetWidth,
      height = label.offsetHeight,
      roomRight = centre.x + 9 + 5 + width <= bounds.w - 4,
      top = Math.max(2, Math.min(centre.y - height / 2, bounds.h - height - 2));
    label.classList.add(roomRight ? 'label-right' : 'label-left');
    label.style.top = top - (centre.y - 9) + 'px';
  }
}
function beginAtDistanceChoice(originId, geodesicId, expr, openedAt = 0) {
  const qName = objectById(objectById(geodesicId)?.parents[1])?.label || 'Q',
    directionNames = atDistanceDirectionNames(originId, geodesicId);
  atDistanceChoice = { originId, geodesicId, expr, qName, directionNames, sign: 1, openedAt };
  renderAtDistanceChoices();
  message(atDistanceDirectionInstruction(atDistanceChoice));
}
function atDistanceKeyEvent(e) {
  if (!atDistanceChoice) return false;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault();
    const sign = ['ArrowLeft', 'ArrowUp'].includes(e.key) ? 1 : -1;
    selectAtDistanceGhost(sign, true);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    commitAtDistanceChoice(atDistanceChoice.sign);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    clearAtDistanceChoice();
    steps = [];
    setTool('select');
    message('Point at distance cancelled.');
  } else return false;
  e.stopImmediatePropagation();
  return true;
}
function constructionClick(ev) {
  if (Dialogs.isOpen() || atDistanceChoice) return;
  const objectsBeforeAction = state.objects.length;
  // Do not base a pending preview on a stale hover position (or on a missing synthetic move event).
  lastPointer = pointerPos(ev);
  toolInstruction(nextToolInstruction());
  interactionMessage = false;
  if (suppressRecentreClick) {
    suppressRecentreClick = false;
    return;
  }
  const z = fromScreen(pointerPos(ev));
  if (state.view.model !== 'halfplane' && H.abs(z) > 1 + 12 / state.view.scale) return;
  let o, id, r;
  if (usingRegularPolygonTool()) {
    regularPolygonClick(ev, z);
    return;
  }
  if (shapePlacementEnabled()) {
    makeShapeAtCentre(z, ev);
    return;
  }
  if (trimSession) {
    const carrier = resolve(trimSession.sourceId)?.geo;
    if (carrier) {
      const foot = H.pointToGeodesic(z, carrier).foot;
      if (Number.isFinite(foot.x) && Number.isFinite(foot.y)) trimClick(ev, foot);
      else message('Choose a point on the selected curve.', true);
    }
    beginTrimClickProgress();
    schedule();
    return;
  }
  try {
    switch (tool === 'tiling' ? tilingMode : tool) {
      case 'point': {
        const p = ensurePoint(ev, z);
        selected = new Set([p]);
        break;
      }
      case 'geodesic':
      case 'segment':
      case 'bisector': {
        steps.push(ensurePoint(ev, z));
        if (steps.length === 2) {
          addObject(tool === 'segment' ? tool : 'geodesic', {
            parents: [...steps],
            mode: tool === 'bisector' ? 'bisector' : 'through',
          });
          steps = [];
        }
        break;
      }
      case 'ray': {
        if ($('quantity').value.trim()) {
          if (!steps.length) {
            steps.push(ensurePoint(ev, z));
            message('Choose the geodesic or ray for the counterclockwise base angle.');
          } else {
            o = requireType(ev, ['geodesic', 'ray'], true);
            if (!o) return message('Choose a geodesic or ray for the base angle.', true);
            const q = exactQuantity(0);
            addObject('ray', {
              parents: [steps[0], o.id],
              mode: 'angleFrom',
              angle: q.expr,
              direction: o.type === 'geodesic' ? rayOrientationFromClick(o.id, steps[0], z) : 1,
            });
            steps = [];
          }
        } else {
          steps.push(ensurePoint(ev, z));
          if (steps.length === 2) {
            addObject('ray', { parents: [...steps], mode: 'through' });
            steps = [];
          }
        }
        break;
      }
      case 'midpoint': {
        if (!steps.length) {
          o = requireType(ev, ['segment']);
          if (o) {
            addObject('point', { parents: [o.id], mode: 'midpoint', style: 'accent' });
            break;
          }
          steps.push(ensurePoint(ev, z));
          break;
        }
        steps.push(ensurePoint(ev, z));
        const pts = steps.map((id) => resolve(id)?.point);
        if (pts.some((p) => p && Math.abs(H.abs(p) - 1) < 1e-7)) {
          steps = [];
          message('No hyperbolic midpoint exists when either point is ideal.', true);
          break;
        }
        addObject('point', { parents: [...steps], mode: 'midpoint', style: 'accent' });
        steps = [];
        break;
      }
      case 'angleBisector': {
        steps.push(ensurePoint(ev, z));
        if (steps.length === 3) {
          addObject('geodesic', { parents: [...steps], mode: 'angleBisector' });
          steps = [];
        }
        break;
      }
      case 'perpendicular': {
        if (!steps.length) steps.push(ensurePoint(ev, z));
        else {
          o = requireType(ev, ['geodesic'], true);
          if (!o) return message('Choose a geodesic.', true);
          addObject('geodesic', {
            parents: [steps[0], o.id],
            mode: 'perpendicular',
            style: 'main',
          });
          steps = [];
        }
        break;
      }
      case 'atDistance': {
        if (!steps.length) steps.push(ensurePoint(ev, z));
        else {
          o = requireType(ev, ['geodesic'], true);
          if (!o) return message('Choose a geodesic.', true);
          const q = exactQuantity(1, { positive: true, label: 'Distance' });
          beginAtDistanceChoice(steps[0], o.id, q.expr, ev.timeStamp);
        }
        break;
      }
      case 'circle': {
        if ($('circleMode').value === 'three') {
          steps.push(ensurePoint(ev, z));
          if (steps.length === 3) {
            addObject('circle', { parents: [...steps], mode: 'three' });
            steps = [];
          }
        } else {
          if (!steps.length) {
            steps.push(ensurePoint(ev, z));
            if ($('quantity').value.trim()) {
              const q = exactQuantity(1, { positive: true, label: 'Circle radius' });
              addObject('circle', { parents: [steps[0]], mode: 'radius', radius: q.expr });
              steps = [];
            }
          } else {
            const b = ensurePoint(ev, z),
              center = resolve(steps[0]).point,
              p = resolve(b).point,
              q = exactQuantity(H.dist(center, p), {
                positive: true,
                label: 'Circle radius',
              });
            addObject('circle', { parents: [steps[0]], mode: 'radius', radius: q.expr });
            steps = [];
          }
        }
        break;
      }
      case 'arc': {
        if (!steps.length) {
          o = requireType(ev, ['geodesic', 'ray', 'circle', 'hypercycle', 'horocycle'], true);
          if (!o) return message('Choose a curve.', true);
          steps.push(o.id);
        } else {
          steps.push(ensurePoint(ev, z));
          if (steps.length === 3) {
            addObject('arc', { parents: [...steps] });
            steps = [];
          }
        }
        break;
      }
      case 'polygon': {
        break;
      } // the polygon tool takes its own clicks (see polygonClick)
      case 'hypercycle': {
        if (!steps.length) {
          o = requireType(ev, ['geodesic'], true);
          if (!o) return message('Choose a geodesic.', true);
          if ($('quantity').value.trim()) {
            const q = exactQuantity(1, { label: 'Hypercycle distance' });
            if (Math.abs(val(q.expr)) < 1e-12)
              return message('Hypercycle distance must be nonzero.', true);
            addObject('hypercycle', { parents: [o.id], distance: q.expr });
          } else steps.push(o.id);
        } else {
          const p = ensurePoint(ev, z);
          addObject('hypercycle', { parents: [steps[0], p] });
          steps = [];
        }
        break;
      }
      case 'horocycle': {
        if (!steps.length) {
          const p = ensurePoint(ev, z),
            point = resolve(p).point;
          if (Math.abs(H.abs(point) - 1) > 1e-5)
            return message('The first point must be ideal (on the boundary).', true);
          if ($('quantity').value.trim()) {
            const q = exactQuantity(0, { label: 'Busemann level' });
            addObject('horocycle', { parents: [p], level: q.expr });
          } else steps.push(p);
        } else {
          const p = ensurePoint(ev, z);
          addObject('horocycle', { parents: [steps[0], p] });
          steps = [];
        }
        break;
      }
      case 'commonPerp': {
        o = requireType(ev, ['geodesic'], true);
        if (!o) return message('Choose two geodesics.', true);
        steps.push(o.id);
        if (steps.length === 2) {
          const cp = addObject('commonPerp', { parents: [...steps] });
          steps = [];
          if (!cp) return;
          const rr = resolve(cp.id);
          if (rr.kind === 'error') message(rr.error, true);
          else
            message(
              rr.geodesic
                ? 'Common perpendicular; distance ' + fmt(rr.distance)
                : 'Distance 0 — no common perpendicular (' + (rr.cause || rr.kind) + ')'
            );
        }
        break;
      }
      case 'reflect':
      case 'rotate':
      case 'translate': {
        if (!steps.length) {
          id = targetId(ev) || pickAtScreenPoint(pointerPos(ev));
          if (!objectById(id)) return message('Choose an object.', true);
          steps.push(transformationTarget(id));
        } else if (tool === 'reflect' || tool === 'translate') {
          o = requireType(
            ev,
            ['geodesic'],
            true,
            tool === 'translate' ? lastTranslationAxisId : null
          );
          if (!o) return message('Choose a geodesic.', true);
          if (tool === 'reflect') applyDirectSelection(steps, 'reflect', o.id);
          else {
            const q = exactQuantity(1);
            lastTranslationAxisId = o.id;
            applyDirectSelection(steps, 'translate', o.id, { distance: q.expr });
          }
          steps = [];
        } else {
          const p = ensurePoint(ev, z),
            q = exactQuantity(Math.PI / 3);
          applyDirectSelection(steps, 'rotate', p, { angle: q.expr });
          steps = [];
        }
        break;
      }
      case 'newIsometry': {
        isometryCreatorClick(ev);
        break;
      }
      case 'applyIsometry': {
        id = pickAtScreenPoint(pointerPos(ev));
        if (!objectById(id) || objectById(id).type === 'isometry')
          return message('Choose a drawable object.', true);
        applySavedIsometry(isoApplyId, [transformationTarget(id)], true);
        selected = new Set();
        renderIsometryApplyChoices();
        break;
      }
      case 'measure': {
        measureClick(ev);
        break;
      }
      case 'tessellation': {
        const p = tilingInputExpr('tessP'),
          q = tilingInputExpr('tessQ'),
          layers = tilingInputExpr('tessLayers');
        const extent = $('tessExtent').value,
          radius = H.parseExpr($('tessRadius').value);
        try {
          const t = cachedRegularTiling(
            tilingInputNumber('tessP'),
            tilingInputNumber('tessQ'),
            tilingInputNumber('tessLayers'),
            extent,
            tilingModeInputNumber('tess')
          );
          addObject('tessellation', { parents: [], p, q, layers, extent, radius });
          message(
            t.polygons.length.toLocaleString() +
              ' polygons in ' +
              tilingInputNumber('tessLayers') +
              ' vertex coronas.'
          );
        } catch (e) {
          message(e.message, true);
        }
        break;
      }
      case 'triangleTiling': {
        const [p, q, r] = [$('triP').value, $('triQ').value, $('triR').value].map((x) =>
            H.parseExpr(x)
          ),
          layers = H.parseExpr($('triLayers').value);
        try {
          const t = triangleTilingFromInputs();
          addObject('triangleTiling', {
            parents: [],
            p,
            q,
            r,
            layers,
            extent: $('triExtent').value,
            radius: H.parseExpr($('triRadius').value),
            colouring: $('triColour').value,
            draw: $('triDraw').value,
            shadeABC: $('triSwap').checked,
          });
          message(
            t.triangles.length.toLocaleString() +
              ' triangles · ' +
              t.polygons.length.toLocaleString() +
              ' r-polygons.'
          );
        } catch (e) {
          message(e.message, true);
        }
        break;
      }
      case 'coordinateGrid': {
        const mode = $('gridMode').value;
        if (mode === 'polar') {
          addCoordinateGrid(mode, [ensurePoint(ev, z)]);
        } else if (mode === 'fermi') {
          o = requireType(ev, ['geodesic']);
          if (o && steps.length === 1 && steps[0] === o.id) {
            addCoordinateGrid(mode, [o.id]);
          } else {
            if (!steps.length) {
              if (!o) return message('Fermi grid: choose an axis geodesic first.', true);
              steps.push(o.id);
              message(
                'Choose a base point on the axis, or click it again for the foot from the disk centre.'
              );
            } else {
              addCoordinateGrid(mode, [steps[0], ensurePoint(ev, z)]);
            }
          }
        } else {
          if (!steps.length) {
            const picked = objectById(targetId(ev) || pickAtScreenPoint(pointerPos(ev))),
              p =
                picked?.type === 'point' && picked.ideal
                  ? picked.id
                  : Math.abs(H.abs(z) - 1) < 12 / state.view.scale
                    ? // This tool requires an ideal input. A coincident grid/curve snap is not
                      // a finite on-object substitute for the boundary point the user chose.
                      constructPoint(H.unit(z), true, true, true).id
                    : ensurePoint(ev, z);
            if (Math.abs(H.abs(resolve(p).point) - 1) > 1e-5) {
              steps = [];
              return message('Horocyclic grid: the ideal point must be on the boundary.', true);
            }
            steps.push(p);
            message(
              'Click a point for the base horocycle, or click the ideal point again for the horocycle through the centre.'
            );
          } else {
            const base = ensurePoint(ev, z),
              basePoint = resolve(base).point;
            if (base !== steps[0] && Math.abs(H.abs(basePoint) - 1) < 1e-5) {
              steps = [];
              message(
                'The base horocycle must pass through a finite point, not another ideal point.',
                true
              );
              break;
            }
            addCoordinateGrid(mode, base === steps[0] ? [steps[0]] : [steps[0], base]);
          }
        }
        break;
      }
      case 'generalizedTriangle': {
        try {
          const state = gtriToolState();
          if (!state.pendingPlacement) gtriSolveTool();
          else
            gtriPlace(
              { ...gtriRead($('gtVariant').value, 'gtQ'), solutionIndex: state.solutionIndex },
              gtriPlacementCursor || z
            );
        } catch (e) {
          message(e.message, true);
        }
        break;
      }
      case 'fundamental': {
        const opts = domainOptionValues();
        if (opts.preset !== 'custom') {
          const made = addObject('fundamental', fundamentalPropsFromOptions(opts));
          if (!made) break;
          const r = resolve(made.id);
          message(r.validation?.text || 'Domain placed.');
          break;
        }
        o = requireType(ev, ['polygon'], true);
        const hit = objectById(targetId(ev));
        if (!o && hit?.type === 'fundamental') {
          const parent = objectById(hit.parents[0]);
          if (parent?.type === 'polygon') o = parent;
        }
        if (!o) return message('Choose a polygon first, or select a preset in Tool options.', true);
        if (opts.kind === 'saved') {
          if (!opts.saved.length) {
            message('Choose at least one saved isometry in Tool options.', true);
            break;
          }
          addObject('fundamental', {
            parents: [o.id],
            preset: 'custom',
            kind: 'saved',
            layers: opts.layers,
            sideLabels: opts.labels,
            arrowClass: opts.arrowClass,
            generators: opts.saved,
            style: 'construction',
          });
          break;
        }
        if (opts.kind === 'reflection') {
          addObject('fundamental', {
            parents: [o.id],
            preset: 'custom',
            kind: 'reflection',
            layers: opts.layers,
            depth: opts.layers - 1,
            sideLabels: opts.labels,
            arrowClass: opts.arrowClass,
            style: 'construction',
          });
          break;
        }
        const polygon = resolve(o.id),
          side = domainSideAt(ev, polygon),
          current = steps.at(-1);
        if (!current || current.kind !== 'side' || current.polygon !== o.id) {
          steps = [{ kind: 'side', polygon: o.id, side }];
          message(`Side a = ${side + 1}; choose its partner side b.`);
          break;
        }
        if (current.side === side) {
          message('Choose a different second side.', true);
          break;
        }
        const pair = HyperDomain.pairingIsometric(
            polygon.points,
            current.side,
            side,
            opts.orientation === 'reverse'
          ),
          existing = state.objects.find(
            (x) =>
              x.type === 'fundamental' &&
              x.kind === 'surface' &&
              x.preset === 'custom' &&
              x.parents[0] === o.id
          ),
          candidate = [...(existing?.sidePairs || []), pair];
        HyperDomain.makePairs(
          polygon.points,
          candidate.map((p) => [p.source, p.target, p.reflected ? 'reverse' : 'direct'])
        );
        const stored = candidate.map((p) => ({
          source: p.source,
          target: p.target,
          reflected: p.reflected,
        }));
        if (existing) {
          const before = snapshot();
          existing.sidePairs = stored;
          existing.layers = opts.layers;
          existing.sideLabels = opts.labels;
          existing.arrowClass = opts.arrowClass;
          commit(before);
        } else
          addObject('fundamental', {
            parents: [o.id],
            preset: 'custom',
            kind: 'surface',
            layers: opts.layers,
            sideLabels: opts.labels,
            arrowClass: opts.arrowClass,
            sidePairs: stored,
            style: 'construction',
          });
        steps = [];
        message(
          `${candidate.length} pairs; ${polygon.points.length - 2 * candidate.length} unpaired sides.`
        );
        updateCustomGlueStatus();
        break;
      }
      case 'label': {
        id = hoverCandidate || targetId(ev) || pickAtScreenPoint(pointerPos(ev));
        o = objectById(id);
        if (!o) {
          message('Choose an object to label.', true);
          return;
        }
        editLabelsDialog([o.id], { x: ev.clientX, y: ev.clientY }).then((text) => {
          if (text !== null) message('Label updated. Choose another object or change tools.');
        });
        break;
      }
      case 'delete': {
        id = targetId(ev);
        if ((o = objectById(id))) {
          if (deleteSelection(selectionUnits([id])))
            message('Deleted. Choose another object or change tools.');
        } else message('Choose an object to delete.', true);
        break;
      }
    }
  } catch (e) {
    steps = [];
    message(e.message, true);
    schedule();
  }
  if (!interactionMessage)
    toolInstruction(
      state.objects.length > objectsBeforeAction && !steps.length
        ? completedToolInstruction()
        : nextToolInstruction()
    );
  snapPreview = null;
  snapAttachments = [];
  hoverCandidate = null;
  schedule();
}
// A click of the polygon tool: the first vertex again closes the polygon (within the snap tolerance, as in ipe);
// otherwise the vertex is added (a new point, or the existing one the click landed on).
let polygonCreatedPoints = [],
  polygonUndoContext = null;
function polygonClick(ev) {
  polygonUndoContext = null;
  const z = fromScreen(pointerPos(ev));
  if (steps.length >= 3 && nearFirstVertex(ev, z)) {
    finishPolygon();
    return;
  }
  const before = new Set(state.objects.map((o) => o.id));
  const p = ensurePoint(ev, z);
  if (steps[steps.length - 1] !== p) {
    steps.push(p);
    polygonCreatedPoints.push({ id: p, created: !before.has(p), historyRevision });
  }
  toolInstruction(nextToolInstruction());
  schedule();
}
function polygonBackspace() {
  if (tool !== 'polygon' || usingRegularPolygonTool() || !steps.length || textEditor) return false;
  polygonUndoContext = { steps: [...steps], created: [...polygonCreatedPoints] };
  const last = polygonCreatedPoints.at(-1),
    id = steps.at(-1),
    remaining = steps.slice(0, -1),
    remainingCreated = polygonCreatedPoints.slice(0, -1);
  steps = remaining;
  polygonCreatedPoints = remainingCreated;
  // A point created by the click has its own ordinary undo entry. Pop only that entry,
  // rather than making a second history record for deleting the point again here.
  const removable =
      last?.created && objectById(id) && !state.objects.some((o) => o.parents.includes(id)),
    creationIsCurrent = last.historyRevision === historyRevision && future.length === 0;
  if (removable && creationIsCurrent) {
    undo();
    // restore() filters missing point IDs; keep the valid prefix explicitly.
    steps = remaining;
    polygonCreatedPoints = remainingCreated;
  } else if (removable) {
    // A later edit or undo/redo owns the current history tail. Remove only this point.
    const before = snapshot();
    state.objects = state.objects.filter((o) => o.id !== id);
    commit(before);
  }
  if (steps.length) toolInstruction(nextToolInstruction());
  else cancelPolygon();
  schedule();
  return true;
}
// The first vertex counts as clicked again when the pointer is within the snap tolerance of it (12 px, in disk
// distance: the same tolerance snapping uses).
function nearFirstVertex(ev, z) {
  const first = objectById(steps[0]),
    r = first && resolve(first.id);
  if (!r || !r.point) return false;
  if (H.abs(z) > 1) return false;
  const tol = 12 / state.view.scale,
    hyperbolicDistance = H.dist(r.point, z);
  // Pixel projection can put a boundary click infinitesimally outside the disk.
  // The hyperbolic fallback distance there must not turn every such click into closing.
  return (
    (Number.isFinite(hyperbolicDistance) && hyperbolicDistance <= tol) ||
    H.abs(H.sub(r.point, z)) <= tol
  );
}
function polygonContextClick(ev) {
  if (tool !== 'polygon' || usingRegularPolygonTool() || !steps.length) return false;
  ev.preventDefault();
  ev.stopImmediatePropagation();
  closeContextMenu();
  const z = fromScreen(pointerPos(ev));
  if (steps.length >= 3 && nearFirstVertex(ev, z)) {
    finishPolygon();
  } else {
    polygonClick(ev);
    finishPolygon();
  }
  return true;
}
function finishPolygon() {
  if (tool !== 'polygon' || usingRegularPolygonTool()) return;
  const parents = [...steps].filter((id, i, a) => a.indexOf(id) === i);
  if (parents.length >= 3) {
    addObject('polygon', { parents });
    steps = [];
    polygonCreatedPoints = [];
    polygonUndoContext = null;
    polyCursor = null;
    message('Polygon created.');
  } else message('A polygon needs at least three vertices.', true);
  schedule();
}
function cancelPolygon() {
  if (tool !== 'polygon' || usingRegularPolygonTool()) return;
  steps = [];
  polygonCreatedPoints = [];
  polygonUndoContext = null;
  polyCursor = null;
  message('Polygon cancelled.');
  // A mouse-down on the SVG deliberately does not focus it. Restore a reliable keyboard starting point
  // instead of leaving activeElement on body after Escape cancels a keyboard-started polygon.
  $('menuBtn-file')?.focus({ preventScroll: true });
  schedule();
}
