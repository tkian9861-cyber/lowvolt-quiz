/* ============================================================
   设置与备份 / 速记口诀 / 搜索详情
   ============================================================ */
(function () {
  'use strict';
  const A = window.App;
  const { $, esc, State, icon, TYPE_LABEL, TYPE_CLASS, LETTERS } = A;
  const Views = window.Views = window.Views || {};

  /* ---------------- 设置与备份 ---------------- */
  Views.more = {
    title: (p) => (p.tab === 'backup' ? '数据备份' : '设置与备份'),
    sub: (p) => (p.tab === 'backup' ? '导出 / 恢复，防止清缓存丢数据' : '界面、判题、数据'),
    wide: true,
    async render(root, params) {
      A.resetHandlers();
      const s = State.settings;
      const o = A.Stats.overview();
      root.innerHTML = `
        <div class="stack">
          <div class="grid g2">
            <section class="card">
              <div class="card-h"><h3>显示</h3></div>
              <div class="card-pad stack">
                <div class="row"><span class="small" style="flex:1">深色模式</span>
                  <select id="setTheme" style="width:auto">
                    <option value="auto" ${s.theme === 'auto' ? 'selected' : ''}>跟随系统</option>
                    <option value="light" ${s.theme === 'light' ? 'selected' : ''}>浅色</option>
                    <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>深色</option>
                  </select>
                </div>
                <div class="row"><span class="small" style="flex:1">字号（题干同步放大）</span>
                  <span class="tiny muted mono" id="fontVal">${s.fontScale}%</span>
                </div>
                <input type="range" id="setFont" min="90" max="140" step="5" value="${s.fontScale}">
                <div class="row"><span class="small" style="flex:1">每日目标题量</span>
                  <input type="number" id="setGoal" min="5" max="500" value="${s.streakGoal}" style="width:88px">
                </div>
              </div>
            </section>

            <section class="card">
              <div class="card-h"><h3>答题行为</h3></div>
              <div class="card-pad stack">
                <label class="row" style="cursor:pointer">
                  <span class="small" style="flex:1">答对后自动跳到下一题</span>
                  <span class="switch ${s.autoNext ? 'on' : ''}" id="setAutoNext"></span>
                </label>
                <label class="row" style="cursor:pointer">
                  <span class="small" style="flex:1">开启音效（答对/答错提示音）</span>
                  <span class="switch ${s.sound ? 'on' : ''}" id="setSound"></span>
                </label>
                <label class="row" style="cursor:pointer">
                  <span class="small" style="flex:1">考试模式禁止复制题干</span>
                  <span class="switch ${s.examNoCopy ? 'on' : ''}" id="setNoCopy"></span>
                </label>
                <div class="row"><span class="small" style="flex:1">过滤已掌握（连续答对次数）</span>
                  <select id="setMaster" style="width:auto">
                    ${[0, 2, 3, 5].map((n) => `<option value="${n}" ${s.hideMastered === n ? 'selected' : ''}>${n === 0 ? '不过滤' : '≥' + n + ' 次'}</option>`).join('')}
                  </select>
                </div>
                <p class="tiny muted">开启过滤后，练习模式会跳过你已经连续答对足够次数的题。</p>
              </div>
            </section>
          </div>

          <section class="card">
            <div class="card-h"><h3>数据备份</h3><span class="sub">浏览器清缓存会丢数据，建议定期导出</span></div>
            <div class="card-pad stack">
              <div class="grid g2">
                <div class="card card-pad" style="box-shadow:none;background:var(--bg-sunken);border-color:transparent">
                  <p class="bold small">完整备份（推荐）</p>
                  <p class="tiny muted" style="margin:4px 0 12px">题库 + 错题 + 收藏 + 笔记 + 模考记录 + 设置，一个 JSON 全包含。</p>
                  <button class="btn primary sm" data-act="exportAll">${icon('download')} 导出完整备份</button>
                </div>
                <div class="card card-pad" style="box-shadow:none;background:var(--bg-sunken);border-color:transparent">
                  <p class="bold small">恢复备份</p>
                  <p class="tiny muted" style="margin:4px 0 12px">选择之前导出的 JSON 文件导入。</p>
                  <button class="btn sm" data-act="importAll">${icon('upload')} 选择备份文件</button>
                  <input type="file" id="backupFile" accept=".json" hidden>
                </div>
                <div class="card card-pad" style="box-shadow:none;background:var(--bg-sunken);border-color:transparent">
                  <p class="bold small">只导出学习数据</p>
                  <p class="tiny muted" style="margin:4px 0 12px">错题本、收藏、笔记、模考记录（不含题库）。</p>
                  <button class="btn sm" data-act="exportLearn">${icon('download')} 导出学习数据</button>
                </div>
                <div class="card card-pad" style="box-shadow:none;background:var(--bg-sunken);border-color:transparent">
                  <p class="bold small">危险操作</p>
                  <p class="tiny muted" style="margin:4px 0 12px">清空全部数据，恢复初始题库。不可撤销。</p>
                  <button class="btn sm danger" data-act="wipe">${icon('trash')} 清空全部数据</button>
                </div>
              </div>
              <div class="row wrap" style="gap:20px;margin-top:6px">
                <div><div class="tiny muted">题库</div><div class="bold mono">${State.total} 题</div></div>
                <div><div class="tiny muted">答题记录</div><div class="bold mono">${o.total} 题次</div></div>
                <div><div class="tiny muted">模考记录</div><div class="bold mono">${State.exams.length} 次</div></div>
                <div><div class="tiny muted">占用</div><div class="bold mono" id="usage">—</div></div>
              </div>
            </div>
          </section>

          <section class="card card-pad small">
            <h3 style="font-size:14px;margin-bottom:8px">关于</h3>
            <p class="muted">低压电工特种作业（应急管理部）理论刷题工具 · 纯前端本地版，不联网、不上传、无需登录。</p>
            <p class="muted" style="margin-top:6px">题库来源：用户提供的《2026年低压电工作业 1314 题》（2025 年 12 月更新）；多选题为按《电工考证理论速记》整理的扩展题。速记口诀来自同一份速记资料。</p>
            <p class="muted" style="margin-top:6px"><b>本工具仅用于练习，考试要求以应急管理部门官方规定为准，不承诺任何考试结果。</b></p>
          </section>
        </div>`;

      // 交互
      root.querySelector('#setTheme').addEventListener('change', async (e) => {
        await A.Settings.set({ theme: e.target.value });
      });
      const fr = root.querySelector('#setFont');
      fr.addEventListener('input', () => { root.querySelector('#fontVal').textContent = fr.value + '%'; });
      fr.addEventListener('change', async () => { await A.Settings.set({ fontScale: +fr.value }); });
      root.querySelector('#setGoal').addEventListener('change', async (e) => {
        await A.Settings.set({ streakGoal: Math.max(5, +e.target.value || 20) });
      });
      [['setAutoNext', 'autoNext'], ['setSound', 'sound'], ['setNoCopy', 'examNoCopy']].forEach(([id, key]) => {
        const el = root.querySelector('#' + id);
        el.addEventListener('click', async () => {
          const v = !State.settings[key];
          el.classList.toggle('on', v);
          await A.Settings.set({ [key]: v });
        });
      });
      root.querySelector('#setMaster').addEventListener('change', async (e) => {
        await A.Settings.set({ hideMastered: +e.target.value });
      });

      root.querySelector('[data-act=exportAll]').addEventListener('click', async () => {
        const pack = await A.exportAll();
        A.downloadFile(`低压电工备份-${A.fmtDay(Date.now())}.json`, JSON.stringify(pack), 'application/json');
        A.toast('备份已导出');
      });
      root.querySelector('[data-act=exportLearn]').addEventListener('click', async () => {
        const pack = await A.exportAll();
        delete pack.questions;
        A.downloadFile(`低压电工学习数据-${A.fmtDay(Date.now())}.json`, JSON.stringify(pack), 'application/json');
        A.toast('学习数据已导出');
      });
      const bf = root.querySelector('#backupFile');
      root.querySelector('[data-act=importAll]').addEventListener('click', () => bf.click());
      bf.addEventListener('change', async () => {
        const f = bf.files[0];
        if (!f) return;
        try {
          const pack = JSON.parse(await f.text());
          const replace = await A.confirm({
            title: '恢复备份',
            html: `备份包含 <b>${pack.questions ? pack.questions.length : 0}</b> 道题、<b>${pack.recs ? pack.recs.length : 0}</b> 条答题记录。<br><br>选择「覆盖」会先清空现有题库再导入；「合并」则保留现有数据。`,
            okText: '覆盖导入',
            danger: true,
          });
          await A.importAll(pack, replace ? 'replace' : 'merge');
          A.toast('恢复完成');
          A.rerender();
        } catch (err) {
          A.toast('导入失败：' + err.message, 'bad');
        }
      });
      root.querySelector('[data-act=wipe]').addEventListener('click', async () => {
        if (!await A.confirm({
          title: '清空全部数据',
          html: '会删除题库、答题记录、收藏、笔记、模考历史，并重新载入内置题库。此操作<b>不可撤销</b>，建议先导出备份。',
          danger: true, okText: '确认清空',
        })) return;
        await A.DB.clear('q'); await A.DB.clear('rec'); await A.DB.clear('exam'); await A.DB.clear('kv');
        A.toast('已清空，正在重建…');
        await A.boot();
        location.reload();
      });

      // 占用估算
      estimateUsage(root.querySelector('#usage'));
    },
  };

  async function estimateUsage(el) {
    if (!el) return;
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const { usage } = await navigator.storage.estimate();
        el.textContent = (usage / 1024 / 1024).toFixed(1) + ' MB';
      } else el.textContent = '未知';
    } catch (e) { el.textContent = '未知'; }
  }

  /* ---------------- 速记口诀 ---------------- */
  Views.mnemonic = {
    title: '速记口诀',
    sub: '来自《电工考证理论速记（新版）》',
    wide: true,
    async render(root) {
      const row = await A.DB.get('kv', 'mnemonics');
      A.resetHandlers();
      const secs = (row && row.v) || [];
      if (!secs.length) {
        root.innerHTML = '<div class="empty"><strong>没有速记数据</strong></div>';
        return;
      }
      const [first, ...rest] = secs;
      root.innerHTML = `
        <div class="stack">
          <section class="card card-pad small" style="background:var(--brand-soft);border-color:transparent;color:var(--text)">
            <p><b>怎么用：</b>先背口诀，再刷对应考点。数字题（接地电阻 1/4/10/100Ω、安全电压 42/24/12V、安全距离 0.35/0.4/0.7/1.5m）是对口决的直接考查，背熟了基本不丢分。</p>
            <div class="row wrap" style="gap:8px;margin-top:10px">
              <button class="btn sm primary" data-act="drill">去刷题</button>
              <button class="btn sm" data-act="print">${icon('print')} 打印</button>
              <button class="btn sm ghost" data-act="expand">全部展开 / 收起</button>
            </div>
          </section>

          ${secs.map((s, i) => `
            <section class="card" data-sec="${i}">
              <div class="card-h" style="cursor:pointer" data-toggle="${i}">
                <span class="badge brand">${i + 1}</span>
                <h3 style="flex:1">${esc(s.title)}</h3>
                <span class="tiny muted">${s.items.length} 条</span>
                ${icon('arrowR')}
              </div>
              <div class="card-pad" data-body="${i}">
                <ol style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:9px">
                  ${s.items.map((it) => {
                    const segs = String(it).split(/[（(]([^）)]+)[）)]/);
                    const html = segs.map((seg, k) => (k % 2 === 1 ? `<b style="color:var(--brand-strong)">${esc(seg)}</b>` : esc(seg))).join('');
                    return `<li class="small" style="line-height:1.75">${html}</li>`;
                  }).join('')}
                </ol>
              </div>
            </section>`).join('')}
        </div>`;

      A.on('click', (e) => {
        const t = e.target.closest('[data-toggle]');
        if (t) {
          const body = root.querySelector(`[data-body="${t.dataset.toggle}"]`);
          body.hidden = !body.hidden;
          t.querySelector('svg').style.transform = body.hidden ? '' : 'rotate(90deg)';
          return;
        }
        const a = e.target.closest('[data-act]');
        if (!a) return;
        if (a.dataset.act === 'print') window.print();
        if (a.dataset.act === 'drill') A.go('practice');
        if (a.dataset.act === 'expand') {
          const hide = root.querySelector('[data-body="0"]').hidden;
          root.querySelectorAll('[data-body]').forEach((b) => { b.hidden = !hide; });
          root.querySelectorAll('[data-toggle] svg').forEach((s) => { s.style.transform = hide ? 'rotate(90deg)' : ''; });
        }
      });
    },
  };

  /* ---------------- 搜索详情页 ---------------- */
  Views.search = {
    title: '题目详情',
    sub: '',
    async render(root, params) {
      const q = params.id ? await A.DB.get('q', +params.id) : null;
      A.resetHandlers();
      if (!q) {
        root.innerHTML = `<div class="empty">${icon('search')}<strong>没有找到这道题</strong>
          <button class="btn primary" data-act="s">重新搜索</button></div>`;
        A.on('click', (e) => { if (e.target.closest('[data-act=s]')) A.openSearch(); });
        return;
      }
      const rec = A.getRec(q.id);
      root.innerHTML = `
        <div class="stack">
          <div class="practice-bar">
            <button class="btn sm ghost" data-act="back">${icon('arrowL')} 返回</button>
            <button class="btn sm ghost" data-act="search">${icon('search')} 搜索</button>
            <span class="spacer"></span>
            <button class="btn sm ${rec.fav ? 'primary' : ''}" data-act="fav">${icon('star')} ${rec.fav ? '已收藏' : '收藏'}</button>
            <button class="btn sm" data-act="note">${icon('note')} 笔记</button>
          </div>
          <section class="card qcard">
            <div class="qhead">
              <span class="badge ${TYPE_CLASS[q.type]}">${TYPE_LABEL[q.type]}</span>
              <span class="badge">${esc(q.tag)}</span>
              <span class="badge">难度 ${A.DIFF_LABEL[q.diff]}</span>
              ${q.hot ? '<span class="badge gold">高频</span>' : ''}
              ${q.ver === 'new' ? '<span class="badge warn">新版更新</span>' : ''}
            </div>
            <div class="qstem">${esc(q.stem)}</div>
            <div class="opts">
              ${q.options.map((t, i) => {
                const key = q.type === 'judge' ? (i === 0 ? 'T' : 'F') : LETTERS[i];
                const cls = String(q.answer).includes(key) ? ' correct locked' : ' locked';
                return `<div class="opt${cls}"><span class="opt-key">${q.type === 'judge' ? (i === 0 ? '对' : '错') : key}</span><span class="opt-text">${esc(t)}</span></div>`;
              }).join('')}
            </div>
            <div class="verdict ok">
              <div class="vh">${icon('check')} 正确答案：${esc(q.type === 'judge' ? (q.answer === 'T' ? '正确' : '错误') : q.answer)}</div>
              <div class="ana">${esc(q.analysis)}</div>
            </div>
            ${rec.wrong ? `<p class="tiny tiny muted" style="margin-top:10px">你对这道题做错过 ${rec.wrong} 次，答对 ${rec.right} 次。</p>` : ''}
          </section>
        </div>`;
      A.on('click', async (e) => {
        const a = e.target.closest('[data-act]');
        if (!a) return;
        if (a.dataset.act === 'back') history.length > 1 ? history.back() : A.go('home');
        if (a.dataset.act === 'search') A.openSearch();
        if (a.dataset.act === 'fav') { rec.fav = !rec.fav; A.saveRec(q.id); A.toast(rec.fav ? '已收藏' : '已取消'); A.rerender(); }
        if (a.dataset.act === 'note') {
          A.modal({
            title: '我的笔记',
            bodyHTML: `<textarea id="nt" style="min-height:140px">${esc(rec.note || '')}</textarea>`,
            footHTML: `<button class="btn" data-close>取消</button><button class="btn primary" data-save>保存</button>`,
            onMount: (box, close) => box.querySelector('[data-save]').addEventListener('click', () => {
              rec.note = box.querySelector('#nt').value.trim();
              A.saveRec(q.id); close(); A.toast('已保存'); A.rerender();
            }),
          });
        }
      });
    },
  };
})();
