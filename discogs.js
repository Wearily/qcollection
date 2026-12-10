/* Reads a Discogs collection and wantlist straight from the Discogs API.
   Shared by the 3D shelf (index.html) and the wantlist sheet (wantlist.html).
   To point the site at another account, change CONFIG below. */
const QS = (() => {
  const CONFIG = {
    user: 'wearily',
    folder: 'Queen',                 // collection folder to show (falls back to the whole collection, filtered to the Queen family)
    family: /(brian may|freddie mercury|smile|larry lurex|queen|roger taylor|the cross|the immortals)/i,
    repo: 'Wearily/qcollection'      // for the "edit on GitHub" links
  };
  const store = {
    get(k) { try { return localStorage.getItem(k) } catch (e) { return null } },
    set(k, v) { try { localStorage.setItem(k, v) } catch (e) {} }
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let token = store.get('qs-token') || '';
  let onNote = () => {};

  async function api(path, tries = 3) {
    const u = new URL('https://api.discogs.com' + path);
    if (token) u.searchParams.set('token', token);
    for (let i = 0; i < tries; i++) {
      const r = await fetch(u).catch(() => null);
      if (r && r.ok) return r.json();
      if (r && r.status === 429) { onNote('Discogs asked for a pause, waiting a minute…'); await sleep(61000); continue }
      if (r && (r.status === 401 || r.status === 403)) { const e = new Error(token ? 'Discogs refused the token.' : 'That list is private. Add a Discogs token.'); e.code = r.status; throw e }
      if (r && r.status === 404) { const e = new Error('Not found on Discogs.'); e.code = 404; throw e }
      await sleep(1500);
    }
    throw new Error('Discogs did not answer.');
  }
  async function pages(path, key, label) {
    const out = [];
    for (let p = 1; ; p++) {
      const d = await api(path + (path.includes('?') ? '&' : '?') + 'per_page=100&page=' + p), n = d.pagination ? d.pagination.pages : 1;
      out.push(...(d[key] || []));
      onNote(`Reading your ${label} from Discogs, page ${p} of ${n}…`);
      if (p >= n) return out;
      await sleep(1100);
    }
  }

  const SKIP = new Set(['Box Set', 'All Media', 'File']);
  const isVinyl = f => /^(Vinyl|Shellac|Flexi-disc|Lathe Cut)$/.test(f.name);
  // one Discogs release becomes one item; formats arrive whole here, not cut at 50 characters
  function norm(bi, extra) {
    const F = bi.formats || [], media = F.filter(f => !SKIP.has(f.name)), q = f => parseInt(f.qty, 10) || 1;
    if (!media.length && F.some(f => f.name === 'File')) return null;
    const first = media[0] || F[0] || { name: 'CD' }, count = media.reduce((a, f) => a + q(f), 0);
    let k;
    if (F.some(f => f.name === 'Box Set') || count >= 4 || (media.some(isVinyl) && media.some(f => !isVinyl(f)))) k = 'box';
    else if (isVinyl(first)) { const ds = (first.descriptions || []).join(' '); k = /7"/.test(ds) ? 'seven' : /LP/.test(ds) ? 'lp' : /12"|10"/.test(ds) ? 'twelve' : 'lp' }
    else if (/Blu-ray/.test(first.name)) k = 'bluray'; else if (/DVD/.test(first.name)) k = 'dvd'; else if (first.name === 'Cassette') k = 'tape'; else if (/VHS|Laserdisc|Betamax/.test(first.name)) k = 'vhs'; else k = 'cd';
    // CDs in paper or card sleeves (Japanese mini-LP replicas and the like) are their own model
    if (k === 'cd' && /paper sleeve|card(board)? sleeve|cardsleeve|mini[- ]?lp|digisleeve/i.test([...(first.descriptions || []), first.text || ''].join(', '))) k = 'cdsleeve';
    const names = []; let a = '';
    (bi.artists || []).forEach((ar, i, arr) => {
      const nm = (ar.anv || ar.name || '').replace(/\s*\(\d+\)$/, '').replace(/\*$/, '');
      if (names.includes(nm)) return;
      const j = i ? (arr[i - 1].join || '&').trim() : '';
      a += (names.length ? (j === ',' ? ', ' : ' ' + (j && j !== '=' ? j : '&') + ' ') : '') + nm; names.push(nm);
    });
    const uniq = v => [...new Set(v.filter(Boolean))];
    const fmt = F.map(f => [(q(f) > 1 ? q(f) + '×' : '') + f.name, ...(f.descriptions || []), f.text].filter(Boolean).join(', ')).join(' + ');
    const img = u => u && !/spacer\.gif/.test(u) ? u : '';
    const notes = extra.notes || [];
    const pn = notes.find(n => /price|paid|cost/i.test(n[0])), pm = pn && String(pn[1]).match(/\d+(\.\d+)?/);
    return {
      id: String(extra.id), r: bi.id, m: bi.master_id || 0, a: a || 'Unknown artist', araw: (bi.artists || []).map(x => x.name).join(', '),
      t: bi.title || 'Untitled', l: uniq((bi.labels || []).map(l => l.name)).join(', '),
      c: uniq((bi.labels || []).map(l => l.catno).filter(c => c && c !== 'none')).join(', '),
      f: fmt, k, n: q(first), vb: k === 'box' && F.some(isVinyl) ? 1 : 0, y: bi.year || 0,
      d: (extra.date_added || '').slice(0, 10), dt: (extra.date_added || '').slice(0, 19).replace('T', ' '),
      cv: img(bi.cover_image), th: img(bi.thumb) || img(bi.cover_image), rt: extra.rating || 0, notes, p: pm ? +pm[0] : null
    };
  }

  // A list is re-read in full only when it changed: each visit reads just its first and last page
  // (newest and oldest additions) and the total count, and compares them with the saved copy.
  async function readList(path, key, label, prev, force) {
    const sep = path.includes('?') ? '&' : '?';
    const first = await api(path + sep + 'per_page=100&page=1'), n = first.pagination ? first.pagination.pages : 1;
    const total = first.pagination ? first.pagination.items : (first[key] || []).length;
    const last = n > 1 ? await api(path + sep + 'per_page=100&page=' + n) : null;
    const idOf = x => x.instance_id || x.id;
    const sig = [total, ...(first[key] || []).map(idOf), '|', ...(last ? last[key] || [] : []).map(idOf)].join(',');
    if (!force && prev && prev.sig === sig) return { same: true, sig };
    const out = [...(first[key] || [])];
    for (let p = 2; p < n; p++) { await sleep(1100); onNote(`Reading your ${label} from Discogs, page ${p} of ${n}…`); out.push(...((await api(path + sep + 'per_page=100&page=' + p))[key] || [])) }
    if (last) out.push(...(last[key] || []));
    return { items: out, sig };
  }
  async function fetchAll(note, force) {
    onNote = note || (() => {});
    const u = encodeURIComponent(CONFIG.user), old = cached() || {}, meta = old.meta || {};
    // the folder's number and the custom field names hardly ever change, so they're remembered too
    let fid = old.fid, fields = (() => { try { return JSON.parse(store.get('qs-fields') || 'null') } catch (e) { return null } })();
    if (fid == null || force) {
      const fs = await api(`/users/${u}/collection/folders`).catch(() => ({ folders: [] }));
      const f = (fs.folders || []).find(f => f.name.toLowerCase() === CONFIG.folder.toLowerCase()); fid = f ? f.id : 0;
    }
    if (token && (!fields || force)) {
      const fl = await api(`/users/${u}/collection/fields`).catch(() => ({ fields: [] })); fields = {};
      (fl.fields || []).forEach(f => fields[f.id] = f.name); store.set('qs-fields', JSON.stringify(fields));
    }
    fields = fields || {};
    onNote('Checking Discogs for changes…');
    const C = await readList(`/users/${u}/collection/folders/${fid}/releases?sort=added&sort_order=desc`, 'releases', 'collection', fid === old.fid ? meta.col : null, force);
    const Wl = await readList(`/users/${u}/wants`, 'wants', 'wantlist', meta.want, force);
    const col = C.same ? old.col : C.items.map(r => norm(r.basic_information, { id: r.instance_id || r.id, date_added: r.date_added, rating: r.rating, notes: (r.notes || []).map(n => [fields[n.field_id] || 'Note', n.value]).filter(n => n[1]) })).filter(Boolean);
    const want = Wl.same ? old.want : Wl.items.map(w => norm(w.basic_information, { id: 'w' + w.id, date_added: w.date_added, rating: w.rating, notes: w.notes ? [['Notes', w.notes]] : [] })).filter(Boolean);
    const data = { col, want, fid, at: Date.now(), meta: { col: { sig: C.sig }, want: { sig: Wl.sig } }, changed: !(C.same && Wl.same) };
    store.set('qs-data', JSON.stringify(data));
    // remember names of everything ever wanted, so bought or removed releases can still be named later
    if (!Wl.same) try { const seen = JSON.parse(store.get('qs-seen') || '{}'); want.forEach(w => seen[w.r] = [w.t, w.a, w.f]); store.set('qs-seen', JSON.stringify(seen)) } catch (e) {}
    return data;
  }
  function cached() { try { const c = JSON.parse(store.get('qs-data') || 'null'); return c && Array.isArray(c.col) ? c : null } catch (e) { return null } }

  /* ---------- every image on a listing ----------
     Read from /releases/<id> the first time, then remembered in this browser.
     images.json in the repo says which image is the front, back and record label where Discogs' order is wrong,
     and can mark a release whose images won't do ("note"). */
  let imgCache = {};
  try { imgCache = JSON.parse(store.get('qs-images') || '{}') || {} } catch (e) {}
  let picks = {}, picksReady = Promise.all([
    fetch('images.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({})).then(j => picks = j || {}),
    // the repo's own copy of each listing's images: no Discogs request at all for these
    fetch('cache/images.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({})).then(j => { Object.keys(j || {}).forEach(rid => { if (!imgCache[rid] || !imgCache[rid].repo) imgCache[rid] = Object.assign(j[rid], { repo: 1 }) }) })
  ]);
  const imgQueue = [], imgWaiters = {}; let imgBusy = false, saveT = 0;
  function imagesOf(rid) { return imgCache[rid] || null }
  function wantImages(rid, cb) {
    if (imgCache[rid]) { cb && cb(imgCache[rid]); return }
    (imgWaiters[rid] = imgWaiters[rid] || []).push(cb || (() => {}));
    if (!imgQueue.includes(rid)) imgQueue.push(rid);
    pumpImages();
  }
  function hurryImages(rid, cb) { const i = imgQueue.indexOf(rid); if (i > 0) { imgQueue.splice(i, 1); imgQueue.unshift(rid) } wantImages(rid, cb) }
  async function pumpImages() {
    if (imgBusy) return; imgBusy = true;
    while (imgQueue.length) {
      const rid = imgQueue.shift();
      try {
        const d = await api('/releases/' + rid);
        imgCache[rid] = (d.images || []).slice(0, 14).map(im => ({ u: im.uri || im.resource_url, s: im.uri150 || im.uri, t: im.type, w: im.width, h: im.height }));
      } catch (e) { if (e.code === 404) imgCache[rid] = []; }
      if (imgCache[rid]) { (imgWaiters[rid] || []).forEach(f => f(imgCache[rid])); delete imgWaiters[rid];
        clearTimeout(saveT); saveT = setTimeout(() => store.set('qs-images', JSON.stringify(imgCache)), 1500) }
      await sleep(token ? 1100 : 2500);
    }
    imgBusy = false;
  }
  // which image is which, as positions in the listing: your picks in images.json first, then Discogs' usual order (front, back)
  function roles(rid) {
    const list = imgCache[rid] || [], p = picks[rid] || {}, has = k => k in p;
    return {
      list, picked: p, note: p.note || '',
      front: has('front') ? p.front : 0,
      back: has('back') ? p.back : (list.length ? (list.length > 1 ? 1 : null) : 1),
      label: has('label') ? p.label : null,
      // the B-side label, seen through the back of a company or plain sleeve: normally the second image
      labelB: has('labelB') ? p.labelB : (list.length ? (list.length > 1 ? 1 : null) : 1)
    };
  }

  /* ---------- supplementary.csv: the values typed in by hand for wanted releases ---------- */
  const SUPP_FIELDS = ['Country', 'Discogs Recommended Price (USD)', 'Adrian Price Est', '(Series)', 'Album Era'];
  function parseCSV(t) {
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++ } else q = false } else f += c }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = '' }
      else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = '' } else f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row) }
    return rows.filter(r => r.some(v => v !== ''));
  }
  // the CSV on GitHub, with changes typed on the wantlist sheet but not yet committed laid on top
  async function loadSupp() {
    const out = new Map();
    const r = await fetch('supplementary.csv', { cache: 'no-store' }).catch(() => null);
    if (r && r.ok) {
      const rows = parseCSV(await r.text()), head = rows.shift() || [], ix = f => head.indexOf(f);
      rows.forEach(row => { const id = parseInt(row[ix('release_id')], 10); if (!id) return; const o = {}; SUPP_FIELDS.forEach(f => o[f] = (row[ix(f)] || '').trim()); out.set(id, o) });
    }
    try { const ed = JSON.parse(store.get('qs-supp-edits') || '{}'); Object.keys(ed).forEach(id => { const o = out.get(+id) || Object.fromEntries(SUPP_FIELDS.map(f => [f, ''])); Object.assign(o, ed[id]); out.set(+id, o) }) } catch (e) {}
    return out;
  }

  return {
    CONFIG, store, api, sleep, fetchAll, cached, imagesOf, wantImages, hurryImages, roles, picksReady, parseCSV, loadSupp, SUPP_FIELDS,
    get token() { return token },
    setToken(t) { token = (t || '').trim(); store.set('qs-token', token) },
    isFamily: it => CONFIG.family.test(it.araw || it.a)
  };
})();
