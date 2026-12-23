'use strict';
// All persistence and export I/O goes through this wrapper. A desktop shell may
// inject window.HyperFigIO with the same methods before this script runs.
const io = (() => {
  const browser = {
    saveText(name, text, type = 'text/plain') {
      const blob = new Blob([text], { type });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    openText(accept, callback) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.onchange = () => {
        const f = input.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = () => callback(String(r.result), f.name);
        r.readAsText(f);
      };
      input.click();
    },
    print() {
      printFigure();
    },
  };
  return window.HyperFigIO || window.HyperDrawIO || browser;
})();

const MODEL_ORDER = ['disk', 'halfplane', 'band', 'klein'];

const AUTOSAVE_KEY = 'hyperfig.autosave.current.v1',
  AUTOSAVE_DB = 'hyperfig-autosave-v1',
  AUTOSAVE_STORE = 'scenes';
let autosaveTimer = 0,
  autosaveSuppressed = true,
  activeFileName = null,
  activeFileFormat = 'json',
  autosaveErrorReported = false,
  restorePending = null;
function autosaveLocalRead() {
  try {
    const text = localStorage.getItem(AUTOSAVE_KEY);
    return text ? JSON.parse(text) : null;
  } catch (e) {
    return null;
  }
}
function autosaveLocalWrite(record) {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(record));
    return true;
  } catch (e) {
    return false;
  }
}
function autosaveIdb(mode, operation) {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(Error('IndexedDB unavailable'));
      return;
    }
    let request;
    try {
      request = indexedDB.open(AUTOSAVE_DB, 1);
    } catch (e) {
      reject(e);
      return;
    }
    request.onupgradeneeded = () => {
      request.result.createObjectStore(AUTOSAVE_STORE);
    };
    request.onerror = () => reject(request.error || Error('Could not open autosave storage'));
    request.onsuccess = () => {
      const db = request.result,
        tx = db.transaction(AUTOSAVE_STORE, mode),
        store = tx.objectStore(AUTOSAVE_STORE);
      let result;
      try {
        result = operation(store);
      } catch (e) {
        tx.abort();
        db.close();
        reject(e);
        return;
      }
      tx.oncomplete = () => {
        db.close();
        resolve(
          result && typeof result === 'object' && 'result' in result ? result.result : result
        );
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || Error('Autosave transaction failed'));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error || Error('Autosave transaction aborted'));
      };
    };
  });
}
async function clearAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = 0;
  try {
    localStorage.removeItem(AUTOSAVE_KEY);
  } catch (e) {}
  try {
    await autosaveIdb('readwrite', (store) => {
      store.delete('current');
    });
    return true;
  } catch (e) {
    return false;
  }
}
async function writeAutosave() {
  if (autosaveSuppressed || !appSettings.autosave) return false;
  const scene = saveText();
  if (!autosaveSceneIsMeaningful({ scene })) {
    await clearAutosave();
    return false;
  }
  try {
    const old = await readAutosave();
    if (old && old.scene === scene) return true;
  } catch (e) {}
  const record = {
    scene,
    timestamp: Date.now(),
    fileName: activeFileName,
    fileFormat: activeFileFormat,
  };
  try {
    await autosaveIdb('readwrite', (store) => store.put(record, 'current'));
    autosaveLocalWrite(record);
    return true;
  } catch (error) {
    const fallback = autosaveLocalWrite(record);
    if (!fallback) {
      autosaveError(error);
      return false;
    }
    return true;
  }
}
function scheduleAutosave() {
  if (autosaveSuppressed || !appSettings.autosave) return;
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    autosaveTimer = 0;
    writeAutosave().catch(autosaveError);
  }, 1000);
}
async function flushAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = 0;
  try {
    return await writeAutosave();
  } catch (e) {
    autosaveError(e);
    return false;
  }
}
async function readAutosave() {
  try {
    const record = await autosaveIdb('readonly', (store) => store.get('current'));
    if (record) return record;
  } catch (e) {}
  return autosaveLocalRead();
}
function autosaveError(error) {
  if (autosaveErrorReported) return;
  autosaveErrorReported = true;
  message(
    'Autosave could not write in this browser (' +
      ((error && error.name) || 'storage error') +
      '). Use File ▸ Save to keep this figure.',
    true
  );
}
function autosaveSceneIsMeaningful(record) {
  if (!record || typeof record.scene !== 'string') return false;
  try {
    const data = JSON.parse(record.scene);
    if (!Array.isArray(data.objects)) return false;
    // A construction helper is not a finished figure: do not offer to restore a blank canvas.
    if (!data.objects.some((o) => o && o.visible && o.type !== 'group' && o.type !== 'isometry')) {
      clearAutosave();
      return false;
    }
    if (
      data.objects.length ||
      (data.parameters && data.parameters.length) ||
      (data.name && data.name !== 'Untitled')
    )
      return true;
    const fresh = initialState(),
      keys = [
        'activeLayer',
        'layers',
        'styles',
        'grid',
        'gridStep',
        'angleUnit',
        'valueLabels',
        'theme',
      ];
    return keys.some(
      (k) => JSON.stringify(data[k] === undefined ? fresh[k] : data[k]) !== JSON.stringify(fresh[k])
    );
  } catch (e) {
    return false;
  }
}
function hideAutosaveBanner() {
  restorePending = null;
  $('autosaveBanner').hidden = true;
}
async function initAutosaveRecovery() {
  if (location.hash.startsWith('#scene=') || location.hash.startsWith('#gtri=')) {
    hideAutosaveBanner();
    return;
  }
  const record = await readAutosave();
  if (!autosaveSceneIsMeaningful(record)) {
    autosaveSuppressed = false;
    return;
  }
  if (restorePending) return;
  restorePending = record;
  $('autosaveRestoreText').textContent =
    `Restore the figure from ${new Date(record.timestamp).toLocaleString()}?`;
  $('autosaveBanner').hidden = false;
}
function restoreAutosavedScene() {
  if (!restorePending) return;
  const record = restorePending;
  hideAutosaveBanner();
  autosaveSuppressed = false;
  loadScene(record.scene);
  activeFileName = record.fileName || null;
  activeFileFormat = record.fileFormat === 'svg' ? 'svg' : 'json';
  syncHeader();
}
function abandonAutosavedScene() {
  hideAutosaveBanner();
  autosaveSuppressed = false;
  activeFileName = null;
  activeFileFormat = 'json';
  clearAutosave();
}
function startNewAutosave() {
  finishNudgeBurst();
  blurPanelEditors();
  stopCentreAnimation();
  hideAutosaveBanner();
  autosaveSuppressed = false;
  stopAllParameters();
  resetMeasurementPicks();
  resetMeasurementPicks();
  state = initialState();
  activeFileName = null;
  activeFileFormat = 'json';
  autoFit = true;
  historyRevision++;
  history = [];
  future = [];
  selected.clear();
  syncUI();
  syncHeader();
  fitView();
  clearAutosave();
}
function warnUnsavedFile(event) {
  event.preventDefault();
  event.returnValue = '';
}
// Migrate remembered browser preferences once; an existing HyperFig choice always wins.
const STORAGE_MIGRATIONS = [
  ['hyperdraw.theme', 'hyperfig.theme'],
  ['hyperdraw.exportOptions', 'hyperfig.exportOptions'],
  ['hyperdraw.tikzExport', 'hyperfig.tikzExport'],
];
function migrateStorage() {
  try {
    for (const [oldKey, newKey] of STORAGE_MIGRATIONS) {
      const value = localStorage.getItem(oldKey);
      if (value === null) continue;
      if (localStorage.getItem(newKey) === null) localStorage.setItem(newKey, value);
      localStorage.removeItem(oldKey);
    }
  } catch (e) {}
}
migrateStorage();
