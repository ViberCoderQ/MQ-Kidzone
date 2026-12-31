// Per-profile saved artwork, stored in IndexedDB (the browser's built-in database). The old
// version kept these as PNG data URLs in localStorage, which caps out around 5MB -- a handful of
// drawings across three kids. IndexedDB holds far more, so pictures are now kept at a higher
// resolution too. Anything still sitting in the old localStorage keys is moved over once, on
// first run (see migrateLegacyGalleries).
//
// Every function here is async (returns a Promise).
const GALLERY_DB_NAME = 'family-app';
const GALLERY_DB_VERSION = 2;
const DRAWING_STATE = 'drawing-state';
const ARTWORK_STORE = 'artworks';

// Saved pictures keep every pixel of the canvas (lossless PNG, no shrinking). This is only a
// safety ceiling, above the largest canvas the coloring screen ever makes.
const MAX_SAVE_DIMENSION = 4096;

let galleryDbPromise = null;

function openGalleryDb() {
  if (galleryDbPromise) return galleryDbPromise;
  galleryDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(GALLERY_DB_NAME, GALLERY_DB_VERSION);
    req.onblocked = () => {
      window.alert('Close other Kid Zone tabs so the Gallery can finish updating. Your saved pictures will stay here.');
    };
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DRAWING_STATE)) db.createObjectStore(DRAWING_STATE, { keyPath: 'profileId' });
      if (!db.objectStoreNames.contains(ARTWORK_STORE)) {
        const store = db.createObjectStore(ARTWORK_STORE, { keyPath: 'id' });
        store.createIndex('profileId', 'profileId', { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      const connection = galleryDbPromise;
      const forget = () => { if (galleryDbPromise === connection) galleryDbPromise = null; };
      db.onversionchange = () => { db.close(); forget(); };
      db.onclose = forget;
      resolve(db);
    };
    req.onerror = () => { galleryDbPromise = null; reject(req.error); };
  });
  return galleryDbPromise;
}

