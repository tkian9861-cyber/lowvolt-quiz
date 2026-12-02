/* ============================================================
   模拟考试
   ============================================================ */
(function () {
  'use strict';
  const A = window.App;
  const { $, $$, esc, State, icon, TYPE_LABEL, TYPE_CLASS, DIFF_LABEL, LETTERS, judge } = A;
  const Views = window.Views = window.Views || {};

  const E = {
    active: false,
    id: '', qids: [], answers: {}, flags: {}, idx: 0,
    startedAt: 0, endsAt: 0, minutes: 120, total: 100, pass: 80,
    timer: null, submitted: false,
  };

  const TYPE_ORDER = ['single', 'multi', 'judge'];

  /* ---------------- 组卷 ---------------- */
  async function buildPaper(cfg) {
    const all = await A.DB.all('q');
    const byType = { single: [], multi: [], judge: [] };
    all.forEach((q) => { if (byType[q.type]) byType[q.type].push(q); });
    const want = cfg.dist; // {single, multi, judge}
    let picked = [];
    let short = [];
    TYPE_ORDER.forEach((t) => {
      const pool = cfg.shuffle ? A.shuffle(byType[t]) : byType[t].slice().sort((a, b) => a.id - b.id);
      const n = Math.min(want[t] || 0, pool.length);
      if (n < (want[t] || 0)) short.push(TYPE_LABEL[t]);
      picked = picked.concat(pool.slice(0, n));
    });
    if (!cfg.shuffle) picked.sort((a, b) => a.id - b.id);
    else {
      // 保持题型分组顺序（贴近真实卷面），组内已打乱
      const order = { single: 0, multi: 1, judge: 2 };
      picked.sort((a, b) => order[a.type] - order[b.type]);
    }
    return { picked: picked.slice(0, cfg.total), short };
  }

  /* ---------------- 考试主页 ---------------- */
  Views.exam = {
    title: '模拟考试',
    sub: (p) => (p.tab === 'history' ? '历次模考记录' : '100 题 · 120 分钟 · 80 分及格'),
    async render(root, params) {
      if (params.id) return renderReview(root, params.id, params.only);
      if (params.resume) {
        const ok = await restoreExam();
        if (ok) return renderExam(root);
      }
      if (E.active && !E.submitted) return renderExam(root);
      if (params.tab === 'history') return renderHistory(root);
      return renderSetup(root);
    },
  };

  async function renderSetup(root) {
    A.resetHandlers();
    const s = State.settings;
    const total = State.total;
    // 未完成的考试（刷新/关闭页面后仍可继续）
    const pending = await A.DB.get('kv', 'examState');
    const pendingValid = pending && pending.v && pending.v.qids && pending.v.endsAt > Date.now();
    const defTotal = Math.min(s.examCount || 100, total);
    // 默认配比按真实卷面比例（单选 30% / 多选 10% / 判断 60%），随题量等比缩放
    const base = { single: Math.round(defTotal * 0.3), multi: Math.round(defTotal * 0.1), judge: 0 };
    base.judge = defTotal - base.single - base.multi;
    const def = {
      total: defTotal,
      minutes: s.examMinutes || 120,
      pass: s.passScore || 80,
      dist: base,
    };
    if (State.typeCount.multi === 0) {
      def.dist = { single: Math.round(defTotal * 0.35), multi: 0, judge: defTotal - Math.round(defTotal * 0.35) };
    }
    const last = State.exams[0];
    const avg = State.exams.length
      ? Math.round(State.exams.slice(0, 10).reduce((a, e) => a + e.score, 0) / Math.min(10, State.exams.length))
      : null;

    root.innerHTML = `
      <div class="stack">
        ${pendingValid ? `<section class="card card-pad" style="border-color:var(--brand)">
          <div class="row wrap" style="gap:12px">
            <span class="entry-ico brand">${icon('clock')}</span>
            <div style="flex:1;min-width:180px">
              <strong style="font-size:14.5px">有一场考试还没交卷</strong>
              <div class="tiny muted">共 ${pending.v.qids.length} 题 · 剩余 ${A.fmtTime(Math.max(0, (pending.v.endsAt - Date.now()) / 1000))} · 已答 ${Object.keys(pending.v.answers || {}).filter((k) => pending.v.answers[k]).length} 题</div>
            </div>
            <button class="btn" data-act="dropPending">放弃</button>
            <button class="btn primary" data-act="resumePending">继续考试</button>
          </div>
        </section>` : ''}
        <div class="grid g2">
          <section class="card card-pad">
            <h3 style="font-size:15px;margin-bottom:4px">开始一场模考</h3>
            <p class="tiny muted" style="margin-bottom:16px">按真实考场规则：限时作答、过程中不显示解析、交卷后统一出分。</p>
            <div class="stack">
              <div class="grid g2">
                <div class="field"><label>题目数量</label><input type="number" id="cfgTotal" min="10" max="${total}" value="${def.total}"></div>
                <div class="field"><label>考试时长（分钟）</label><input type="number" id="cfgMin" min="5" max="300" value="${def.minutes}"></div>
              </div>
              <div class="grid g2">
                <div class="field"><label>及格分数</label><input type="number" id="cfgPass" min="1" max="100" value="${def.pass}"></div>
                <div class="field"><label>题目顺序</label>
                  <select id="cfgShuffle">
                    <option value="1">随机打乱（推荐）</option>
                    <option value="0">按题库顺序</option>
                  </select>
                </div>
              </div>
              <div class="field"><label>题型配比（合计应等于题目数量）</label>
                <div class="grid g3">
                  <div class="field"><label style="font-weight:400" class="tiny">单选</label><input type="number" id="cfgSingle" min="0" value="${def.dist.single}"></div>
                  <div class="field"><label style="font-weight:400" class="tiny">多选</label><input type="number" id="cfgMulti" min="0" value="${def.dist.multi}"></div>
                  <div class="field"><label style="font-weight:400" class="tiny">判断</label><input type="number" id="cfgJudge" min="0" value="${def.dist.judge}"></div>
                </div>
              </div>
              <label class="row small" style="gap:10px;cursor:pointer">
                <span class="switch ${s.examNoCopy ? 'on' : ''}" id="cfgNoCopy"></span>
                <span>禁止复制题干（考试防作弊）</span>
              </label>
              <button class="btn primary lg block" data-act="start">${icon('exam')} 开始考试</button>
              <p class="tiny muted">题库现有 ${total} 题：单选 ${State.typeCount.single} · 多选 ${State.typeCount.multi} · 判断 ${State.typeCount.judge}</p>
            </div>
          </section>

          <div class="stack">
            <section class="card card-pad">
              <div class="row" style="margin-bottom:12px"><h3 style="font-size:14.5px;flex:1">我的模考</h3>
                <button class="btn sm ghost" data-act="history">全部记录</button></div>
              <div class="grid g2">
                <div><div class="tiny muted">考试次数</div><div style="font-size:22px;font-weight:660" class="mono">${State.exams.length}</div></div>
                <div><div class="tiny muted">近 10 次平均</div><div style="font-size:22px;font-weight:660" class="mono">${avg == null ? '—' : avg}</div></div>
              </div>
              ${last ? `<div class="list-row" style="margin-top:12px">
                <span class="badge ${last.pass ? 'ok' : 'bad'}">${last.pass ? '及格' : '未及格'}</span>
                <span class="bold mono">${last.score} 分</span>
                <span class="muted tiny">${A.fmtDate(last.at)}</span>
                <span class="spacer"></span>
                <button class="btn sm" data-review="${last.id}">回看</button>
              </div>` : `<p class="tiny muted" style="margin-top:12px">还没有考试记录。</p>`}
            </section>

            <section class="card card-pad small" style="color:var(--text-2)">
              <h3 style="font-size:14px;margin-bottom:8px">考试规则</h3>
              <p>· 单选题、判断题：答对得 1 分，答错 0 分。</p>
              <p>· <strong>多选题：必须与标准答案完全一致才得分，漏选、错选都 0 分。</strong></p>
              <p>· 总分 = 答对题数 ÷ 题量 × 100，四舍五入。</p>
              <p>· 作答过程中可随时标记题目、跳转答题卡；支持断点续考。</p>
              <p>· 倒计时按真实时间计算，切换后台或锁屏不会暂停。</p>
            </section>
          </div>
        </div>
      </div>`;

    let noCopy = s.examNoCopy;
    const nc = root.querySelector('#cfgNoCopy');
    nc.addEventListener('click', () => { noCopy = !noCopy; nc.classList.toggle('on', noCopy); });

    const resumeBtn = root.querySelector('[data-act=resumePending]');
    if (resumeBtn) resumeBtn.addEventListener('click', async () => {
      const ok = await restoreExam();
      if (ok) { renderExam(document.getElementById('view')); A.toast('已恢复未完成的考试'); }
      else A.toast('这场考试已超时', 'bad');
    });
    const dropBtn = root.querySelector('[data-act=dropPending]');
    if (dropBtn) dropBtn.addEventListener('click', async () => {
      if (!await A.confirm({ title: '放弃考试', text: '这场考试的作答记录将被清除，确定放弃？', danger: true, okText: '放弃' })) return;
      await A.DB.del('kv', 'examState');
      A.rerender();
    });

    // 题量变化时按原比例自动分配题型配比，减少手动调整
    const cfgTotalEl = root.querySelector('#cfgTotal');
    cfgTotalEl.addEventListener('change', () => {
      const total = A.clamp(+cfgTotalEl.value || 100, 5, State.total);
      cfgTotalEl.value = total;
      const sEl = root.querySelector('#cfgSingle'), mEl = root.querySelector('#cfgMulti'), jEl = root.querySelector('#cfgJudge');
      const base = (+sEl.value || 0) + (+mEl.value || 0) + (+jEl.value || 0) || 100;
      const r = total / base;
      let a = Math.round((+sEl.value || 0) * r);
      let b = Math.round((+mEl.value || 0) * r);
      let c = total - a - b;
      if (c < 0) { c = 0; b = Math.max(0, total - a); }
      sEl.value = a; mEl.value = b; jEl.value = c;
    });

    root.querySelector('[data-act=start]').addEventListener('click', async () => {
      const cfg = {
        total: A.clamp(+root.querySelector('#cfgTotal').value || 100, 5, State.total),
        minutes: A.clamp(+root.querySelector('#cfgMin').value || 120, 1, 600),
        pass: A.clamp(+root.querySelector('#cfgPass').value || 80, 1, 100),
        shuffle: root.querySelector('#cfgShuffle').value === '1',
        dist: {
          single: Math.max(0, +root.querySelector('#cfgSingle').value || 0),
          multi: Math.max(0, +root.querySelector('#cfgMulti').value || 0),
          judge: Math.max(0, +root.querySelector('#cfgJudge').value || 0),
        },
      };
      const sum = cfg.dist.single + cfg.dist.multi + cfg.dist.judge;
      if (sum !== cfg.total) {
        const ok = await A.confirm({
          title: '题型配比不一致',
          html: `题型合计 ${sum} 题，与题目数量 ${cfg.total} 不一致。是否按比例自动调整？`,
          okText: '自动调整',
        });
        if (!ok) return;
        const r = cfg.total / (sum || 1);
        cfg.dist = {
          single: Math.round(cfg.dist.single * r),
          multi: Math.round(cfg.dist.multi * r),
          judge: Math.round(cfg.dist.judge * r),
        };
        const dsum = cfg.dist.single + cfg.dist.multi + cfg.dist.judge;
        cfg.dist.single += cfg.total - dsum;
      }
      const { picked, short } = await buildPaper(cfg);
      if (!picked.length) return A.toast('题库为空，无法组卷', 'bad');
      if (short.length) A.toast('部分题型题量不足：' + short.join('、'), 'bad');
      startExam(picked, cfg, noCopy);
      await A.Settings.set({ examCount: cfg.total, examMinutes: cfg.minutes, passScore: cfg.pass });
      renderExam(document.getElementById('view'));
    });
  }

  function updateHash() {
    if (location.hash !== '#/exam') location.hash = '#/exam';
  }

  function startExam(picked, cfg, noCopy) {
    E.active = true; E.submitted = false;
    E.id = A.uid();
    E.qids = picked.map((q) => q.id);
    E.answers = {}; E.flags = {};
    E.idx = 0;
    E.minutes = cfg.minutes;
    E.total = picked.length;
    E.pass = cfg.pass;
    E.noCopy = !!noCopy;
    E.startedAt = Date.now();
    E.endsAt = E.startedAt + cfg.minutes * 60000;
    E.qStart = Date.now();
    E.qmap = new Map(picked.map((q) => [q.id, q]));
    E.savedAt = 0;
    saveExamState();
  }

  async function saveExamState() {
    await A.DB.put('kv', {
      k: 'examState',
      v: {
        id: E.id, qids: E.qids, answers: E.answers, flags: E.flags, idx: E.idx,
        startedAt: E.startedAt, endsAt: E.endsAt, minutes: E.minutes, pass: E.pass,
        total: E.total, noCopy: E.noCopy,
      },
    });
  }

  async function restoreExam() {
    const row = await A.DB.get('kv', 'examState');
    if (!row || !row.v || !row.v.qids || !row.v.qids.length) return false;
    const v = row.v;
    if (v.endsAt && v.endsAt < Date.now() - 1000) return false; // 已过期
    Object.assign(E, {
      active: true, submitted: false, id: v.id, qids: v.qids, answers: v.answers || {},
      flags: v.flags || {}, idx: v.idx || 0, startedAt: v.startedAt, endsAt: v.endsAt,
      minutes: v.minutes, pass: v.pass, total: v.total, noCopy: v.noCopy,
    });
    const qs = await A.DB.all('q');
    E.qmap = new Map(qs.filter((q) => E.qids.includes(q.id)).map((q) => [q.id, q]));
    return true;
  }
  A.restoreExam = restoreExam;
  A.hasActiveExam = () => E.active && !E.submitted;
  A.exitExam = async () => {
    E.active = false; E.submitted = true;
    if (E.timer) clearInterval(E.timer);
    await A.DB.del('kv', 'examState');
  };

  /* ---------------- 考试界面 ---------------- */
  function renderExam(root) {
    A.resetHandlers();
    if (!E.qmap) return;
    const q = E.qmap.get(E.qids[E.idx]);
    if (!q) return;
    const answered = Object.keys(E.answers).filter((k) => E.answers[k]).length;
    const flagged = Object.values(E.flags).filter(Boolean).length;
    document.body.classList.toggle('no-copy', !!E.noCopy);

    root.innerHTML = `
      <div class="exam-top no-print">
        <span class="badge brand">模拟考试</span>
        <span class="timer" id="examTimer">--:--</span>
        <span class="tiny muted">剩余</span>
        <div class="progress" style="flex:1;min-width:80px"><i id="examProg" style="width:${(answered / E.total * 100).toFixed(1)}%"></i></div>
        <span class="tiny muted mono">已答 ${answered}/${E.total}</span>
        ${flagged ? `<span class="badge warn">标记 ${flagged}</span>` : ''}
        <button class="btn sm" data-act="sheet">答题卡</button>
        <button class="btn sm primary" data-act="submitExam">交卷</button>
        <button class="icon-btn" data-act="quitExam" title="退出考试" aria-label="退出考试">${icon('x')}</button>
      </div>

      <div class="exam-layout">
        <section class="card qcard">
          <div class="qhead">
            <span class="badge">第 ${E.idx + 1} 题</span>
            <span class="badge ${TYPE_CLASS[q.type]}">${TYPE_LABEL[q.type]}</span>
            <span class="spacer"></span>
            <button class="btn sm ${E.flags[q.id] ? 'primary' : ''}" data-act="flag">${icon('flag')} ${E.flags[q.id] ? '已标记' : '标记待复查'}</button>
          </div>
          <div class="qstem">${esc(q.stem).replace(/\n/g, '<br>')}</div>
          <div class="opts" data-opts>
            ${q.options.map((text, i) => {
              const key = q.type === 'judge' ? (i === 0 ? 'T' : 'F') : LETTERS[i];
              const sel = String(E.answers[q.id] || '').includes(key) ? ' sel' : '';
              return `<button class="opt${sel}" data-key="${key}">
                <span class="opt-key">${q.type === 'judge' ? (i === 0 ? '对' : '错') : key}</span>
                <span class="opt-text">${esc(text)}</span>
              </button>`;
            }).join('')}
          </div>
          <div class="qfoot">
            <button class="btn" data-act="prev" ${E.idx === 0 ? 'disabled' : ''}>${icon('arrowL')} 上一题</button>
            <span class="spacer"></span>
            <button class="btn" data-act="next" ${E.idx >= E.total - 1 ? 'disabled' : ''}>下一题 ${icon('arrowR')}</button>
          </div>
          <p class="tiny muted" style="margin-top:14px">考试中不显示答案解析，交卷后统一查看。</p>
        </section>

        <aside class="card card-pad exam-sheet-panel no-print">
          <div class="row" style="margin-bottom:10px"><h3 style="font-size:13.5px;flex:1">答题卡</h3>
            <span class="tiny muted">${answered}/${E.total}</span></div>
          <div class="sheet" id="examSheet">${sheetCells()}</div>
          <div class="legend">
            <span><i style="background:var(--brand-soft);border:1px solid var(--brand)"></i>已答</span>
            <span><i style="background:var(--bg-sunken)"></i>未答</span>
            <span><i style="background:var(--gold)"></i>标记</span>
          </div>
          <button class="btn block primary" style="margin-top:14px" data-act="submitExam">交卷</button>
        </aside>
      </div>`;

    startTimer();
    bindExam(root);
  }

  function sheetCells() {
    return E.qids.map((id, i) => {
      const cls = ['sheet-cell'];
      if (E.answers[id]) cls.push('done');
      if (i === E.idx) cls.push('now');
      if (E.flags[id]) cls.push('flag');
      return `<button class="${cls.join(' ')}" data-jump="${i}">${i + 1}</button>`;
    }).join('');
  }

  function startTimer() {
    if (E.timer) clearInterval(E.timer);
    const tick = () => {
      const left = Math.max(0, Math.floor((E.endsAt - Date.now()) / 1000));
      const el = document.getElementById('examTimer');
      if (el) {
        el.textContent = A.fmtTime(left);
        el.classList.toggle('warn', left <= 600 && left > 120);
        el.classList.toggle('danger', left <= 120);
      }
      if (left <= 0) {
        clearInterval(E.timer);
        E.timer = null;
        submitExam(true);
      }
    };
    tick();
    E.timer = setInterval(tick, 1000);
  }

  function bindExam(root) {
    root.querySelector('[data-opts]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-key]');
      if (!b) return;
      const q = E.qmap.get(E.qids[E.idx]);
      const key = b.dataset.key;
      if (q.type === 'multi') {
        let cur = E.answers[q.id] || '';
        if (cur.includes(key)) cur = cur.split('').filter((c) => c !== key).join('');
        else cur = (cur + key).split('').sort().join('');
        E.answers[q.id] = cur;
        $$('[data-key]', root).forEach((el) => el.classList.toggle('sel', cur.includes(el.dataset.key)));
      } else {
        E.answers[q.id] = key;
        $$('[data-key]', root).forEach((el) => el.classList.toggle('sel', el.dataset.key === key));
      }
      const answered = Object.keys(E.answers).filter((k) => E.answers[k]).length;
      const bar = document.getElementById('examProg');
      if (bar) bar.style.width = (answered / E.total * 100).toFixed(1) + '%';
      const sheet = document.getElementById('examSheet');
      if (sheet) sheet.innerHTML = sheetCells();
      saveExamState();
    });

    A.on('click', async (e) => {
      const act = e.target.closest('[data-act]');
      if (act) {
        const a = act.dataset.act;
        if (a === 'prev' && E.idx > 0) { E.idx--; renderExam(root); return; }
        if (a === 'next' && E.idx < E.total - 1) { E.idx++; renderExam(root); return; }
        if (a === 'flag') {
          const q = E.qmap.get(E.qids[E.idx]);
          E.flags[q.id] = !E.flags[q.id];
          renderExam(root);
          return;
        }
        if (a === 'sheet') { openSheetModal(root); return; }
        if (a === 'submitExam') { askSubmit(); return; }
        if (a === 'quitExam') {
          if (!await A.confirm({ title: '退出考试', text: '退出后本场考试不计入成绩；120 分钟内回到模考页仍可继续作答。确定退出？', danger: true, okText: '退出' })) return;
          if (E.timer) { clearInterval(E.timer); E.timer = null; }
          E.active = false;
          document.body.classList.remove('no-copy');
          A.go('home');
          return;
        }
      }
      const j = e.target.closest('[data-jump]');
      if (j) { E.idx = +j.dataset.jump; renderExam(root); }
    });
  }

  function openSheetModal(root) {
    const answered = Object.keys(E.answers).filter((k) => E.answers[k]).length;
    A.modal({
      title: `答题卡 · 已答 ${answered}/${E.total}`,
      bodyHTML: `<div class="sheet">${sheetCells()}</div>
        <div class="legend">
          <span><i style="background:var(--brand-soft);border:1px solid var(--brand)"></i>已答</span>
          <span><i style="background:var(--bg-sunken)"></i>未答</span>
          <span><i style="background:var(--gold)"></i>已标记</span>
        </div>`,
      onMount: (box, close) => {
        box.addEventListener('click', (e) => {
          const j = e.target.closest('[data-jump]');
          if (j) { E.idx = +j.dataset.jump; close(); renderExam(root); }
        });
      },
    });
  }

  async function askSubmit() {
    const answered = Object.keys(E.answers).filter((k) => E.answers[k]).length;
    const rest = E.total - answered;
    const ok = await A.confirm({
      title: '确认交卷？',
      html: `已答 <b>${answered}</b> 题，未答 <b style="color:var(--bad)">${rest}</b> 题。交卷后不能再修改答案。`,
      okText: '交卷',
    });
    if (ok) submitExam(false);
  }

  async function submitExam(auto) {
    if (E.submitted) return;
    E.submitted = true;
    if (E.timer) { clearInterval(E.timer); E.timer = null; }
    document.body.classList.remove('no-copy');

    const qs = E.qids.map((id) => E.qmap.get(id)).filter(Boolean);
    let correct = 0;
    const detail = [];
    qs.forEach((q) => {
      const ans = E.answers[q.id] || '';
      const ok = judge(q, ans);
      if (ok) correct++;
      detail.push({ id: q.id, ans, ok });
      A.recordAnswer(q, ans, ok, { silent: true });
    });
    await A.DB.bulk('rec', qs.map((q) => A.getRec(q.id)));

    const score = Math.round((correct / qs.length) * 100);
    const used = Math.round((Date.now() - E.startedAt) / 1000);
    const rec = {
      id: E.id, at: Date.now(), total: qs.length, correct, score,
      pass: score >= E.pass, passLine: E.pass, used, limit: E.minutes * 60,
      detail, minutes: E.minutes, auto: !!auto,
    };
    await A.DB.put('exam', rec);
    await A.DB.del('kv', 'examState');
    State.exams.unshift(rec);
    E.active = false;
    A.refreshBadges();
    A.go('result', { id: rec.id });
  }

  /* ---------------- 成绩页 ---------------- */
  Views.result = {
    title: '考试成绩',
    sub: '',
    async render(root, params) {
      const rec = await A.DB.get('exam', params.id);
      A.resetHandlers();
      if (!rec) { root.innerHTML = '<div class="empty"><strong>找不到这次考试记录</strong></div>'; return; }
      const qs = await A.DB.all('q');
      const map = new Map(qs.map((q) => [q.id, q]));
      const wrongs = rec.detail.filter((d) => !d.ok && map.has(d.id));
      const blanks = rec.detail.filter((d) => !d.ans).length;
      const pct = Math.round(rec.correct / rec.total * 1000) / 10;
      $('#pageTitle').textContent = rec.pass ? '恭喜，本次及格' : '本次未及格';
      $('#pageSub').textContent = `${A.fmtDate(rec.at)} · 用时 ${A.fmtTime(rec.used)}`;

      const byType = { single: [0, 0], multi: [0, 0], judge: [0, 0] };
      rec.detail.forEach((d) => {
        const q = map.get(d.id);
        if (!q) return;
        byType[q.type][1]++;
        if (d.ok) byType[q.type][0]++;
      });

      root.innerHTML = `
        <div class="stack">
          <section class="score-hero">
            <div class="score-ring ${rec.pass ? '' : 'fail'}" style="--p:${pct}">
              <b>${rec.score}</b><span>分</span>
            </div>
            <h2 style="font-size:18px">${rec.pass ? '达到及格线（' + rec.passLine + ' 分）' : '距及格线还差 ' + (rec.passLine - rec.score) + ' 分'}</h2>
            <div class="row wrap" style="justify-content:center;gap:22px;margin-top:16px">
              <div><div class="tiny muted">正确率</div><div class="bold mono" style="font-size:18px">${pct}%</div></div>
              <div><div class="tiny muted">答对 / 总题</div><div class="bold mono" style="font-size:18px">${rec.correct}/${rec.total}</div></div>
              <div><div class="tiny muted">用时</div><div class="bold mono" style="font-size:18px">${A.fmtTime(rec.used)}</div></div>
              <div><div class="tiny muted">未作答</div><div class="bold mono" style="font-size:18px">${blanks}</div></div>
            </div>
            <div class="row wrap" style="justify-content:center;gap:10px;margin-top:22px">
              <button class="btn" data-act="review">${icon('eye')} 逐题回看</button>
              <button class="btn" data-act="wrongOnly">${icon('x')} 只看错题 (${wrongs.length})</button>
              <button class="btn primary" data-act="again">${icon('refresh')} 再考一次</button>
            </div>
          </section>

          <div class="grid g3">
            ${['single', 'multi', 'judge'].map((t) => {
              const [ok, all] = byType[t];
              if (!all) return '';
              const p = Math.round(ok / all * 100);
              return `<div class="card stat-tile">
                <div class="k">${TYPE_LABEL[t]}</div>
                <div class="v">${ok}<span class="tiny muted" style="font-size:13px">/${all}</span></div>
                <div class="progress" style="margin-top:8px"><i style="width:${p}%;background:${p >= 80 ? 'var(--ok)' : 'var(--bad)'}"></i></div>
                <div class="d">正确率 ${p}%${t === 'multi' ? '（漏选/错选均 0 分）' : ''}</div>
              </div>`;
            }).join('')}
          </div>

          ${wrongs.length ? `<section class="card">
            <div class="card-h"><h3>错题速览（${wrongs.length}）</h3><span class="sub">点击查看完整解析</span></div>
            <div class="card-pad stack">
              ${wrongs.slice(0, 8).map((d, i) => {
                const q = map.get(d.id);
                return `<div class="list-row" style="align-items:flex-start">
                  <span class="badge bad">${i + 1}</span>
                  <div style="flex:1;min-width:0">
                    <div class="small" style="font-weight:520">${esc(q.stem.slice(0, 70))}${q.stem.length > 70 ? '…' : ''}</div>
                    <div class="tiny muted" style="margin-top:3px">你的答案 <b style="color:var(--bad)">${esc(d.ans ? (q.type === 'judge' ? (d.ans === 'T' ? '正确' : '错误') : d.ans) : '未作答')}</b> · 正确答案 <b style="color:var(--ok)">${esc(q.type === 'judge' ? (q.answer === 'T' ? '正确' : '错误') : q.answer)}</b></div>
                  </div>
                  <button class="btn sm" data-q="${q.id}">详情</button>
                </div>`;
              }).join('')}
              ${wrongs.length > 8 ? `<button class="btn block" data-act="review">查看全部 ${wrongs.length} 道错题</button>` : ''}
            </div>
          </section>` : `<section class="card card-pad" style="text-align:center">
            <p style="font-size:15px;font-weight:600;color:var(--ok)">全部答对，这一套没有错题</p>
            <p class="tiny muted" style="margin-top:6px">换个更难的卷试试，或者去背一背速记口诀。</p>
          </section>`}

          <p class="tiny muted" style="text-align:center">本工具仅用于练习，考试要求以应急管理部门官方规定为准。</p>
        </div>`;

      A.on('click', (e) => {
        const act = e.target.closest('[data-act]');
        if (act) {
          const a = act.dataset.act;
          if (a === 'review') return A.go('exam', { id: rec.id });
          if (a === 'wrongOnly') return A.go('exam', { id: rec.id, only: 'wrong' });
          if (a === 'again') return A.go('exam');
        }
        const b = e.target.closest('[data-q]');
        if (b) openQDetail(+b.dataset.q, map.get(+b.dataset.q), null);
      });
    },
  };

  /* ---------------- 试卷回看 ---------------- */
  Views.review = {
    title: '试卷回看',
    sub: '',
    wide: true,
    async render(root, params) { return renderReview(root, params.id, params.only); },
  };

  async function renderReview(root, id, only) {
    A.resetHandlers();
    const rec = await A.DB.get('exam', id);
    if (!rec) { root.innerHTML = '<div class="empty"><strong>找不到该试卷</strong></div>'; return; }    const qs = await A.DB.all('q');
    const map = new Map(qs.map((q) => [q.id, q]));
    const onlyWrong = only === 'wrong';
    const list = rec.detail.filter((d) => map.has(d.id) && (!onlyWrong || !d.ok));
    $('#pageTitle').textContent = onlyWrong ? '错题回看' : '试卷回看';
    $('#pageSub').textContent = `${A.fmtDate(rec.at)} · ${rec.score} 分 · 用时 ${A.fmtTime(rec.used)}`;

    root.innerHTML = `
      <div class="stack">
        <div class="practice-bar no-print">
          <span class="badge ${rec.pass ? 'ok' : 'bad'}">${rec.pass ? '及格' : '未及格'}</span>
          <span class="badge brand">${rec.score} 分</span>
          <span class="meta">${rec.correct}/${rec.total}</span>
          <span class="spacer"></span>
          <button class="btn sm ghost" data-act="back">返回记录</button>
          <button class="btn sm" data-act="print">${icon('print')} 打印</button>
        </div>
        ${list.map((d, i) => {
          const q = map.get(d.id);
          return `<section class="card qcard">
            <div class="qhead">
              <span class="badge">${i + 1}</span>
              <span class="badge ${TYPE_CLASS[q.type]}">${TYPE_LABEL[q.type]}</span>
              <span class="badge">${esc(q.tag)}</span>
              <span class="badge ${d.ok ? 'ok' : 'bad'}">${d.ok ? '答对' : '答错'}</span>
            </div>
            <div class="qstem">${esc(q.stem)}</div>
            <div class="opts">
              ${q.options.map((text, oi) => {
                const key = q.type === 'judge' ? (oi === 0 ? 'T' : 'F') : LETTERS[oi];
                let cls = ' locked';
                if (q.type === 'multi') {
                  if (String(q.answer).includes(key)) cls += ' correct';
                  else if (String(d.ans).includes(key)) cls += ' wrong';
                } else {
                  if (key === q.answer) cls += ' correct';
                  else if (key === d.ans) cls += ' wrong';
                }
                return `<div class="opt${cls}">
                  <span class="opt-key">${q.type === 'judge' ? (oi === 0 ? '对' : '错') : key}</span>
                  <span class="opt-text">${esc(text)}</span>
                </div>`;
              }).join('')}
            </div>
            <div class="verdict ${d.ok ? 'ok' : 'bad'}">
              <div class="vh">${icon(d.ok ? 'check' : 'x')} 你的答案 ${esc(d.ans ? (q.type === 'judge' ? (d.ans === 'T' ? '正确' : '错误') : d.ans) : '未作答')} · 正确答案 ${esc(q.type === 'judge' ? (q.answer === 'T' ? '正确' : '错误') : q.answer)}</div>
              <div class="ana">${esc(q.analysis)}</div>
            </div>
          </section>`;
        }).join('')}
      </div>`;

    A.on('click', (e) => {
      const a = e.target.closest('[data-act]');
      if (!a) return;
      if (a.dataset.act === 'back') A.go('exam', { tab: 'history' });
      if (a.dataset.act === 'print') window.print();
    });
  }

  /* ---------------- 历史记录 ---------------- */
  async function renderHistory(root) {
    A.resetHandlers();
    const list = State.exams;
    const best = list.reduce((m, e) => Math.max(m, e.score), 0);
    const passCount = list.filter((e) => e.pass).length;
    const avg = list.length ? Math.round(list.reduce((a, e) => a + e.score, 0) / list.length) : 0;

    root.innerHTML = `
      <div class="stack">
        <div class="grid g4">
          <div class="card stat-tile"><div class="k">考试次数</div><div class="v">${list.length}</div></div>
          <div class="card stat-tile"><div class="k">及格次数</div><div class="v">${passCount}</div></div>
          <div class="card stat-tile"><div class="k">平均分</div><div class="v">${list.length ? avg : '—'}</div></div>
          <div class="card stat-tile"><div class="k">最高分</div><div class="v">${list.length ? best : '—'}</div></div>
        </div>

        ${list.length ? `<section class="card">
          <div class="card-h"><h3>历次模考</h3><span class="sub">按时间倒序</span></div>
          <div class="table-wrap" style="border:0;border-radius:0">
            <table class="tbl">
              <thead><tr><th>时间</th><th>得分</th><th>正确率</th><th>用时</th><th>结果</th><th></th></tr></thead>
              <tbody>
                ${list.map((e) => `<tr>
                  <td class="tiny">${A.fmtDate(e.at)}</td>
                  <td><b class="mono" style="color:${e.pass ? 'var(--ok)' : 'var(--bad)'}">${e.score}</b></td>
                  <td class="mono">${Math.round(e.correct / e.total * 1000) / 10}%</td>
                  <td class="mono tiny">${A.fmtTime(e.used)}</td>
                  <td><span class="badge ${e.pass ? 'ok' : 'bad'}">${e.pass ? '及格' : '未及格'}</span></td>
                  <td style="text-align:right"><button class="btn sm" data-review="${e.id}">回看</button>
                    <button class="btn sm ghost" data-del="${e.id}" title="删除">${icon('trash')}</button></td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </section>` : `<div class="empty">${icon('exam')}<strong>还没有模考记录</strong>
          <button class="btn primary" data-act="start">开始第一次模考</button></div>`}
        <button class="btn block" data-act="start">${icon('plus')} 开始新的模考</button>
      </div>`;

    A.on('click', async (e) => {
      const r = e.target.closest('[data-review]');
      if (r) return A.go('exam', { id: r.dataset.review });
      const d = e.target.closest('[data-del]');
      if (d) {
        if (!await A.confirm({ title: '删除记录', text: '删除后无法恢复，确定删除这次模考记录？', danger: true, okText: '删除' })) return;
        await A.DB.del('exam', d.dataset.del);
        State.exams = State.exams.filter((x) => x.id !== d.dataset.del);
        renderHistory(root);
        return;
      }
      if (e.target.closest('[data-act=start]')) A.go('exam');
    });
  }

  /* ---------------- 题目详情弹窗 ---------------- */
  function openQDetail(id, q, rec) {
    if (!q) return;
    A.modal({
      title: `${TYPE_LABEL[q.type]} · ${q.tag}`,
      wide: true,
      bodyHTML: `
        <div class="qstem" style="margin-bottom:14px">${esc(q.stem)}</div>
        <div class="opts">
          ${q.options.map((t, i) => {
            const key = q.type === 'judge' ? (i === 0 ? 'T' : 'F') : LETTERS[i];
            const cls = String(q.answer).includes(key) ? ' correct locked' : ' locked';
            return `<div class="opt${cls}"><span class="opt-key">${q.type === 'judge' ? (i === 0 ? '对' : '错') : key}</span><span class="opt-text">${esc(t)}</span></div>`;
          }).join('')}
        </div>
        <div class="verdict ok" style="margin-top:14px">
          <div class="vh">${icon('check')} 正确答案：${esc(q.type === 'judge' ? (q.answer === 'T' ? '正确' : '错误') : q.answer)}</div>
          <div class="ana">${esc(q.analysis)}</div>
        </div>`,
    });
  }
  A.openQDetail = openQDetail;
})();
