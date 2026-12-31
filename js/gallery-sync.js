// Personal Gallery uses the existing kid_saves artwork rows. IndexedDB is the
// offline copy and durable upload queue. Only validated members can start work.
const GallerySync = (() => {
  const jobs = new Map(), timers = new Map();
  const confirmed = new Map();
  const member = (family, kid) => family && ParentAuth.getFamilyId() === family &&
    loadProfiles().some(p => p.id === kid);
  const table = () => supabaseClient.from('kid_saves');
  const scope = (q, kid) => q.eq('kid_id', kid).eq('kind', 'artwork');
  const key = (q, kid, id) => scope(q, kid).eq('record_key', id);
  const dirty = p => p && (!p._rev || p._pending);
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  function check(family, kid) {
    if (!member(family, kid)) throw new Error('Gallery account changed');
  }

  // Never ship a session, a PIN, other device settings or the child's drafts.
  function payload(p) {
    if (p._deleted) return { _deleted: true, _edit: p._edit };
    const out = {};
    for (const field of ['id','profileId','mode','templateId','createdAt','updatedAt',
        'dataUrl','drawing','replay','coinsPaid','_edit']) {
      if (p[field] !== undefined) out[field] = p[field];
    }
    return out;
  }
  // JSON loses shared object references. Send a Stay Inside region only once
  // even when hundreds of strokes share it, then restore the links on read.
  function encode(piece) {
    const body = payload(piece);
    body._edit = galleryVersion(piece);
    if (!body.drawing?.ops) return body;
    const masks = new Map();
    body.drawing = compactDrawingSteps(body.drawing);
    body.drawing.ops = body.drawing.ops.map(op => {
      if (!op.inside) return op;
      const { inside, ...rest } = op;
      if (!masks.has(inside)) masks.set(inside, masks.size);
      return { ...rest, regionIndex: masks.get(inside) };
    });
    if (masks.size) body.regions = [...masks.keys()];
    return body;
  }
  function decode(kid, id, row) {
    const p = row.payload;
    if (!p || (p.profileId && p.profileId !== kid) || (p.id && p.id !== id) ||
        (!p._deleted && !/^data:image\/(png|jpeg|webp);base64,/i.test(p.dataUrl))) {
      throw new Error('Invalid artwork for this child');
    }
    if (p.regions && p.drawing?.ops) {
      p.drawing.ops = p.drawing.ops.map(op => {
        if (op.regionIndex == null) return op;
        const { regionIndex, ...rest } = op;
        if (!p.regions[regionIndex]?.runs) throw new Error('Invalid drawing outline');
        return { ...rest, inside: p.regions[regionIndex] };
      });
    }
    return { ...payload(p), profileId: kid, id, _rev: row.revision,
      _edit: p._edit || 'remote-' + row.revision, _pending: false };
  }

  // Compare inside the write transaction. A save that happened while the
  // network was busy always wins over an old download or acknowledgement.
  async function accept(family, kid, before, next, copy) {
    const db = await openGalleryDb();
    check(family, kid);
    const tx = db.transaction(ARTWORK_STORE, 'readwrite');
    const store = tx.objectStore(ARTWORK_STORE), done = txDone(tx);
    const req = store.get(next.id);
    let applied = false;
    req.onsuccess = () => {
      const current = req.result;
      if (!member(family, kid) || !!current !== !!before ||
          (current && (current.profileId !== kid || current._edit !== before._edit ||
            current._rev !== before._rev || current._pending !== before._pending))) return;
      if (copy) store.add(copy);
      store.put(next);
      applied = true;
    };
    await done;
    if (applied) confirmed.set(kid + '/' + next.id, next._rev);
    return applied;
  }

  const denied = err => err?.status === 401 || ['42501','PGRST301','PGRST303'].includes(err?.code);
  function requestError(error, status) {
    if (status === 401) return Object.assign(new Error('Gallery authorization failed'), { status, code: error.code });
    return error;
  }

  async function manifest(family, kid) {
    const rows = new Map();
    for (let offset = 0; ; offset += 100) {
      check(family, kid);
      const { data, error, status } = await scope(table().select('record_key,revision'), kid)
        .order('record_key').range(offset, offset + 99);
      if (error) throw requestError(error, status);
      for (const r of data) rows.set(r.record_key, r.revision);
      if (data.length < 100) return rows;
    }
  }

  async function reconcile(family, kid, id, revision, uploadOnly = false) {
    const address = kid + '/' + id;
    if (confirmed.has(address) && (uploadOnly || confirmed.get(address) === revision)) return false;
    const local = await galleryRecord(id);
    check(family, kid);
    if (local && local.profileId !== kid) throw new Error('Artwork id belongs to another child');
    if (!dirty(local) && (uploadOnly || local?._rev === revision)) {
      if (local) confirmed.set(address, local._rev);
      return false;
    }
    if (dirty(local) && (!revision || revision === local._rev)) {
      const body = encode(local);
      const query = local._rev
        ? key(table().update({ payload: body }), kid, id).eq('revision', local._rev)
        : table().insert({ kid_id: kid, kind: 'artwork', record_key: id, payload: body });
      const { data, error, status } = await query.select('revision');
      if (error && error.code !== '23505') throw requestError(error, status);
      if (!error && data?.length) {
        const saved = { ...local, _edit: body._edit, _rev: data[0].revision, _pending: false };
        if (!await accept(family, kid, local, saved)) schedule(kid, id);
        return false;
      }
    }

    check(family, kid);
    const { data, error, status } = await key(table().select('revision,payload'), kid, id).maybeSingle();
    if (error) throw requestError(error, status);
    if (!data) throw new Error('Artwork changed during sync');
    const remote = decode(kid, id, data);
    let copy;
    if (dirty(local) && !local._deleted && local._edit !== remote._edit &&
        !(remote._deleted && !local._pending) &&
        !(local.dataUrl === remote.dataUrl && !local._pending)) {
      // A stale edit cannot overwrite someone else's picture. Keep both.
      copy = { ...local, id: 'a-' + galleryEditId(), _rev: 0, coinsPaid: true };
      markGalleryEdit(copy);
    }
    if (!await accept(family, kid, local, remote, copy)) {
      schedule(kid, id);
      return false;
    }
    if (copy) await reconcile(family, kid, copy.id, null, true);
    return true;
  }

  async function run(family, kid, pull, only) {
    await galleryReady;
    check(family, kid);
    const remote = pull ? await manifest(family, kid) : new Map();
    let keys = only ? [only] : [];
    if (!only) {
      const db = await openGalleryDb();
      const index = db.transaction(ARTWORK_STORE).objectStore(ARTWORK_STORE).index('profileId');
      keys = await idbRequest(index.getAllKeys(kid));
    }
    let changed = false, failed = false;
    // Fetch one editable picture at a time, never the whole family's JSON at once.
    for (const id of new Set([...remote.keys(), ...keys])) {
      check(family, kid);
      if (navigator.onLine === false) { failed = true; break; }
      if (confirmed.has(kid + '/' + id) && (!pull || confirmed.get(kid + '/' + id) === remote.get(id))) continue;
      try {
        if (await reconcile(family, kid, id, remote.get(id), !pull)) changed = true;
      } catch (err) {
        if (denied(err)) throw err;
        failed = true;
        console.warn('[Gallery] artwork sync deferred', err?.code || err?.name);
        if (!err?.code || err.code === 'PGRST205') break;
      }
      await sleep(12);
    }
    return { changed, failed };
  }

  function sync(kid, pull = true, only = null) {
    const family = ParentAuth.getFamilyId();
    if (!member(family, kid)) return Promise.resolve({ failed: true });
    const before = jobs.get(kid) || Promise.resolve();
    const job = before.then(async () => {
      try { return await run(family, kid, pull, only); }
      catch (err) {
        if (!denied(err) || !member(family, kid)) throw err;
        const reason = await ParentAuth.verifySession(family);
        if (reason !== 'retry') return { failed: true, reason };
        check(family, kid);
        // Read revisions again in case an earlier write already reached the server.
        return run(family, kid, true, null);
      }
    }).catch(err => {
      console.warn('[Gallery] using local pictures', err?.code || err?.name);
      return { failed: true };
    }).then(result => {
      if (jobs.get(kid) === job) jobs.delete(kid);
      if (member(family, kid)) {
        if (result.failed) schedule(kid, null, 60000);
        window.dispatchEvent(new CustomEvent('gallery-sync', { detail: { kid, pull, ...result } }));
      }
      return result;
    });
    jobs.set(kid, job);
    return job;
  }
  function schedule(kid, id, delay = 800) {
    const k = kid + '/' + (id || '');
    if (id) confirmed.delete(k);
    clearTimeout(timers.get(k));
    timers.set(k, setTimeout(() => {
      timers.delete(k);
      if (navigator.onLine !== false) sync(kid, false, id);
    }, delay));
  }
  function resume() {
    if (document.hidden || !ParentAuth.getFamilyId()) return;
    for (const p of loadProfiles()) schedule(p.id, null, 1500);
  }
  window.addEventListener('online', resume);
  document.addEventListener('visibilitychange', resume);
  kidsReady.then(resume);
  return { sync, schedule, resume };
})();
