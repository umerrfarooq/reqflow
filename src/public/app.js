(function () {
  const $ = (s) => document.querySelector(s);
  const msg = (t) => { $('#msg').textContent = t || ''; };
  const cfg = window.APP_CONFIG || {};

  // Version check (Task 2.5)
  fetch('/api/version').then((r) => r.json()).then((d) => {
    $('#ver').textContent = 'App Version: ' + d.version;
  }).catch(() => {});

  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
    msg('Supabase is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY.');
    return;
  }

  let db;
  try {
    db = supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  } catch (err) {
    msg('Invalid Supabase configuration: ' + err.message);
    return;
  }

  let user = null;
  let profile = {};
  let projects = [];
  let activeProject = null;
  let items = [];
  let editId = null;
  let authMode = 'login';

  // --- View Switcher ---
  function showView(id) {
    ['view-landing', 'view-projects', 'view-profile', 'view-workspace'].forEach((v) => {
      $('#' + v).classList.toggle('hidden', v !== id);
    });
    msg();
  }

  // --- Authentication ---
  function openAuth(mode) {
    authMode = mode;
    $('#auth-msg').textContent = '';
    $('#auth-title').textContent = mode === 'login' ? 'Log in to ReqFlow' : 'Create your account';
    $('#btn-auth-submit').textContent = mode === 'login' ? 'Log in' : 'Sign up';
    $('#auth-toggle').textContent = mode === 'login' ? 'Need an account? Sign up' : 'Already have an account? Log in';
    $('#dlg-auth').showModal();
  }

  $('#btn-show-login').onclick = () => openAuth('login');
  $('#landing-login').onclick = () => openAuth('login');
  $('#btn-show-signup').onclick = () => openAuth('signup');
  $('#landing-start').onclick = () => openAuth('signup');
  $('#btn-auth-cancel').onclick = () => $('#dlg-auth').close();
  $('#auth-toggle').onclick = (e) => { e.preventDefault(); openAuth(authMode === 'login' ? 'signup' : 'login'); };

  $('#form-auth').onsubmit = async (e) => {
    e.preventDefault();
    const email = $('#auth-email').value.trim();
    const password = $('#auth-pass').value;
    $('#auth-msg').textContent = 'Processing...';
    const res = authMode === 'login'
      ? await db.auth.signInWithPassword({ email, password })
      : await db.auth.signUp({ email, password });
    if (res.error) { $('#auth-msg').textContent = res.error.message; return; }
    $('#dlg-auth').close();
    $('#form-auth').reset();
    if (authMode === 'signup' && !res.data.session) {
      msg('Account created! Check your email to confirm, or disable email confirmation in Supabase.');
    }
  };

  $('#btn-logout').onclick = async () => {
    await db.auth.signOut();
  };

  db.auth.onAuthStateChange(async (_event, session) => {
    user = session?.user || null;
    $('#nav-guest').classList.toggle('hidden', !!user);
    $('#nav-auth').classList.toggle('hidden', !user);
    if (user) {
      await loadProfile();
      await loadProjects();
      showView('view-projects');
    } else {
      showView('view-landing');
    }
  });

  // --- Profile ---
  async function loadProfile() {
    const { data } = await db.from('profiles').select('*').eq('id', user.id).single();
    profile = data || {};
    $('#profile-email').textContent = 'Account Email: ' + user.email;
    $('#prof-name').value = profile.full_name || '';
    $('#prof-role').value = profile.role || 'Software Engineer';
    $('#prof-org').value = profile.organization || '';
    $('#welcome-user').textContent = 'Welcome, ' + (profile.full_name || user.email);
  }

  $('#btn-nav-profile').onclick = () => showView('view-profile');
  $('#btn-prof-back').onclick = () => showView('view-projects');
  $('#form-profile').onsubmit = async (e) => {
    e.preventDefault();
    const payload = {
      id: user.id,
      full_name: $('#prof-name').value.trim(),
      role: $('#prof-role').value.trim(),
      organization: $('#prof-org').value.trim(),
      updated_at: new Date().toISOString(),
    };
    const { error } = await db.from('profiles').upsert(payload);
    if (error) return msg('Profile save failed: ' + error.message);
    profile = payload;
    $('#welcome-user').textContent = 'Welcome, ' + (profile.full_name || user.email);
    msg('Profile saved successfully.');
  };

  // --- Projects CRUD ---
  async function loadProjects() {
    const { data, error } = await db.from('projects').select('*').order('created_at', { ascending: false });
    if (error) return msg('Could not load projects: ' + error.message);
    projects = data || [];
    renderProjects();
  }

  function renderProjects() {
    const q = $('#proj-search').value.toLowerCase();
    const grid = $('#projects-grid');
    grid.replaceChildren();
    const shown = projects.filter((p) => (p.name + ' ' + (p.description || '')).toLowerCase().includes(q));
    if (!shown.length) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = 'No projects found. Click "+ New Project" to create one.';
      grid.append(empty);
      return;
    }
    shown.forEach((p) => {
      const card = document.createElement('div');
      card.className = 'card proj-card';
      card.innerHTML = `<div><h3>${esc(p.name)}</h3><p>${esc(p.description || 'No description')}</p></div>`;
      const row = document.createElement('div');
      row.className = 'row';
      const openBtn = document.createElement('button');
      openBtn.textContent = 'Open SRS';
      openBtn.onclick = () => openProject(p);
      const delBtn = document.createElement('button');
      delBtn.className = 'ghost del-text';
      delBtn.textContent = 'Delete';
      delBtn.onclick = () => deleteProject(p.id);
      row.append(openBtn, delBtn);
      card.append(row);
      grid.append(card);
    });
  }

  $('#proj-search').oninput = renderProjects;
  $('#btn-nav-projects').onclick = () => showView('view-projects');
  $('#nav-brand').onclick = () => showView(user ? 'view-projects' : 'view-landing');
  $('#btn-back-projects').onclick = () => { loadProjects(); showView('view-projects'); };
  $('#btn-open-new-project').onclick = () => $('#dlg-project').showModal();
  $('#btn-proj-cancel').onclick = () => $('#dlg-project').close();

  $('#form-new-project').onsubmit = async (e) => {
    e.preventDefault();
    const { error } = await db.from('projects').insert({
      user_id: user.id,
      name: $('#new-proj-name').value.trim(),
      description: $('#new-proj-desc').value.trim(),
    });
    if (error) return msg('Could not create project: ' + error.message);
    $('#dlg-project').close();
    $('#form-new-project').reset();
    loadProjects();
  };

  async function deleteProject(id) {
    if (!confirm('Delete this project and all its requirements?')) return;
    const { error } = await db.from('projects').delete().eq('id', id);
    if (error) return msg('Delete failed: ' + error.message);
    loadProjects();
  }

  // --- Workspace & Tabs ---
  async function openProject(p) {
    activeProject = p;
    $('#ws-proj-name').textContent = p.name;
    $('#ws-proj-desc').textContent = p.description || '';
    $('#srs-intro').value = p.srs_intro || '';
    $('#srs-scope').value = p.srs_scope || '';
    $('#srs-nfr').value = p.srs_nonfunctional || '';
    $('#srs-uc').value = p.srs_usecases || '';
    showView('view-workspace');
    switchTab('reqs');
    await loadReqs();
  }

  function switchTab(name) {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
    $('#tab-reqs').classList.toggle('hidden', name !== 'reqs');
    $('#tab-srs').classList.toggle('hidden', name !== 'srs');
    $('#tab-preview').classList.toggle('hidden', name !== 'preview');
    if (name === 'preview') renderSrsPreview();
  }
  document.querySelectorAll('.tab').forEach((t) => { t.onclick = () => switchTab(t.dataset.tab); });

  // --- Save SRS Sections ---
  $('#form-srs').onsubmit = async (e) => {
    e.preventDefault();
    const patch = {
      srs_intro: $('#srs-intro').value,
      srs_scope: $('#srs-scope').value,
      srs_nonfunctional: $('#srs-nfr').value,
      srs_usecases: $('#srs-uc').value,
    };
    const { error } = await db.from('projects').update(patch).eq('id', activeProject.id);
    if (error) return msg('Could not save SRS: ' + error.message);
    Object.assign(activeProject, patch);
    msg('SRS sections saved.');
  };

  // --- Requirements CRUD ---
  async function loadReqs() {
    const { data, error } = await db.from('requirements')
      .select('*').eq('project_id', activeProject.id).order('created_at', { ascending: false });
    if (error) return msg('Could not load requirements: ' + error.message);
    items = data || [];
    renderReqs();
  }

  function el(tag, props, ...kids) {
    const e = Object.assign(document.createElement(tag), props);
    kids.forEach((k) => e.append(k));
    return e;
  }

  function renderReqs() {
    const q = $('#q').value.toLowerCase(), f = $('#flt').value, list = $('#list');
    list.replaceChildren();
    const shown = items.filter((i) => (f === 'all' || i.status === f) && (i.title + ' ' + (i.description || '')).toLowerCase().includes(q));
    if (!shown.length) list.append(el('li', {}, 'No requirements yet. Add the first one above.'));
    shown.forEach((i) => {
      const st = el('select', { value: i.status },
        ...[['todo', 'To do'], ['in_progress', 'In progress'], ['done', 'Done']].map(([v, l]) =>
          el('option', { value: v, textContent: l, selected: v === i.status })));
      st.onchange = () => updateReq(i.id, { status: st.value });
      const ed = el('button', { className: 'ghost', textContent: 'Edit' });
      ed.onclick = () => {
        editId = i.id;
        $('#e-title').value = i.title;
        $('#e-desc').value = i.description || '';
        $('#e-prio').value = i.priority;
        $('#e-type').value = i.req_type || 'functional';
        $('#dlg').showModal();
      };
      const dl = el('button', { className: 'del', textContent: 'Delete' });
      dl.onclick = () => removeReq(i.id);
      const badge = el('span', { className: 'tag', textContent: (i.req_type === 'non_functional' ? 'NFR' : 'FR') });
      const h3 = el('h3', { textContent: i.title });
      h3.append(badge);
      list.append(el('li', { className: i.priority + ' ' + i.status },
        h3,
        el('p', { textContent: (i.description || 'No details') + ' (' + i.priority + ' priority)' }),
        el('div', { className: 'acts' }, st, ed, dl)));
    });
  }

  async function updateReq(id, patch) {
    const { error } = await db.from('requirements').update(patch).eq('id', id);
    if (error) msg('Could not save: ' + error.message); else loadReqs();
  }
  async function removeReq(id) {
    if (!confirm('Delete this requirement?')) return;
    const { error } = await db.from('requirements').delete().eq('id', id);
    if (error) msg('Could not delete: ' + error.message); else loadReqs();
  }

  $('#add').onsubmit = async (e) => {
    e.preventDefault();
    const { error } = await db.from('requirements').insert({
      project_id: activeProject.id,
      user_id: user.id,
      title: $('#title').value.trim(),
      description: $('#desc').value.trim(),
      priority: $('#prio').value,
      req_type: $('#req-type').value,
    });
    if (error) return msg('Could not add: ' + error.message);
    e.target.reset();
    loadReqs();
  };
  $('#edit').onsubmit = () => updateReq(editId, {
    title: $('#e-title').value.trim(),
    description: $('#e-desc').value.trim(),
    priority: $('#e-prio').value,
    req_type: $('#e-type').value,
  });
  $('#cancel').onclick = () => $('#dlg').close();
  $('#q').oninput = renderReqs;
  $('#flt').onchange = renderReqs;

  // --- SRS Preview & Export (PDF + Word .doc) ---
  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function buildSrsHtml() {
    const fr = items.filter((i) => i.req_type !== 'non_functional');
    const nfr = items.filter((i) => i.req_type === 'non_functional');
    const rows = (arr, prefix) => arr.length
      ? arr.map((r, idx) => `<tr><td>${prefix}-${idx + 1}</td><td><strong>${esc(r.title)}</strong></td><td>${esc(r.description || '-')}</td><td>${esc(r.priority)}</td><td>${esc(r.status)}</td></tr>`).join('')
      : `<tr><td colspan="5">No items documented yet.</td></tr>`;

    return `
      <h1>Software Requirements Specification (SRS)</h1>
      <p><strong>Project:</strong> ${esc(activeProject.name)}<br>
      <strong>Prepared by:</strong> ${esc(profile.full_name || user.email)} (${esc(profile.role || 'Engineer')})<br>
      <strong>Organization:</strong> ${esc(profile.organization || 'N/A')}<br>
      <strong>Date:</strong> ${new Date().toLocaleDateString()}</p>

      <h2>1. Introduction</h2>
      <p>${esc(activeProject.srs_intro || 'Not specified yet. Edit in the SRS Document Builder tab.').replace(/\n/g, '<br>')}</p>

      <h2>2. Project Scope</h2>
      <p>${esc(activeProject.srs_scope || 'Not specified yet.').replace(/\n/g, '<br>')}</p>

      <h2>3. Functional Requirements</h2>
      <table class="srs-table">
        <thead><tr><th>ID</th><th>Title</th><th>Description</th><th>Priority</th><th>Status</th></tr></thead>
        <tbody>${rows(fr, 'FR')}</tbody>
      </table>

      <h2>4. Non-Functional Requirements</h2>
      <p>${esc(activeProject.srs_nonfunctional || '').replace(/\n/g, '<br>')}</p>
      <table class="srs-table">
        <thead><tr><th>ID</th><th>Title</th><th>Description</th><th>Priority</th><th>Status</th></tr></thead>
        <tbody>${rows(nfr, 'NFR')}</tbody>
      </table>

      <h2>5. Use Cases</h2>
      <p>${esc(activeProject.srs_usecases || 'Not specified yet.').replace(/\n/g, '<br>')}</p>
    `;
  }

  function renderSrsPreview() {
    $('#srs-document').innerHTML = buildSrsHtml();
  }

  // Export PDF (via browser print dialog -> Save as PDF)
  $('#btn-export-pdf').onclick = () => {
    switchTab('preview');
    setTimeout(() => window.print(), 150);
  };

  // Export Word (.doc)
  $('#btn-export-doc').onclick = () => {
    const html = `<html><head><meta charset="utf-8"><style>
      body{font-family:Calibri,Arial,sans-serif;line-height:1.5}
      h1{border-bottom:2px solid #14213d;padding-bottom:6px}
      h2{color:#0f766e;margin-top:18px}
      table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:6px;text-align:left}
    </style></head><body>${buildSrsHtml()}</body></html>`;
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${activeProject.name.replace(/\s+/g, '_')}_SRS.doc`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
})();