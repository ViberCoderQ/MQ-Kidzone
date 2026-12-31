// Loaded on first use. The same-origin frame isolates the drawing engine's canvas,
// gestures and styles. Only this parent owns profile, navigation, storage and coins.
const FreeDraw = (() => {
  const frame = document.getElementById('free-draw-frame');
  let loading, opening = false, active = null;

  function editor() {
    if (!loading) {
      loading = new Promise((resolve, reject) => {
        const cleanup = () => {
          clearTimeout(timer);
          frame.onload = frame.onerror = null;
        };
        const fail = () => {
          cleanup();
          loading = null;
          reject(new Error('The drawing tools could not load.'));
        };
        const timer = setTimeout(fail, 15000);
        frame.onerror = fail;
        frame.onload = () => {
          try {
            const api = frame.contentWindow?.drawingEditor;
            if (api) { cleanup(); resolve(api); }
            else if (frame.contentWindow?.location?.href === 'about:blank') return;
            else fail();
          } catch { fail(); }
        };
        frame.src = 'assets/free-draw/index.html?v=34';
      });
    }
    return loading;
  }

  async function drawingFor(piece, state) {
    if (!piece) return state.draft;
    if (piece.drawing) return openDrawingSteps(typeof structuredClone === 'function' ? structuredClone(piece.drawing) : JSON.parse(JSON.stringify(piece.drawing)));
    // Previously saved Free Draw pictures contain only pixels. Retain them
    // as a centered bottom layer underneath new, editable marks.
    if (!piece.dataUrl.startsWith('data:image/')) throw new Error('Invalid drawing');
    const image = new Image();
    image.src = piece.dataUrl;
    await waitForGallery(image.decode());
    const w = image.naturalWidth, h = image.naturalHeight;
    return { w, h, ops: [{ kind: 'raster', src: piece.dataUrl, w, h }] };
  }

  async function pageImage(item) {
    if (!item) return null;
    const image = new Image();
    image.src = item.src;
    await waitForGallery(image.decode());
    return image;
  }

  async function open({ piece, asCopy, item, show, finish, reward, notify }) {
    if (opening || active) return;
    const profile = getActiveProfile();
    if (!profile || (piece && piece.profileId !== profile.id)) return;
    opening = true;
    const previous = document.querySelector('.screen.active');
    const current = () => profile.id === getActiveProfile()?.id;
    const sourceId = piece && !asCopy ? piece.id : null;
    try {
      const [api, stored, image] = await Promise.all([editor(), loadDrawingState(profile.id).catch(err => {
        console.warn('[Free Draw] local drafts unavailable', err);
        return { unavailable: true, choices: {}, draft: null };
      }), pageImage(item)]);
      const { bookDrafts = {}, ...preferences } = stored.choices;
      // Pre-manual-save versions left one Free Draw autosave per child.
      // Never render it automatically or replace it with an unrelated picture.
      const state = { draft: item ? bookDrafts[item.id] ?? null : null };
      const canRecover = !item && !piece && Array.isArray(stored.draft?.ops) && stored.draft.ops.length > 0;
      let recoveredOps;
      const prefsKey = 'family-app.drawing-preferences.' + profile.id;
      Object.assign(preferences, getData(prefsKey, {}));
      function project(choices, page) {
        const savingRecovery = recoveredOps && page.ops.some(op => recoveredOps.has(op));
        if (!savingRecovery && (!item || piece || !bookDrafts[item.id])) {
          // Only update the draft store when consuming a recovered draft.
          // Tool preferences have their own key.
          return { profileId: profile.id, keepDrawingState: true };
        }
        const pages = { ...bookDrafts };
        if (item && !piece) delete pages[item.id];
        return { profileId: profile.id, choices: { ...choices, bookDrafts: pages },
          draft: item || piece ? stored.draft : null };
      }
      const drawing = await drawingFor(piece, state);
      if (!current() || !previous?.classList.contains('active')) return;
      active = api;
      show();
      api.start({
        choices: preferences, item, image: () => image, drawing, fromGallery: !!piece,
        recover: canRecover ? () => {
          if (!current() || active !== api) throw new Error('Profile changed');
          recoveredOps = new Set(stored.draft.ops);
          return stored.draft;
        } : null,
        voice: label => Voice.button(label),
        preferences: choices => setData(prefsKey, choices),
        async save(canvas, page, edits, choices) {
          // When auth expires mid-stroke, retain the picture under the original
          // child only. Never grant rewards or upload under a different login.
          const disconnected = typeof ParentAuth !== 'undefined' && !ParentAuth.getFamilyId() &&
            ParentAuth.notice && getActiveProfileId() === profile.id;
          if ((!current() && !disconnected) || active !== api) throw new Error('Profile changed');
          const saved = await saveDrawingProject(profile.id, sourceId, canvas, page,
            project(choices, page), sourceId ? piece : null);
          setData(prefsKey, choices);
          if (current() && edits > 0) {
            try { await reward(profile, saved, edits); }
            catch (err) { console.error('[Free Draw] reward failed', err); }
          }
        },
        finish(saved, library) {
          active = null;
          if (current()) finish(saved, library);
          else if (typeof ParentAuth !== 'undefined' && !ParentAuth.getFamilyId()) finish(false, false, true);
        }
      });
      if (stored.unavailable) notify('Local drafts could not load. If saving fails, use Download Picture.');
    } catch (err) {
      console.error('[Free Draw] opening failed', err);
      if (active) { loading = null; active = null; finish(false); }
      notify(item ? 'Could not open this page. Please try again.' : 'Could not open Free Draw. Please try again.');
    } finally { opening = false; }
  }

  function leave() {
    active?.stop();
    active = null;
  }

  function replay(picture, drawing, done) {
    let cancel, stopped = false;
    const canvas = document.createElement('canvas');
    canvas.width = drawing.w;
    canvas.height = drawing.h;
    const item = drawing.book && findTemplate(drawing.book.id);
    if (drawing.book && !item) { queueMicrotask(done); return () => {}; }
    Promise.all([editor(), pageImage(item)]).then(([api, image]) => {
      if (stopped) return;
      picture.classList.add('playing');
      picture.append(canvas);
      cancel = api.replay(canvas, openDrawingSteps(drawing), done, image);
    }).catch(err => {
      console.error('[Free Draw] replay failed', err);
      if (!stopped) done();
    });
    return () => {
      stopped = true;
      cancel?.();
      picture.classList.remove('playing');
      canvas.remove();
      canvas.width = canvas.height = 1;
    };
  }

  return { open, leave, replay };
})();
