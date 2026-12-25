window.HyperFigApp = window.HyperDrawApp = {
  getScene: () => JSON.parse(JSON.stringify(state)),
  loadScene,
  exportTikZ,
  exportSVG,
  resolve: (id) => resolve(id),
  fitView,
  toScreen,
  fromScreen,
  constructPoint,
  naming: { pointLabelNameSequence, isPlaceholderLabel },
};
$('app').appendChild($('status'));
initTools();
initTabs();
bindUI();
syncUI();
formatShortcutLabels();
updateToolOptions();
if (gtriOpenHash()) {
  autosaveSuppressed = false;
  scheduleAutosave();
}
fitView();
schedule();
openSharedScene().then((loaded) => {
  if (loaded) {
    autosaveSuppressed = false;
    scheduleAutosave();
  }
});
initAutosaveRecovery();
// Layout can settle after first paint; fit once real dimensions exist and on every resize until the user pans/zooms.
requestAnimationFrame(() => {
  fitView();
});
