(function () {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const msg = (t) => { $('#msg').textContent = t || ''; };
  const cfg = window.APP_CONFIG || {};

  const THEME_KEY = 'reqflow.theme';
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const btn = $('#btn-theme');
    if (btn) btn.textContent = theme === 'dark' ? 'Light Mode' : 'Dark Mode';
  }
  (function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (_e) { /* ignore */ }
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const initial = window.ReqTheme ? window.ReqTheme.resolveTheme(saved, prefersDark) : (saved || (prefersDark ? 'dark' : 'light'));
    applyTheme(initial);
    const btn = $('#btn-theme');
    if (btn) {
      btn.onclick = () => {
        const current = document.documentElement.getAttribute('data-theme') || 'light';
        const next = window.ReqTheme ? window.ReqTheme.nextTheme(current) : (current === 'dark' ? 'light' : 'dark');
        applyTheme(next);
        try { localStorage.setItem(THEME_KEY, next); } catch (_e) { /* ignore */ }
      };
    }
  })();

  fetch('/api/info').then((r) => r.json()).then((d) => {
    $('#ver').textContent = 'App Version: ' + d.version + (d.hostname ? ' | Pod: ' + d.hostname : '');
  }).catch(() => {});

  const VIEWS = ['view-landing', 'view-projects', 'view-profile', 'view-workspace'];
  let currentView = 'view-landing';

  function showView(id) {
    currentView = id;
    VIEWS.forEach((v) => $('#' + v).classList.toggle('hidden', v !== id));
    msg();
  }

  function syncNav(loggedIn) {
    $('#nav-guest').classList.toggle('hidden', loggedIn);
    $('#nav-auth').classList.toggle('hidden', !loggedIn);
  }

  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
    syncNav(false);
    showView('view-landing');
    msg('Supabase is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY.');
    return;
  }

  let db;
  try {
    db = supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  } catch (err) {
    syncNav(false);
    showView('view-landing');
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
  let loadedForUserId = null;

  function closeAllDialogs() {
    ['dlg-auth', 'dlg-project', 'dlg'].forEach((id) => {
      const d = $('#' + id);
      if (d && d.open) d.close();
    });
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
    if (res.data && res.data.session && res.data.session.user) {
      applySignedIn(res.data.session.user, true);
    } else if (authMode === 'signup') {
      msg('Account created! Check your email to confirm, or disable email confirmation in Supabase.');
    }
  };

  function clearLocalAuthStorage() {
    [localStorage, sessionStorage].forEach((store) => {
      try {
        Object.keys(store).forEach((k) => {
          if (k.startsWith('sb-') && k.includes('auth-token')) store.removeItem(k);
        });
      } catch (_e) { /* ignore */ }
    });
  }

  function applySignedOut() {
    user = null;
    loadedForUserId = null;
    profile = {};
    projects = [];
    activeProject = null;
    items = [];
    closeAllDialogs();
    syncNav(false);
    showView('view-landing');
  }

  function applySignedIn(nextUser, forceNavigate) {
    const isNewUser = !user || user.id !== nextUser.id;
    user = nextUser;
    syncNav(true);
    if (forceNavigate || currentView === 'view-landing') {
      showView('view-projects');
    }
    if (isNewUser || loadedForUserId !== nextUser.id) {
      loadedForUserId = nextUser.id;
      setTimeout(async () => {
        try {
          await Promise.all([loadProfile(), loadProjects()]);
        } catch (err) {
          msg('Could not load workspace: ' + err.message);
        }
      }, 0);
    }
  }

  $('#btn-logout').onclick = async () => {
    const btn = $('#btn-logout');
    btn.disabled = true;
    try {
      const { error } = await db.auth.signOut({ scope: 'global' });
      if (error) {
        await db.auth.signOut({ scope: 'local' }).catch(() => {});
      }
    } catch (_e) {
      await db.auth.signOut({ scope: 'local' }).catch(() => {});
    } finally {
      clearLocalAuthStorage();
      applySignedOut();
      btn.disabled = false;
    }
  };

  // Keep callback synchronous to avoid Supabase Auth Navigator Lock deadlocks
  db.auth.onAuthStateChange((event, session) => {
    const nextUser = session && session.user ? session.user : null;
    if (nextUser) {
      applySignedIn(nextUser, event === 'SIGNED_IN' && currentView === 'view-landing');
    } else if (event === 'SIGNED_OUT' || !user) {
      applySignedOut();
    }
  });

  (async function initAuth() {
    try {
      const { data } = await db.auth.getSession();
      const sessionUser = data && data.session ? data.session.user : null;
      if (sessionUser) applySignedIn(sessionUser, true);
      else applySignedOut();
    } catch (_e) {
      applySignedOut();
    }
  })();

  // --- Profile ---
  async function loadProfile() {
    if (!user) return;
    const { data } = await db.from('profiles').select('*').eq('id', user.id).maybeSingle();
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
    if (!user) return;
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
      const info = document.createElement('div');
      info.append(
        el('h3', { textContent: p.name }),
        el('p', { textContent: p.description || 'No description' })
      );
      const row = document.createElement('div');
      row.className = 'row';
      const openBtn = el('button', { textContent: 'Open SRS' });
      openBtn.onclick = () => openProject(p);
      const delBtn = el('button', { className: 'ghost del-text', textContent: 'Delete' });
      delBtn.onclick = () => deleteProject(p.id);
      row.append(openBtn, delBtn);
      card.append(info, row);
      grid.append(card);
    });
  }

  $('#proj-search').oninput = renderProjects;
  $('#btn-nav-projects').onclick = () => { loadProjects(); showView('view-projects'); };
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
    try { localStorage.removeItem('reqflow.srs.extra.' + id); } catch (_e) { /* ignore */ }
    loadProjects();
  }

  // --- Extended IEEE-830 SRS Local Fields per Project ---
  const EXTRA_FIELDS = [
    ['version', 'srs-version'],
    ['docStatus', 'srs-doc-status'],
    ['date', 'srs-date'],
    ['definitions', 'srs-definitions'],
    ['references', 'srs-references'],
    ['perspective', 'srs-perspective'],
    ['functions', 'srs-functions'],
    ['userClasses', 'srs-user-classes'],
    ['environment', 'srs-environment'],
    ['constraints', 'srs-constraints'],
    ['assumptions', 'srs-assumptions'],
    ['uiInterfaces', 'srs-ui-interfaces'],
    ['apiInterfaces', 'srs-api-interfaces'],
    ['commInterfaces', 'srs-comm-interfaces'],
    ['performance', 'srs-performance'],
    ['security', 'srs-security'],
    ['quality', 'srs-quality'],
    ['acceptance', 'srs-acceptance'],
  ];

  function todayIso() { return new Date().toISOString().slice(0, 10); }

  function defaultExtraSrs() {
    return {
      version: '1.0', docStatus: 'Draft', date: todayIso(),
      definitions: '', references: '', perspective: '', functions: '',
      userClasses: '', environment: '', constraints: '', assumptions: '',
      uiInterfaces: '', apiInterfaces: '', commInterfaces: '',
      performance: '', security: '', quality: '', acceptance: '',
    };
  }

  function loadExtraSrs(projectId) {
    try {
      const raw = localStorage.getItem('reqflow.srs.extra.' + projectId);
      return Object.assign(defaultExtraSrs(), raw ? JSON.parse(raw) : {});
    } catch (_e) {
      return defaultExtraSrs();
    }
  }

  function saveExtraSrs(projectId) {
    const data = {};
    EXTRA_FIELDS.forEach(([key, elId]) => {
      const node = $('#' + elId);
      data[key] = node ? node.value : '';
    });
    try { localStorage.setItem('reqflow.srs.extra.' + projectId, JSON.stringify(data)); } catch (_e) { /* ignore */ }
    return data;
  }

  function buildFullSrsDoc() {
    const extra = activeProject ? loadExtraSrs(activeProject.id) : defaultExtraSrs();
    return Object.assign({}, extra, {
      projectTitle: activeProject ? activeProject.name : 'Software Project',
      author: (profile.full_name || (user && user.email) || 'Software Engineer') + (profile.role ? ' (' + profile.role + ')' : ''),
      organization: profile.organization || '—',
      purpose: ($('#srs-intro') && $('#srs-intro').value) || (activeProject && activeProject.srs_intro) || '',
      scope: ($('#srs-scope') && $('#srs-scope').value) || (activeProject && activeProject.srs_scope) || '',
      nfrNotes: ($('#srs-nfr') && $('#srs-nfr').value) || (activeProject && activeProject.srs_nonfunctional) || '',
      useCases: ($('#srs-uc') && $('#srs-uc').value) || (activeProject && activeProject.srs_usecases) || '',
    });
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
    const extra = loadExtraSrs(p.id);
    EXTRA_FIELDS.forEach(([key, elId]) => {
      const node = $('#' + elId);
      if (node) node.value = extra[key] || '';
    });
    showView('view-workspace');
    switchTab('reqs');
    await loadReqs();
  }

  function switchTab(name) {
    $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
    $('#tab-reqs').classList.toggle('hidden', name !== 'reqs');
    $('#tab-srs').classList.toggle('hidden', name !== 'srs');
    $('#tab-preview').classList.toggle('hidden', name !== 'preview');
    if (name === 'preview') renderSrsPreview();
  }
  $$('.tab').forEach((t) => { t.onclick = () => switchTab(t.dataset.tab); });

  // Auto-save extra fields locally as user types
  EXTRA_FIELDS.forEach(([, elId]) => {
    const node = $('#' + elId);
    if (node) node.addEventListener('input', () => { if (activeProject) saveExtraSrs(activeProject.id); });
  });

  $('#btn-srs-sample').onclick = () => {
    if (!activeProject) return;
    const pName = activeProject.name || 'Software System';
    if (!$('#srs-intro').value.trim()) {
      $('#srs-intro').value = `This Software Requirements Specification (SRS) defines the functional and non-functional requirements for ${pName}. It provides a complete baseline for software engineers, QA testers, and stakeholders.`;
    }
    if (!$('#srs-scope').value.trim()) {
      $('#srs-scope').value = `${pName} enables users to capture, prioritize (High / Medium / Low), track workflow statuses (To do, In progress, Done), and export standardized IEEE-830 SRS documents in PDF, Word (.docx), and Markdown formats.`;
    }
    if (!$('#srs-nfr').value.trim()) {
      $('#srs-nfr').value = 'System uptime target: 99.9%. All client-server traffic encrypted over HTTPS/TLS with Supabase Row-Level Security enforced.';
    }
    if (!$('#srs-uc').value.trim()) {
      $('#srs-uc').value = 'UC-01: Manage Requirements\nActor: Software Engineer\nPrecondition: User is authenticated.\nMain Flow: Create requirement -> Assign FR/NFR & Priority -> Track status -> Export SRS.';
    }
    const defaults = {
      'srs-definitions': 'SRS: Software Requirements Specification\nFR: Functional Requirement\nNFR: Non-Functional Requirement\nRLS: Row-Level Security',
      'srs-references': '1. IEEE Std 830-1998 — Software Requirements Specifications\n2. ISO/IEC/IEEE 29148 — Requirements Engineering',
      'srs-perspective': 'Web-based client-server application backed by Supabase (PostgreSQL + Auth) and deployed via Docker / Kubernetes.',
      'srs-functions': '- User authentication and project workspace management\n- Requirement CRUD with priority (High/Medium/Low) and FR/NFR classification\n- IEEE-830 SRS builder and multi-format export',
      'srs-user-classes': '1. Software Engineer / Analyst: Authors requirements and SRS documents.\n2. QA Engineer: Verifies acceptance criteria.\n3. Product Stakeholder: Reviews high-priority scope.',
      'srs-environment': 'Modern browsers (Chrome, Edge, Firefox, Safari), Node.js 20+ / Express backend, Supabase managed PostgreSQL.',
      'srs-constraints': 'Must operate within containerized resource limits and enforce strict Row-Level Security per authenticated user.',
      'srs-assumptions': 'Users have internet access to the Supabase API endpoint and valid credentials.',
      'srs-ui-interfaces': 'Responsive web interface with accessible dialogs, priority color cues, and print-ready SRS preview.',
      'srs-api-interfaces': 'Supabase Auth & PostgREST APIs; Express /health, /api/version, /metrics, and /config.js endpoints.',
      'srs-comm-interfaces': 'HTTPS/TLS encrypted JSON over REST.',
      'srs-performance': 'Initial load < 1.5s; search, priority filtering, and document export < 500ms.',
      'srs-security': 'Authenticated access via Supabase Auth JWTs and RLS policies; secrets injected via environment variables.',
      'srs-quality': '99.9% availability via multi-replica Kubernetes pods with automated CI/CD lint and test gates.',
      'srs-acceptance': 'All High-priority requirements must be marked Done and verified before release sign-off.',
    };
    Object.entries(defaults).forEach(([id, val]) => {
      const node = $('#' + id);
      if (node && !node.value.trim()) node.value = val;
    });
    saveExtraSrs(activeProject.id);
    msg('Filled empty SRS sections with an IEEE-830 template. Click "Save SRS Sections" to persist to Supabase.');
  };

  // --- Save SRS Sections ---
  $('#form-srs').onsubmit = async (e) => {
    e.preventDefault();
    if (!activeProject) return;
    saveExtraSrs(activeProject.id);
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
    if (!activeProject) return;
    const { data, error } = await db.from('requirements')
      .select('*').eq('project_id', activeProject.id).order('created_at', { ascending: false });
    if (error) return msg('Could not load requirements: ' + error.message);
    items = data || [];
    renderReqStats();
    renderReqs();
    if (!$('#tab-preview').classList.contains('hidden')) renderSrsPreview();
  }

  function el(tag, props, ...kids) {
    const e = Object.assign(document.createElement(tag), props || {});
    kids.forEach((k) => { if (k !== null && k !== undefined) e.append(k); });
    return e;
  }

  function renderReqStats() {
    const stats = $('#req-stats');
    if (!stats) return;
    const s = window.ReqStats
      ? window.ReqStats.computeReqStats(items)
      : {
          total: items.length,
          byStatus: {
            todo: items.filter((i) => i.status === 'todo').length,
            in_progress: items.filter((i) => i.status === 'in_progress').length,
            done: items.filter((i) => i.status === 'done').length,
          },
          byPriority: {
            high: items.filter((i) => i.priority === 'high').length,
            medium: items.filter((i) => i.priority === 'medium').length,
            low: items.filter((i) => i.priority === 'low').length,
          },
          byType: {
            functional: items.filter((i) => (i.req_type || 'functional') === 'functional').length,
            non_functional: items.filter((i) => i.req_type === 'non_functional').length,
          },
          completionPct: items.length
            ? Math.round((items.filter((i) => i.status === 'done').length / items.length) * 100)
            : 0,
        };
    const fill = el('div', { className: 'stats-progress-fill' });
    fill.style.width = s.completionPct + '%';
    stats.replaceChildren(
      el('div', { className: 'stats-pills' },
        el('span', { className: 'pill', textContent: 'Total: ' + s.total }),
        el('span', { className: 'pill done', textContent: `Done: ${s.byStatus.done} (${s.completionPct}%)` }),
        el('span', { className: 'pill', textContent: `In Progress: ${s.byStatus.in_progress}` }),
        el('span', { className: 'pill', textContent: `To Do: ${s.byStatus.todo}` }),
        el('span', { className: 'pill high', textContent: 'High: ' + s.byPriority.high }),
        el('span', { className: 'pill medium', textContent: 'Medium: ' + s.byPriority.medium }),
        el('span', { className: 'pill low', textContent: 'Low: ' + s.byPriority.low }),
        el('span', { className: 'pill', textContent: `FR: ${s.byType.functional} / NFR: ${s.byType.non_functional}` })
      ),
      el('div', { className: 'stats-progress', title: `${s.completionPct}% complete` }, fill)
    );
  }

  function getFilteredReqs() {
    const q = $('#q').value.toLowerCase();
    const f = $('#flt').value;
    const fp = $('#flt-prio').value;
    const ft = $('#flt-type').value;
    return items.filter((i) =>
      (f === 'all' || i.status === f) &&
      (fp === 'all' || i.priority === fp) &&
      (ft === 'all' || (i.req_type || 'functional') === ft) &&
      (i.title + ' ' + (i.description || '')).toLowerCase().includes(q)
    );
  }

  function renderReqs() {
    const list = $('#list');
    list.replaceChildren();
    const shown = getFilteredReqs();
    if (!shown.length) list.append(el('li', {}, items.length ? 'No requirements match the current filters.' : 'No requirements yet. Add the first one above.'));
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
    const form = e.target;
    const { error } = await db.from('requirements').insert({
      project_id: activeProject.id,
      user_id: user.id,
      title: $('#title').value.trim(),
      description: $('#desc').value.trim(),
      priority: $('#prio').value,
      req_type: $('#req-type').value,
    });
    if (error) return msg('Could not add: ' + error.message);
    form.reset();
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
  $('#flt-prio').onchange = renderReqs;
  $('#flt-type').onchange = renderReqs;

  $('#btn-export-csv').onclick = () => {
    if (!activeProject || !window.ReqExport) return;
    const shown = getFilteredReqs();
    const csv = window.ReqExport.toCsv(shown);
    const slug = window.SRSExport ? window.SRSExport.slugify(activeProject.name) : 'requirements';
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${slug}-requirements.csv`);
    msg(`Exported ${shown.length} requirement(s) to CSV.`);
  };

  $('#btn-export-json').onclick = () => {
    if (!activeProject || !window.ReqExport) return;
    const shown = getFilteredReqs();
    const json = window.ReqExport.toJson(shown);
    const slug = window.SRSExport ? window.SRSExport.slugify(activeProject.name) : 'requirements';
    downloadBlob(new Blob([json], { type: 'application/json;charset=utf-8' }), `${slug}-requirements.json`);
    msg(`Exported ${shown.length} requirement(s) to JSON.`);
  };

  // --- SRS Preview & Export (PDF + Word .docx + Markdown) ---
  function getSrsFilterOpts() {
    return {
      priorities: $$('input[name="srs-prio"]:checked').map((c) => c.value),
      types: $$('input[name="srs-type"]:checked').map((c) => c.value),
      statuses: $$('input[name="srs-status"]:checked').map((c) => c.value),
      groupBy: $('#srs-group') ? $('#srs-group').value : 'priority',
    };
  }

  function renderSrsPreview() {
    const exp = window.SRSExport;
    const paper = $('#srs-document');
    if (!exp || !paper || !activeProject) return;

    const opts = getSrsFilterOpts();
    const doc = buildFullSrsDoc();
    const reqs = exp.prepareRequirements(items, opts);
    const sum = exp.summarizeRequirements(reqs);

    const countEl = $('#srs-match-count');
    if (countEl) {
      countEl.textContent = `Showing ${sum.total} of ${items.length} requirements (${sum.functional} FR, ${sum.non_functional} NFR — High: ${sum.high}, Medium: ${sum.medium}, Low: ${sum.low})`;
    }

    paper.replaceChildren();

    paper.append(
      el('div', { className: 'srs-doc-banner' },
        el('div', { className: 'srs-doc-kicker', textContent: 'SOFTWARE REQUIREMENTS SPECIFICATION (IEEE 830)' }),
        el('h1', { textContent: doc.projectTitle }),
        el('div', { className: 'srs-meta-grid' },
          el('div', {}, el('strong', { textContent: 'Version: ' }), doc.version || '1.0'),
          el('div', {}, el('strong', { textContent: 'Status: ' }), doc.docStatus || 'Draft'),
          el('div', {}, el('strong', { textContent: 'Prepared by: ' }), doc.author || '—'),
          el('div', {}, el('strong', { textContent: 'Organization: ' }), doc.organization || '—'),
          el('div', {}, el('strong', { textContent: 'Date: ' }), doc.date || exp.formatDate(new Date().toISOString()))
        )
      )
    );

    function appendGroups(groups) {
      groups.forEach((sec) => {
        const secEl = el('section', { className: 'srs-doc-sec' }, el('h2', { textContent: sec.title }));
        sec.items.forEach(([sub, body]) => {
          secEl.append(
            el('h4', { textContent: sub }),
            el('p', { className: body && body.trim() ? 'srs-pre' : 'srs-muted', textContent: (body && body.trim()) || 'Not specified yet. Edit in the SRS Document Builder tab.' })
          );
        });
        paper.append(secEl);
      });
    }

    appendGroups(exp.buildSections(doc));

    const reqSec = el('section', { className: 'srs-doc-sec' },
      el('h2', { textContent: '3. System Features & Requirements' }),
      el('div', { className: 'stats-bar' },
        el('span', { className: 'pill', textContent: `Total: ${sum.total}` }),
        el('span', { className: 'pill high', textContent: `High: ${sum.high}` }),
        el('span', { className: 'pill medium', textContent: `Medium: ${sum.medium}` }),
        el('span', { className: 'pill low', textContent: `Low: ${sum.low}` }),
        el('span', { className: 'pill', textContent: `FR: ${sum.functional} / NFR: ${sum.non_functional}` })
      )
    );

    if (!reqs.length) {
      reqSec.append(el('p', { className: 'srs-muted', textContent: 'No requirements match the selected filters.' }));
    } else {
      reqSec.append(
        el('table', { className: 'srs-table' },
          el('thead', {}, el('tr', {},
            el('th', { textContent: 'ID' }),
            el('th', { textContent: 'Type' }),
            el('th', { textContent: 'Title' }),
            el('th', { textContent: 'Priority' }),
            el('th', { textContent: 'Status' })
          )),
          el('tbody', {}, ...reqs.map((r) =>
            el('tr', {},
              el('td', { textContent: r.reqId }),
              el('td', { textContent: r.reqTypeShort }),
              el('td', { textContent: r.title }),
              el('td', {}, el('span', { className: 'prio-badge ' + r.priority, textContent: r.priorityLabel })),
              el('td', { textContent: r.statusLabel })
            )
          ))
        )
      );

      const cards = el('div', { className: 'srs-req-cards' }, ...reqs.map((r) =>
        el('article', { className: 'srs-req-card ' + r.priority },
          el('div', { className: 'srs-req-head' },
            el('strong', { textContent: `${r.reqId}: ${r.title}` }),
            el('div', { className: 'srs-req-tags' },
              el('span', { className: 'tag', textContent: r.reqTypeShort }),
              el('span', { className: 'prio-badge ' + r.priority, textContent: r.priorityLabel }),
              el('span', { className: 'prio-badge status', textContent: r.statusLabel })
            )
          ),
          el('p', { className: r.description ? 'srs-pre' : 'srs-muted', textContent: r.description || 'No detailed description provided.' })
        )
      ));
      reqSec.append(cards);
    }

    paper.append(reqSec);
    appendGroups(exp.buildPostSections(doc));
  }

  $$('input[name="srs-prio"], input[name="srs-type"], input[name="srs-status"]').forEach((cb) => {
    cb.addEventListener('change', renderSrsPreview);
  });
  if ($('#srs-group')) $('#srs-group').addEventListener('change', renderSrsPreview);

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  $('#btn-export-pdf').onclick = () => {
    if (!activeProject || !window.SRSExport) return;
    try {
      const res = window.SRSExport.exportSrsPdf(buildFullSrsDoc(), items, getSrsFilterOpts());
      if (res.usedPrintFallback) {
        switchTab('preview');
        msg('Opened print dialog to save PDF.');
      } else {
        msg('Downloaded ' + res.filename);
      }
    } catch (err) {
      msg('PDF export failed: ' + err.message);
    }
  };

  $('#btn-export-doc').onclick = () => {
    if (!activeProject || !window.SRSExport) return;
    try {
      const exp = window.SRSExport;
      const doc = buildFullSrsDoc();
      const bytes = exp.buildSrsDocxBytes(doc, items, getSrsFilterOpts());
      const filename = `${exp.slugify(doc.projectTitle)}-SRS-v${exp.slugify(doc.version || '1.0')}.docx`;
      downloadBlob(
        new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
        filename
      );
      msg('Exported Word document: ' + filename);
    } catch (err) {
      msg('Word export failed: ' + err.message);
    }
  };

  $('#btn-export-md').onclick = () => {
    if (!activeProject || !window.SRSExport) return;
    const exp = window.SRSExport;
    const doc = buildFullSrsDoc();
    const md = exp.buildSrsMarkdown(doc, items, getSrsFilterOpts());
    const filename = `${exp.slugify(doc.projectTitle)}-SRS-v${exp.slugify(doc.version || '1.0')}.md`;
    downloadBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), filename);
    msg('Exported Markdown: ' + filename);
  };

  $('#btn-print').onclick = () => {
    switchTab('preview');
    setTimeout(() => window.print(), 150);
  };
})();