function idbRequest(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = event => reject(event.target?.error || tx.error || new Error("Gallery write failed"));
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

// Newest first, matching the old gallery order.
async function loadGallery(profileId) {
  const db = await openGalleryDb();
  const store = db.transaction(ARTWORK_STORE, 'readonly').objectStore(ARTWORK_STORE);
  const list = await idbRequest(store.index('profileId').getAll(profileId));
  return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

async function getArtwork(artworkId) {
  const db = await openGalleryDb();
  const store = db.transaction(ARTWORK_STORE, 'readonly').objectStore(ARTWORK_STORE);
  return (await idbRequest(store.get(artworkId))) || null;
}

async function putArtwork(piece) {
  const db = await openGalleryDb();
  const tx = db.transaction(ARTWORK_STORE, 'readwrite');
  tx.objectStore(ARTWORK_STORE).put(piece);
  await txDone(tx);
}

async function deleteGalleryForProfile(profileId) {
  const db = await openGalleryDb();
  const tx = db.transaction([ARTWORK_STORE, DRAWING_STATE], 'readwrite');
  tx.objectStore(DRAWING_STATE).delete(profileId);
  const store = tx.objectStore(ARTWORK_STORE);
  const keys = await idbRequest(store.index('profileId').getAllKeys(profileId));
  keys.forEach((k) => store.delete(k));
  await txDone(tx);
}

function canvasToStoredDataUrl(canvas) {
  const scale = Math.min(1, MAX_SAVE_DIMENSION / Math.max(canvas.width, canvas.height));
  if (scale >= 1) return canvas.toDataURL('image/png');
  const out = document.createElement('canvas');
  out.width = Math.round(canvas.width * scale);
  out.height = Math.round(canvas.height * scale);
  out.getContext('2d').drawImage(canvas, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

// A replay is optional. If space runs low, prioritize the lossless original.
async function saveGalleryPiece(piece, replay) {
  if (replay) piece.replay = replay;
  try {
    await putArtwork(piece);
  } catch (error) {
    if (!piece.replay) throw error;
    delete piece.replay;
    await putArtwork(piece);
  }
  return piece;
}

async function addArtworkToGallery(profileId, canvas, mode, templateId, replay) {
  const piece = {
    id: `a-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
    profileId,
    dataUrl: canvasToStoredDataUrl(canvas),
    mode,
    // Lets "continue coloring" re-establish the original line-art protection from the pristine
    // template instead of guessing it from the (already-colored) saved pixels -- null for Free
    // Draw saves, which never have line-art to protect in the first place.
    templateId: templateId || null,
    createdAt: new Date().toISOString(),
  };
  return saveGalleryPiece(piece, replay);
}

// Saving again after "Keep Coloring" on an existing piece updates it in place -- the kid asked
// to continue THIS picture, not to end up with an old half-finished copy next to the newer one.
async function updateArtworkInGallery(profileId, artworkId, canvas, replay) {
  const piece = await getArtwork(artworkId);
  if (!piece || piece.profileId !== profileId) return null;
  piece.dataUrl = canvasToStoredDataUrl(canvas);
  piece.updatedAt = new Date().toISOString();
  return saveGalleryPiece(piece, replay);
}

async function deleteArtworkFromGallery(profileId, artworkId) {
  const piece = await getArtwork(artworkId);
  if (!piece || piece.profileId !== profileId) return;
  const db = await openGalleryDb();
  const tx = db.transaction(ARTWORK_STORE, 'readwrite');
  tx.objectStore(ARTWORK_STORE).delete(artworkId);
  await txDone(tx);
}

// One-time move of drawings saved by the old localStorage version of the app. The old key is
// only removed after its pictures are safely written to IndexedDB.
async function migrateLegacyGalleries() {
  const prefix = 'coloring-app.gallery.';
  const keys = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(prefix)) keys.push(k);
  }
  for (const key of keys) {
    const profileId = key.slice(prefix.length);
    const list = getData(key, []);
    if (Array.isArray(list) && list.length) {
      const db = await openGalleryDb();
      const tx = db.transaction(ARTWORK_STORE, 'readwrite');
      const store = tx.objectStore(ARTWORK_STORE);
      list.forEach((piece) => {
        if (piece && piece.id && piece.dataUrl) store.put({ ...piece, profileId });
      });
      await txDone(tx);
    }
    localStorage.removeItem(key);
  }
}

// Asks the browser not to clear this app's data when the device is low on space. iPads
// generally grant this for apps opened from the Home Screen.
async function requestPersistentStorage() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch (err) {
    console.warn('[Storage] persist request failed:', err);
  }
  return false;
}

const galleryReady = migrateLegacyGalleries().catch((err) => {
  console.error('[Gallery] moving old drawings into the new storage failed:', err);
});

// Keep previously saved drafts readable until the child saves the picture.
async function loadDrawingState(profileId) {
  const db = await openGalleryDb();
  const state = await idbRequest(db.transaction(DRAWING_STATE).objectStore(DRAWING_STATE).get(profileId));
  return state || { profileId, draft: null, choices: {} };
}

// A backgrounded browser can discard a connection without a version change.
// Retry an aborted write once on a fresh connection, retaining the same picture ID.
async function writeGalleryProject(write) {
  for (let attempt = 0; ; attempt++) {
    const connection = openGalleryDb();
    const db = await connection;
    try {
      return await write(db);
    } catch (err) {
      if (attempt || !['AbortError', 'InvalidStateError', 'UnknownError', 'TransactionInactiveError'].includes(err?.name)) throw err;
      if (galleryDbPromise === connection) galleryDbPromise = null;
      db.close?.();
    }
  }
}

// A long stroke can contain thousands of little coordinate arrays. On retry,
// store each long stroke as one string without simplifying the brush path.
function compactDrawingSteps(drawing) {
  return { ...drawing, ops: drawing.ops.map(op => {
    if (op.kind !== 'pen' || op.pts?.length < 64 || !Array.isArray(op.pts)) return op;
    const { pts, ...step } = op;
    return { ...step, packedPoints: JSON.stringify(pts) };
  }) };
}

function openDrawingSteps(drawing) {
  if (!drawing.ops.some(op => op.packedPoints)) return drawing;
  return { ...drawing, ops: drawing.ops.map(op => {
    if (!op.packedPoints) return op;
    const { packedPoints, ...step } = op;
    return { ...step, pts: JSON.parse(packedPoints) };
  }) };
}

// Keep both writes in a single transaction. Queue edits during the read's
// success event so the browser cannot commit before the puts are scheduled.
async function saveDrawingProject(profileId, sourceId, canvas, drawing, state) {
  const now = new Date().toISOString();
  const id = sourceId || 'a-' + Date.now() + '-' + Math.floor(Math.random() * 1e6);
  if (state.profileId !== profileId) throw new Error('Invalid gallery owner');
  let dataUrl;
  const smallerPreview = (quality = .92) => {
    const jpeg = canvas.toDataURL('image/jpeg', quality);
    if (!jpeg.startsWith('data:image/')) throw new Error('Preview unavailable');
    return jpeg;
  };
  try {
    // Dense patterns such as Grass can make a full-sheet PNG very large.
    // Only the display image is compressed. Editing and Replay use the original steps.
    const textured = drawing.ops.some(op => op.design || op.fills?.some(fill => typeof fill[2] === 'object'));
    dataUrl = textured ? smallerPreview(.95) : canvasToStoredDataUrl(canvas);
    if (!dataUrl.startsWith('data:image/')) dataUrl = smallerPreview();
  } catch (err) {
    if (err.name === 'SecurityError') throw err;
    dataUrl = smallerPreview();
  }
  async function commit(db) {
    const tx = db.transaction([ARTWORK_STORE, DRAWING_STATE], 'readwrite');
    const store = tx.objectStore(ARTWORK_STORE);
    const done = txDone(tx);
    let piece, failure;
    function write(existing) {
      try {
        if (!existing || existing.profileId !== profileId) throw new Error('Invalid gallery owner');
        piece = { ...existing, dataUrl, drawing, mode: drawing.book ? 'fill' : 'draw',
          templateId: drawing.book?.id || null, updatedAt: now };
        delete piece.replay;
        store.put(piece);
        tx.objectStore(DRAWING_STATE).put(state);
      } catch (err) {
        failure = err;
        try { tx.abort(); } catch { /* Transaction already ended. */ }
      }
    }
    if (sourceId) {
      const req = store.get(sourceId);
      req.onsuccess = () => write(req.result);
    } else write({ profileId, id, createdAt: now });
    try { await done; } catch (err) { throw failure || err; }
    if (failure) throw failure;
    return piece;
  }
  try {
    return await writeGalleryProject(commit);
  } catch (err) {
    // A failed transaction can arrive with only a generic Error on the device.
    if (err?.message === 'Invalid gallery owner' ||
        !['QuotaExceededError','UnknownError','AbortError','Error'].includes(err?.name)) throw err;
    const jpeg = smallerPreview(dataUrl.startsWith('data:image/png') ? .92 : .78);
    drawing = compactDrawingSteps(drawing);
    if (jpeg.length < dataUrl.length) dataUrl = jpeg;
    return writeGalleryProject(commit);
  }
}
