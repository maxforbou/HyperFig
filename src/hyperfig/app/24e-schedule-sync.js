let renderQueued = false,
  renderDirty = false;
function schedule() {
  if (nudgeBurst && nudgeBurst.key !== [...selected].join('\u0000')) finishNudgeBurst();
  renderDirty = true;
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    if (renderDirty) {
      renderDirty = false;
      render();
    }
  });
}
function syncUI() {
  document.documentElement.dataset.theme = state.theme;
  syncHeader();
  updateSnapButton();
  $('angleSnap').value = H.pretty(
    typeof state.angleSnap === 'number' ? numberExpr(state.angleSnap) : state.angleSnap
  );
  $('decimals').value = state.decimals;
  $('angleUnit').value = state.angleUnit || 'radians';
  $('valueLabels').value = state.valueLabels || 'exact';
  renderLayers();
  renderStyles();
  renderMeasurements();
  renderParameters();
  renderGroupPanel();
}
const TAB_IDS = [
  'selection',
  'group',
  'measurements',
  'objects',
  'isometries',
  'layers',
  'styles',
  'settings',
];
