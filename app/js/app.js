/* ============================================================
   App 外壳：路由、导航、模态、搜索
   ============================================================ */
(function () {
  'use strict';
  const A = window.App;
  const { $, $$, esc, State, Settings } = A;

  const Views = window.Views = window.Views || {};

  /* ---------------- 图标 ---------------- */
  const icon = (name, cls) => A.icon(name, cls);


  /* ---------------- 导航定义 ---------------- */
  const NAV = [
    { group: '刷题', items: [
      { key: 'home', label: '首页', icon: 'home' },
      { key: 'practice', label: '练习模式', icon: 'practice' },
      { key: 'exam', label: '模拟考试', icon: 'exam' },
    ]},
    { group: '复盘', items: [
      { key: 'stats', label: '数据统计', icon: 'stats' },
      { key: 'wrong', label: '错题本', icon: 'x' },
      { key: 'fav', label: '收藏夹', icon: 'star' },
    ]},
    { group: '题库', items: [
      { key: 'bank', label: '题库管理', icon: 'bank' },
      { key: 'mnemonic', label: '速记口诀', icon: 'book' },
      { key: 'more', label: '设置与备份', icon: 'gear' },
    ]},
  ];
  const TABBAR = [
    { key: 'home', label: '首页', icon: 'home' },
    { key: 'practice', label: '练习', icon: 'practice' },
    { key: 'exam', label: '模考', icon: 'exam' },
    { key: 'stats', label: '统计', icon: 'stats' },
    { key: 'more', label: '我的', icon: 'more' },
  ];

  const ROUTES = {
    home: { title: '首页', sub: '低压电工特种作业 · 本地刷题' },
    practice: { title: '练习模式', sub: '顺序 / 随机 / 错题 / 收藏 / 考点' },
    exam: { title: '模拟考试', sub: '贴合真实考场规则' },
    stats: { title: '数据统计', sub: '正确率、薄弱考点与模考趋势' },
    wrong: { title: '错题本', sub: '做错的题自动收集' },
    fav: { title: '收藏夹', sub: '高频易混、重点标星的题' },
    bank: { title: '题库管理', sub: 'Excel 导入、编辑、备份导出' },
    mnemonic: { title: '速记口诀', sub: '来自《电工考证理论速记》' },
    more: { title: '设置与备份', sub: '界面、判题、数据' },
    search: { title: '搜索', sub: '' },
    result: { title: '考试成绩', sub: '' },
    review: { title: '试卷回看', sub: '' },
  };

  let current = 'home';
  let currentParams = null;

  function buildNav() {
    const nav = $('#nav');
    nav.innerHTML = NAV.map((g) => `
      <div class="nav-group">${esc(g.group)}</div>
      ${g.items.map((it) => `
        <button class="nav-item" data-go="${it.key}">
          ${icon(it.icon)}<span>${esc(it.label)}</span>
          <span class="badge" data-badge="${it.key}" hidden></span>
        </button>`).join('')}
    `).join('');
    nav.addEventListener('click', (e) => {
      const b = e.target.closest('[data-go]');
      if (b) { go(b.dataset.go); closeDrawer(); }
    });

    $('#tabbar').innerHTML = TABBAR.map((it) => `
      <button class="tab" data-go="${it.key}">${icon(it.icon)}<span>${esc(it.label)}</span></button>`).join('');
    $('#tabbar').addEventListener('click', (e) => {
      const b = e.target.closest('[data-go]');
      if (b) go(b.dataset.go);
    });
  }

  function refreshBadges() {
    const o = A.Stats.overview();
    const map = { wrong: o.wrongQ, fav: o.fav };
    $$('[data-badge]').forEach((el) => {
      const k = el.dataset.badge;
      const v = map[k];
      if (v) { el.textContent = v > 999 ? '999+' : v; el.hidden = false; }
      else el.hidden = true;
    });
  }
  A.refreshBadges = refreshBadges;

  function setActive(key) {
    $$('.nav-item').forEach((el) => el.classList.toggle('active', el.dataset.go === key));
    $$('.tab').forEach((el) => el.classList.toggle('active',
      el.dataset.go === key ||
      (['wrong', 'fav', 'bank', 'mnemonic'].includes(key) && el.dataset.go === 'stats')));
    document.title = (ROUTES[key] ? ROUTES[key].title : '刷题') + ' · 低压电工';
  }

  /* ---------------- 事件注册（每个路由重置一次） ---------------- */
  const handlers = { click: [], change: [], input: [] };
  A.on = function (type, fn) { (handlers[type] || handlers.click).push(fn); };
  A.resetHandlers = function () {
    Object.keys(handlers).forEach((k) => { handlers[k] = []; });
  };
  /** 取出一个不带旧监听的新根节点（用于视图内部重绘） */
  A.fresh = function (root) {
    const n = root.cloneNode(false);
    root.replaceWith(n);
    return n;
  };
  function dispatch(type, e) {
    const view = document.getElementById('view');
    if (!view || !view.contains(e.target)) return;
    const list = handlers[type] || [];
    for (const fn of list) {
      try { fn(e); } catch (err) { console.error(err); }
    }
  }
  document.addEventListener('click', (e) => dispatch('click', e));
  document.addEventListener('change', (e) => dispatch('change', e));
  document.addEventListener('input', (e) => dispatch('input', e));

  /* ---------------- 路由 ---------------- */
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    if (!h) return { key: 'home', params: {} };
    const [k, qs] = h.split('?');
    const params = {};
    (qs || '').split('&').filter(Boolean).forEach((p) => {
      const [a, b] = p.split('=');
      params[decodeURIComponent(a)] = decodeURIComponent(b || '');
    });
    return { key: k || 'home', params };
  }
  function go(key, params) {
    const qs = params ? '?' + Object.keys(params).filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
      .map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(params[k])).join('&') : '';
    const next = '#/' + key + qs;
    if (location.hash === next) render();
    else location.hash = next;
  }
  A.go = go;

  async function render() {
    const { key, params } = parseHash();
    current = key; currentParams = params;
    const v = Views[key] || Views.home;
    const meta = ROUTES[key] || { title: key, sub: '' };
    $('#pageTitle').textContent = typeof v.title === 'function' ? v.title(params) : (v.title || meta.title);
    const sub = typeof v.sub === 'function' ? v.sub(params) : (v.sub !== undefined ? v.sub : meta.sub);
    $('#pageSub').textContent = sub || '';
    setActive(key);
    const old = $('#view');
    const root = old.cloneNode(false);
    old.replaceWith(root);
    root.classList.toggle('wide', !!v.wide);
    root.innerHTML = '<div class="empty"><strong>加载中…</strong></div>';
    try {
      await v.render(root, params);
    } catch (err) {
      console.error(err);
      root.innerHTML = `<div class="card card-pad"><strong>页面出错：</strong>${esc(err.message)}</div>`;
    }
    refreshBadges();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  window.addEventListener('hashchange', render);

  /* ---------------- 模态框 ---------------- */
  let modalStack = [];
  function modal(opts) {
    const root = $('#modalRoot');
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="modal-scrim" data-close></div>
      <div class="modal ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true">
        <div class="modal-h">
          <h3>${esc(opts.title || '')}</h3>
          <button class="icon-btn" data-close aria-label="关闭">${icon('x')}</button>
        </div>
        ${opts.bodyHTML !== undefined ? `<div class="modal-b">${opts.bodyHTML}</div>` : ''}
        ${opts.footHTML !== undefined ? `<div class="modal-f">${opts.footHTML}</div>` : ''}
      </div>`;
    root.appendChild(wrap);
    root.hidden = false;
    const box = wrap.querySelector('.modal');
    const close = () => {
      wrap.remove();
      modalStack = modalStack.filter((m) => m.el !== wrap);
      if (!modalStack.length) root.hidden = true;
      if (opts.onClose) opts.onClose();
    };
    wrap.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', close));
    if (opts.onMount) opts.onMount(box, close);
    const api = { el: wrap, box, close };
    modalStack.push(api);
    const focusable = box.querySelector('input,textarea,select,button:not([data-close])');
    if (focusable) setTimeout(() => focusable.focus(), 60);
    return api;
  }
  A.modal = modal;
  A.confirm = function (opts) {
    return new Promise((res) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; res(v); } };
      modal({
        title: opts.title || '确认',
        bodyHTML: `<p style="font-size:14px;line-height:1.75">${opts.html || esc(opts.text || '')}</p>`,
        footHTML: `<button class="btn" data-close>取消</button>
          <button class="btn ${opts.danger ? 'danger' : 'primary'}" data-ok>${esc(opts.okText || '确定')}</button>`,
        onClose: () => done(false),
        onMount: (box, close) => {
          box.querySelector('[data-ok]').addEventListener('click', () => { done(true); close(); });
        },
      });
    });
  };
  A.alert = function (opts) {
    return new Promise((res) => {
      let settled = false;
      modal({
        title: opts.title || '提示',
        bodyHTML: `<p style="font-size:14px;line-height:1.8">${opts.html || esc(opts.text || '')}</p>`,
        footHTML: `<button class="btn primary" data-ok>知道了</button>`,
        onClose: () => { if (!settled) { settled = true; res(true); } },
        onMount: (box, close) => box.querySelector('[data-ok]').addEventListener('click', () => {
          if (!settled) { settled = true; res(true); }
          close();
        }),
      });
    });
  };

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalStack.length) {
      const top = modalStack[modalStack.length - 1];
      top.el.querySelector('[data-close]').click();
    }
  });

  /* ---------------- Toast ---------------- */
  function toast(msg, kind) {
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = msg;
    $('#toastRoot').appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity .25s,transform .25s';
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(() => el.remove(), 260);
    }, 1900);
  }
  A.toast = toast;

  /* ---------------- 抽屉 ---------------- */
  function openDrawer() {
    $('#sidebar').classList.add('open');
    $('#drawerScrim').hidden = false;
  }
  function closeDrawer() {
    $('#sidebar').classList.remove('open');
    $('#drawerScrim').hidden = true;
  }
  $('#drawerScrim').addEventListener('click', closeDrawer);

  /* ---------------- 全局搜索 ---------------- */
  async function openSearch(initial) {
    const m = modal({
      title: '搜索题目',
      wide: true,
      bodyHTML: `
        <div class="field" style="margin-bottom:12px">
          <input type="search" id="searchInput" placeholder="输入关键词，如：保护接地电阻 / 万用表 / 漏电保护" value="${esc(initial || '')}" autocomplete="off">
        </div>
        <div class="row wrap small" id="searchQuick" style="margin-bottom:14px">
          ${['接地电阻', '万用表', '漏电保护', '安全电压', '灭火器', '特种作业', '接触器', '绝缘'].map((k) =>
            `<button class="chip" data-kw="${esc(k)}">${esc(k)}</button>`).join('')}
        </div>
        <div id="searchResult" class="stack"></div>`,
      onMount: (box) => {
        const input = box.querySelector('#searchInput');
        const out = box.querySelector('#searchResult');
        let timer = null;
        const run = async () => {
          const kw = input.value.trim();
          if (!kw) { out.innerHTML = `<div class="empty">${icon('search')}<strong>输入关键词开始搜索</strong><span class="tiny">支持题干、选项、解析全文检索</span></div>`; return; }
          const all = await A.DB.all('q');
          const kws = kw.split(/\s+/).filter(Boolean);
          const hits = all.filter((q) => {
            const hay = q.stem + ' ' + q.options.join(' ') + ' ' + q.analysis + ' ' + q.tag;
            return kws.every((k) => hay.includes(k));
          });
          out.innerHTML = hits.length
            ? `<div class="tiny muted">共 ${hits.length} 题，显示前 30 条</div>` + hits.slice(0, 30).map((q) => `
                <button class="entry" data-open="${q.id}">
                  <span class="badge ${A.TYPE_CLASS[q.type]}">${A.TYPE_LABEL[q.type]}</span>
                  <span class="entry-body"><strong style="font-weight:520;font-size:13.5px">${esc(q.stem.slice(0, 90))}${q.stem.length > 90 ? '…' : ''}</strong>
                  <span>${esc(q.tag)} · 答案 ${esc(q.type === 'judge' ? (q.answer === 'T' ? '正确' : '错误') : q.answer)}</span></span>
                  ${icon('arrowR')}
                </button>`).join('')
            : `<div class="empty">${icon('search')}<strong>没有找到相关题目</strong><span class="tiny">换个关键词试试</span></div>`;
        };
        input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 200); });
        box.querySelector('#searchQuick').addEventListener('click', (e) => {
          const b = e.target.closest('[data-kw]');
          if (b) { input.value = b.dataset.kw; run(); }
        });
        out.addEventListener('click', (e) => {
          const b = e.target.closest('[data-open]');
          if (b) { m.close(); go('search', { id: b.dataset.open }); }
        });
        if (input.value) run();
        else run();
      },
    });
  }
  A.openSearch = openSearch;

  /* ---------------- 主题/字号 ---------------- */
  function syncThemeBtn() {
    const t = document.documentElement.getAttribute('data-theme');
    $('#btnTheme').innerHTML = icon(t === 'dark' ? 'sun' : 'moon');
  }
  $('#btnTheme').addEventListener('click', async () => {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    await Settings.set({ theme: dark ? 'light' : 'dark' });
    syncThemeBtn();
  });

  const FONT_STEPS = [90, 100, 112, 125, 140];
  $('#btnFont').addEventListener('click', async () => {
    const cur = State.settings.fontScale;
    let i = FONT_STEPS.indexOf(cur);
    i = (i + 1) % FONT_STEPS.length;
    await Settings.set({ fontScale: FONT_STEPS[i] });
    toast('字号 ' + FONT_STEPS[i] + '%');
  });

  $('#btnSearch').addEventListener('click', () => openSearch());
  $('#btnMenu').addEventListener('click', openDrawer);

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); openSearch(); }
  });

  /* ---------------- 启动 ---------------- */
  async function start() {
    buildNav();
    await A.boot();
    syncThemeBtn();
    if (!location.hash) location.replace('#/home');
    await render();
    // 让全局按钮状态一致
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-go]');
      if (b && b.closest('#modalRoot')) { /* 模态内跳转由各自处理 */ }
    });
  }
  A.start = start;
  A.rerender = render;
  A.currentRoute = () => ({ key: current, params: currentParams });

  start();
})();
