(function () {
  const $ = (s) => document.querySelector(s);
  const msg = (t) => { $('#msg').textContent = t || ''; };
  const cfg = window.APP_CONFIG || {};
  fetch('/api/version').then((r) => r.json()).then((d) => { $('#ver').textContent = 'App Version: ' + d.version; });
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) { msg('Supabase is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY.'); return; }
  let db;
  try {
    db = supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  } catch (err) {
    msg('Invalid Supabase configuration: ' + err.message);
    return;
  }
  const T = 'requirements';
  let items = [], editId = null;

  async function load() {                       // READ
    const { data, error } = await db.from(T).select('*').order('created_at', { ascending: false });
    if (error) return msg('Could not load requirements: ' + error.message);
    items = data; msg(); render();
  }
  async function create(row) { const { error } = await db.from(T).insert(row); if (error) { msg('Could not add: ' + error.message); return false; } await load(); return true; }          // CREATE
  async function update(id, patch) { const { error } = await db.from(T).update(patch).eq('id', id); if (error) msg('Could not save: ' + error.message); else load(); } // UPDATE
  async function remove(id) { if (!confirm('Delete this requirement?')) return; const { error } = await db.from(T).delete().eq('id', id); if (error) msg('Could not delete: ' + error.message); else load(); } // DELETE

  function el(tag, props, ...kids) { const e = Object.assign(document.createElement(tag), props); kids.forEach((k) => e.append(k)); return e; }
  function render() {
    const q = $('#q').value.toLowerCase(), f = $('#flt').value, list = $('#list');
    list.replaceChildren();
    const shown = items.filter((i) => (f === 'all' || i.status === f) && (i.title + ' ' + (i.description || '')).toLowerCase().includes(q));
    if (!shown.length) list.append(el('li', {}, 'No requirements yet. Add the first one above.'));
    shown.forEach((i) => {
      const st = el('select', { value: i.status }, ...[['todo', 'To do'], ['in_progress', 'In progress'], ['done', 'Done']].map(([v, l]) => el('option', { value: v, textContent: l, selected: v === i.status })));
      st.onchange = () => update(i.id, { status: st.value });
      const ed = el('button', { className: 'ghost', textContent: 'Edit' });
      ed.onclick = () => { editId = i.id; $('#e-title').value = i.title; $('#e-desc').value = i.description || ''; $('#e-prio').value = i.priority; $('#dlg').showModal(); };
      const dl = el('button', { className: 'del', textContent: 'Delete' }); dl.onclick = () => remove(i.id);
      list.append(el('li', { className: i.priority + ' ' + i.status }, el('h3', { textContent: i.title }), el('p', { textContent: (i.description || 'No details') + ' (' + i.priority + ' priority)' }), el('div', { className: 'acts' }, st, ed, dl)));
    });
  }
  $('#add').onsubmit = async (e) => { e.preventDefault(); const form = e.target; if (await create({ title: $('#title').value.trim(), description: $('#desc').value.trim(), priority: $('#prio').value })) form.reset(); };
  $('#edit').onsubmit = () => update(editId, { title: $('#e-title').value.trim(), description: $('#e-desc').value.trim(), priority: $('#e-prio').value });
  $('#cancel').onclick = () => $('#dlg').close();
  $('#q').oninput = render; $('#flt').onchange = render;
  load();
})();
