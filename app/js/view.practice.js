/* ============================================================
   练习模式
   ============================================================ */
(function () {
  'use strict';
  const A = window.App;
  const { $, $$, esc, State, icon, TYPE_LABEL, TYPE_CLASS, DIFF_LABEL, LETTERS, judge } = A;
  const Views = window.Views = window.Views || {};

  const MODE_META = {
    seq: { title: '顺序刷题', desc: '按题库顺序从头到尾' },
    random: { title: '随机刷题', desc: '随机抽题，快速过一遍' },
    wrong: { title: '错题重刷', desc: '只刷做错过的题' },
    hard: { title: '反复错的重点', desc: '错误 ≥2 次的题' },
    fav: { title: '收藏题', desc: '你标星的题' },
    flag: { title: '待复习', desc: '答题时标记的题' },
    tag: { title: '考点专项', desc: '' },
    type: { title: '题型专项', desc: '' },
    hot: { title: '高频真题', desc: '高频考点标记的题' },
    newq: { title: '新版更新题', desc: '题库更新新增的题目' },
    unseen: { title: '未做过的题', desc: '过滤掉已经做过的' },
    recite: { title: '背诵模式', desc: '先看题干，点击显示答案' },
  };

  /* ---------------- 会话 ---------------- */
  const S = {
    mode: 'seq', tag: '', type: '', list: [], idx: 0,
    answers: new Map(), judged: new Set(), startedAt: 0, qStart: 0, reciteOpen: new Set(),
  };

  function empty() {
    return `<div class="empty">${icon('practice')}<strong>这里暂时没有题目</strong><span class="tiny">换个模式，或去题库管理添加题目</span></div>`;
  }

  Views.practice = {
    title: (p) => (MODE_META[p.mode] ? MODE_META[p.mode].title : '练习模式'),
    sub: (p) => {
      const m = MODE_META[p.mode];
      if (!m) return '选择一种练习方式';
      if (p.mode === 'tag' && p.tag) return '考点：' + p.tag;
      if (p.mode === 'type' && p.type) return '题型：' + TYPE_LABEL[p.type];
      return m.desc;
    },
    async render(root, params) {
      const mode = params.mode || '';
      // 无 mode → 一律显示模式选择（有未完成会话时给一张“继续”卡片）
      if (!mode) return renderPicker(root);

      // 新建会话
      const changed = S.mode !== mode || S.tag !== (params.tag || '') || S.type !== (params.type || '') || !S.list.length;
      if (changed || params.fresh) {
        await startSession(mode, params);
      }
      if (!S.list.length) {
        root.innerHTML = empty() + `<div class="card card-pad" style="margin-top:14px"><button class="btn primary block" data-act="picker">返回选择练习方式</button></div>`;
        A.on('click', (e) => {
          if (e.target.closest('[data-act=picker]')) { S.list = []; renderPicker(root); }
        });
        return;
      }
      S.idx = Math.min(S.idx, S.list.length - 1);
      if (!S.qStart) S.qStart = Date.now();
      paint(root);
    },
  };

  async function startSession(mode, params) {
    S.mode = mode;
    S.tag = params.tag || '';
    S.type = params.type || '';
    S.answers = new Map();
    S.judged = new Set();
    S.reciteOpen = new Set();
    S.idx = 0;
    S.startedAt = Date.now();
    S.qStart = Date.now();
    const opt = { tag: params.tag, type: params.type, shuffle: mode === 'random' };
    if (mode === 'newq') { opt.ver = 'new'; }
    if (mode === 'hot') { opt.hot = true; }
    if (mode === 'recite') { opt.includeMastered = true; }
    if (mode === 'random') { opt.shuffle = true; }
    if (params.diff) opt.diff = +params.diff;
    let list = await A.Bank.pick(mode, opt);
    if (mode === 'seq') {
      // 顺序模式：从上次位置继续
      const kv = await A.DB.get('kv', 'progress');
      if (kv && kv.v && kv.v.mode === 'seq' && kv.v.id != null) {
        const at = list.findIndex((q) => q.id === kv.v.id);
        if (at > 0) S.idx = at;
      }
    }
    S.list = list;
    if (mode === 'recite') S.recite = true;
    await A.Settings.set({ lastMode: mode });
  }

  async function saveProgress() {
    const q = S.list[S.idx];
    if (!q) return;
    await A.DB.put('kv', { k: 'progress', v: { mode: S.mode, id: q.id, at: Date.now() } });
  }

  /* ---------------- 选择练习方式 ---------------- */
  async function renderPicker(root) {
    A.resetHandlers();
    const o = A.Stats.overview();
    const tags = Array.from(State.tags.entries()).sort((a, b) => b[1] - a[1]);
    const hasSession = S.list.length > 0 && S.mode;
    const curQ = hasSession ? S.list[Math.min(S.idx, S.list.length - 1)] : null;
    root.innerHTML = `
      <div class="stack">
        ${hasSession ? `<section class="card card-pad" style="border-color:var(--brand)">
          <div class="row wrap" style="gap:12px">
            <span class="entry-ico brand">${icon('practice')}</span>
            <div style="flex:1;min-width:180px">
              <strong style="font-size:14.5px">继续上次练习</strong>
              <div class="tiny muted">${esc(MODE_META[S.mode] ? MODE_META[S.mode].title : '练习')}${S.tag ? ' · ' + esc(S.tag) : ''} · 第 ${S.idx + 1}/${S.list.length} 题${curQ ? ' · ' + esc(String(curQ.stem).slice(0, 24)) + '…' : ''}</div>
            </div>
            <button class="btn primary" data-mode="${S.mode}" data-resume="1">继续</button>
          </div>
        </section>` : ''}
        <section class="card">
          <div class="card-h"><h3>选一种刷法</h3><span class="sub">错题和收藏最值得反复刷</span></div>
          <div class="card-pad entry-list">
            ${pick('seq', 'practice', '顺序刷题', `共 ${State.total} 题，按编号往后做`, 'brand')}
            ${pick('random', 'refresh', '随机刷题', '打乱顺序，每次都不一样', '')}
            ${pick('wrong', 'x', '错题重刷', o.wrongQ ? `${o.wrongQ} 道做错过的题` : '暂无错题', 'bad')}
            ${pick('hard', 'fire', '反复错的重点', `${o.hardQ} 道错过 2 次以上`, 'bad')}
            ${pick('fav', 'star', '收藏题', o.fav ? `${o.fav} 道已收藏` : '暂无收藏', 'gold')}
            ${pick('flag', 'flag', '待复习', o.flag ? `${o.flag} 道已标记` : '暂无标记', '')}
            ${pick('hot', 'target', '高频真题', `${State.hot || 0} 道高频考点题`, '')}
            ${pick('newq', 'layers', '新版更新题', `${State.verNew || 0} 道更新题`, '')}
            ${pick('unseen', 'eye', '未做过的题', `还剩 ${State.total - o.seen} 道没做过`, '')}
            ${pick('recite', 'book', '背诵模式', '遮住答案，只看题干', '')}
          </div>
        </section>

        <section class="card">
          <div class="card-h"><h3>按题型</h3></div>
          <div class="card-pad row wrap" style="gap:8px">
            ${['single', 'multi', 'judge'].map((t) => `
              <button class="chip" data-type="${t}">${TYPE_LABEL[t]}<span class="n">${State.typeCount[t] || 0}</span></button>`).join('')}
          </div>
        </section>

        <section class="card">
          <div class="card-h"><h3>按考点</h3><span class="sub">${tags.length} 个标签</span></div>
          <div class="card-pad row wrap" style="gap:8px">
            ${tags.map(([t, n]) => `<button class="chip" data-tag="${esc(t)}">${esc(t)}<span class="n">${n}</span></button>`).join('')}
          </div>
        </section>

        <section class="card card-pad">
          <div class="row wrap" style="gap:10px">
            <div class="field" style="flex:1;min-width:180px">
              <label>过滤已掌握（连续答对次数）</label>
              <select id="hideMastered">
                ${[0, 2, 3, 5].map((n) => `<option value="${n}" ${State.settings.hideMastered === n ? 'selected' : ''}>${n === 0 ? '不过滤，全部显示' : '连续答对 ' + n + ' 次以上就跳过'}</option>`).join('')}
              </select>
            </div>
            <p class="tiny muted" style="flex:1;min-width:160px;align-self:end">
              开启后，练习模式会跳过你已经连续答对足够次数的题，把时间留给没掌握的。
            </p>
          </div>
        </section>
      </div>`;

    A.on('click', (e) => {
      const p = e.target.closest('[data-mode]');
      if (p) {
        if (p.dataset.resume) return A.go('practice', { mode: p.dataset.mode });
        return A.go('practice', { mode: p.dataset.mode, fresh: 1 });
      }
      const t = e.target.closest('[data-tag]');
      if (t) return A.go('practice', { mode: 'tag', tag: t.dataset.tag, fresh: 1 });
      const ty = e.target.closest('[data-type]');
      if (ty) return A.go('practice', { mode: 'type', type: ty.dataset.type, fresh: 1 });
    });
    A.on('change', async (e) => {
      if (e.target.id === 'hideMastered') {
        await A.Settings.set({ hideMastered: +e.target.value });
        A.toast('已设置');
      }
    });
  }

  function pick(mode, ico, title, desc, cls) {
    return `<button class="entry" data-mode="${mode}">
      <span class="entry-ico ${cls}">${icon(ico)}</span>
      <span class="entry-body"><strong>${esc(title)}</strong><span>${esc(desc)}</span></span>
      ${icon('arrowR')}
    </button>`;
  }

  /* ---------------- 主界面 ---------------- */
  function paint(root) {
    A.resetHandlers();
    const q = S.list[S.idx];
    if (!q) return;
    window.__curQ = q;
    const rec = A.getRec(q.id);
    const done = S.judged.has(q.id);
    const myAns = S.answers.get(q.id) || '';
    const correctCount = S.list.filter((x) => S.answers.has(x.id) && judge(x, S.answers.get(x.id))).length;
    const wrongCount = S.list.filter((x) => S.answers.has(x.id) && !judge(x, S.answers.get(x.id))).length;
    const recite = S.mode === 'recite';
    const showAnswer = !recite || S.reciteOpen.has(q.id);

    root.innerHTML = `
      <div class="stack">
        <div class="practice-bar no-print">
          <span class="badge brand">${esc(MODE_META[S.mode] ? MODE_META[S.mode].title : '练习')}${S.tag ? ' · ' + esc(S.tag) : ''}</span>
          <div class="progress"><i style="width:${((S.idx + 1) / S.list.length * 100).toFixed(1)}%"></i></div>
          <span class="meta">${S.idx + 1} / ${S.list.length}</span>
          <span class="badge ok">✓ ${correctCount}</span>
          <span class="badge bad">✗ ${wrongCount}</span>
          <button class="btn sm ghost" data-act="sheet">答题卡</button>
          <button class="btn sm ghost" data-act="quit">换模式</button>
        </div>

        <section class="card qcard">
          <div class="qhead">
            <span class="badge ${TYPE_CLASS[q.type]}">${TYPE_LABEL[q.type]}</span>
            <span class="badge">${esc(q.tag)}</span>
            <span class="badge">难度 ${DIFF_LABEL[q.diff] || '中'}</span>
            ${q.hot ? '<span class="badge gold">高频</span>' : ''}
            ${q.ver === 'new' ? '<span class="badge warn">新版更新</span>' : ''}
            ${rec.wrong >= 2 ? `<span class="badge bad">错过 ${rec.wrong} 次</span>` : ''}
            <span class="spacer"></span>
            <div class="qhead-acts">
              <button class="icon-btn" data-act="fav" title="收藏 ${rec.fav ? '(已收藏)' : ''}" style="${rec.fav ? 'color:var(--gold);border-color:var(--gold)' : ''}">${icon('star')}</button>
              <button class="icon-btn" data-act="flag" title="标记待复习" style="${rec.flag ? 'color:var(--warn);border-color:var(--warn)' : ''}">${icon('flag')}</button>
              <button class="icon-btn" data-act="note" title="我的笔记" style="${rec.note ? 'color:var(--brand);border-color:var(--brand)' : ''}">${icon('note')}</button>
            </div>
          </div>
          <div class="qstem">${esc(q.stem).replace(/\n/g, '<br>')}</div>

          <div class="opts" data-opts>
            ${q.options.map((text, i) => {
              const key = q.type === 'judge' ? (i === 0 ? 'T' : 'F') : LETTERS[i];
              let cls = '';
              if (myAns) {
                if (q.type === 'multi') {
                  const inStd = String(q.answer).includes(key);
                  const inMine = String(myAns).includes(key);
                  if (inStd && inMine) cls = 'correct';
                  else if (inStd && !inMine) cls = 'miss';   // 标准答案但你漏选
                  else if (!inStd && inMine) cls = 'wrong';  // 你选了但不对
                } else {
                  if (key === q.answer) cls = 'correct';
                  else if (key === myAns) cls = 'wrong';
                }
              }
              const sel = String(myAns).includes(key) ? ' sel' : '';
              const locked = (recite ? showAnswer : done) ? ' locked' : '';
              return `<button class="opt${sel}${cls ? ' ' + cls : ''}${locked}" data-key="${key}">
                <span class="opt-key">${q.type === 'judge' ? (i === 0 ? '对' : '错') : key}</span>
                <span class="opt-text">${esc(text)}</span>
              </button>`;
            }).join('')}
          </div>

          ${renderVerdict(q, myAns, done, showAnswer, recite)}

          <div class="qfoot">
            <button class="btn" data-act="prev" ${S.idx === 0 ? 'disabled' : ''}>${icon('arrowL')} 上一题</button>
            ${q.type === 'multi' && !done && !recite ? `<button class="btn primary" data-act="submit" ${myAns ? '' : 'disabled'}>提交答案</button>` : ''}
            ${recite && !showAnswer ? `<button class="btn primary" data-act="reveal">显示答案</button>` : ''}
            <span class="spacer"></span>
            <button class="btn primary" data-act="next" ${S.idx >= S.list.length - 1 ? 'disabled' : ''}>下一题 ${icon('arrowR')}</button>
          </div>
        </section>
        ${rec.note ? `<section class="card card-pad"><div class="row tiny muted" style="margin-bottom:6px">${icon('note')} 我的笔记</div><div class="small" style="white-space:pre-wrap">${esc(rec.note)}</div></section>` : ''}
      </div>`;

    bind(root, q);
    saveProgress();
  }

  function renderVerdict(q, myAns, done, showAnswer, recite) {
    if (recite) {
      if (!showAnswer) return '';
      return `<div class="verdict ok">
        <div class="vh">${icon('check')} 正确答案：${esc(ansText(q))}</div>
        <div class="ana">${esc(q.analysis)}</div>
      </div>`;
    }
    if (!done) return '';
    const ok = judge(q, myAns);
    const hint = q.type === 'multi' && !ok ? A.multiHint(q, myAns) : '';
    return `<div class="verdict ${ok ? 'ok' : 'bad'}">
      <div class="vh">${icon(ok ? 'check' : 'x')} ${ok ? '回答正确' : '回答错误'} · 正确答案：${esc(ansText(q))}${hint ? `<span class="badge bad" style="margin-left:6px">${esc(hint)}</span>` : ''}</div>
      <div class="ana">${esc(q.analysis)}</div>
    </div>`;
  }

  function ansText(q) {
    if (q.type === 'judge') return q.answer === 'T' ? '正确' : '错误';
    return String(q.answer).split('').join(' ');
  }

  function bind(root, q) {
    const rec = A.getRec(q.id);
    const recite = S.mode === 'recite';
    const showAnswer = !recite || S.reciteOpen.has(q.id);

    root.querySelector('[data-opts]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-key]');
      if (!b) return;
      const key = b.dataset.key;
      if (recite) {
        if (!showAnswer) return;
        return;
      }
      if (S.judged.has(q.id)) return;
      if (q.type === 'multi') {
        let cur = S.answers.get(q.id) || '';
        if (cur.includes(key)) cur = cur.split('').filter((c) => c !== key).join('');
        else cur = (cur + key).split('').sort().join('');
        S.answers.set(q.id, cur);
        // 局部更新，避免整体重绘
        $$('[data-key]', root).forEach((el) => el.classList.toggle('sel', cur.includes(el.dataset.key)));
        const sb = root.querySelector('[data-act=submit]');
        if (sb) sb.disabled = !cur;
        return;
      }
      // 单选/判断：立即判定
      submitAnswer(root, q, key);
    });

    A.on('click', (e) => {
      const act = e.target.closest('[data-act]');
      if (!act) return;
      const a = act.dataset.act;
      if (a === 'prev') { if (S.idx > 0) { S.idx--; S.qStart = Date.now(); paint(root); } }
      else if (a === 'next') { if (S.idx < S.list.length - 1) { S.idx++; S.qStart = Date.now(); paint(root); } }
      else if (a === 'submit') { submitAnswer(root, q, S.answers.get(q.id) || ''); }
      else if (a === 'reveal') { S.reciteOpen.add(q.id); paint(root); }
      else if (a === 'fav') { rec.fav = !rec.fav; A.saveRec(q.id); A.toast(rec.fav ? '已加入收藏' : '已取消收藏'); paint(root); }
      else if (a === 'flag') { rec.flag = !rec.flag; A.saveRec(q.id); A.toast(rec.flag ? '已标记待复习' : '已取消标记'); paint(root); }
      else if (a === 'note') { editNote(q, rec, root); }
      else if (a === 'sheet') { showSheet(root); }
      else if (a === 'quit') { S.list = []; S.mode = ''; A.go('practice'); }
    });
  }

  function submitAnswer(root, q, ans) {
    if (!ans || S.judged.has(q.id)) return;
    const ok = judge(q, ans);
    S.answers.set(q.id, ans);
    S.judged.add(q.id);
    const ms = Date.now() - (S.qStart || Date.now());
    A.recordAnswer(q, ans, ok, { ms });
    A.beep(ok ? 'ok' : 'bad');
    paint(root);
    if (ok && State.settings.autoNext && S.idx < S.list.length - 1) {
      setTimeout(() => {
        if (A.currentRoute().key !== 'practice') return;
        if (S.idx < S.list.length - 1) { S.idx++; S.qStart = Date.now(); const r = document.getElementById('view'); paint(r); }
      }, State.settings.autoNextDelay || 550);
    }
  }

  function editNote(q, rec, root) {
    const m = A.modal({
      title: '我的笔记',
      bodyHTML: `<p class="tiny muted" style="margin-bottom:10px">只保存在本机，用于记录你自己的记忆方法。</p>
        <textarea id="noteText" style="min-height:140px">${esc(rec.note || '')}</textarea>`,
      footHTML: `<button class="btn" data-close>取消</button><button class="btn primary" data-save>保存</button>`,
      onMount: (box, close) => {
        box.querySelector('[data-save]').addEventListener('click', () => {
          rec.note = box.querySelector('#noteText').value.trim();
          A.saveRec(q.id);
          close();
          A.toast('笔记已保存');
          paint(root);
        });
      },
    });
  }

  function showSheet(root) {
    const cells = S.list.map((q, i) => {
      const ans = S.answers.get(q.id);
      const done = S.judged.has(q.id);
      const ok = done && judge(q, ans);
      const rec = A.getRec(q.id);
      const cls = ['sheet-cell'];
      if (done) cls.push(ok ? 'right' : 'wrong');
      else if (ans) cls.push('done');
      if (i === S.idx) cls.push('now');
      if (rec.flag) cls.push('flag');
      return `<button class="${cls.join(' ')}" data-jump="${i}">${i + 1}</button>`;
    }).join('');
    A.modal({
      title: `答题卡 · 共 ${S.list.length} 题`,
      bodyHTML: `<div class="sheet">${cells}</div>
        <div class="legend">
          <span><i style="background:var(--ok-soft);border:1px solid var(--ok)"></i>答对</span>
          <span><i style="background:var(--bad-soft);border:1px solid var(--bad)"></i>答错</span>
          <span><i style="background:var(--brand-soft);border:1px solid var(--brand)"></i>已选</span>
          <span><i style="background:var(--bg-sunken)"></i>未做</span>
          <span><i style="background:var(--gold)"></i>已标记</span>
        </div>`,
      onMount: (box, close) => {
        box.addEventListener('click', (e) => {
          const b = e.target.closest('[data-jump]');
          if (b) { S.idx = +b.dataset.jump; S.qStart = Date.now(); close(); paint(root); }
        });
      },
    });
  }
})();
