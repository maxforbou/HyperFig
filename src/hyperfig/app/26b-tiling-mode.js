const TILING_MODE_KEY = 'hyperfig.tilingMode';
let tilingMode = 'tessellation',
  legacyTilingTool = false;
try {
  const stored = localStorage.getItem(TILING_MODE_KEY),
    legacy = ['hyperfig.tool', 'hyperfig.currentTool']
      .map((key) => localStorage.getItem(key))
      .find((value) => ['tessellation', 'triangleTiling'].includes(value)),
    requested = new URLSearchParams(location.search).get('tool');
  if (['tessellation', 'triangleTiling'].includes(stored)) tilingMode = stored;
  if (['tessellation', 'triangleTiling'].includes(legacy)) tilingMode = legacy;
  if (['tessellation', 'triangleTiling'].includes(requested)) tilingMode = requested;
  if (location.hash === '#tool=tessellation') tilingMode = 'tessellation';
  if (location.hash === '#tool=triangleTiling') tilingMode = 'triangleTiling';
  legacyTilingTool = [legacy, requested, location.hash.replace('#tool=', '')].some((value) =>
    ['tessellation', 'triangleTiling'].includes(value)
  );
} catch (e) {}
function setTilingMode(mode) {
  if (!['tessellation', 'triangleTiling'].includes(mode)) return;
  tilingMode = mode;
  try {
    localStorage.setItem(TILING_MODE_KEY, mode);
  } catch (e) {}
  syncTilingModeControls();
  if (tool === 'tiling') toolInstruction(nextToolInstruction());
  schedule();
}
function syncTilingModeControls() {
  for (const [mode, buttonId, groupId] of [
    ['tessellation', 'tilingTessellationMode', 'tessellationToolOptions'],
    ['triangleTiling', 'tilingTrianglesMode', 'triangleTilingOptions'],
  ]) {
    const on = tilingMode === mode,
      b = $(buttonId),
      group = $(groupId);
    if (b) {
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    if (group) group.hidden = !on;
  }
  syncPlacementControls();
}
