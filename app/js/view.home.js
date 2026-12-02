/* ============================================================
   首页
   ============================================================ */
(function () {
  'use strict';
  const A = window.App;
  const { $, esc, State, icon } = A;
  const Views = window.Views = window.Views || {};

  function greeting() {
    const h = new Date().getHours();
    if (h < 6) return '夜深了';
    if (h < 11) return '早上好';
    if (h < 14) return '中午好';
    if (h < 18) return '下午好';
    return '晚上好';
  }

  Views.home = {
    title: '首页',
    sub: '低压电工特种作业 · 本地刷题',
    async render(root) {
      A.resetHandlers();
      const o = A.Stats.overview();
      const exams = State.exams.slice(0, 3);
      const last = exams[0];
      const tagStats = A.Stats.byTag(new Map());
      // 薄弱考点：错题最多前 4
      const weakTags = tagStats.filter((t) => t.wrong > 0).slice(0, 4);
      const tagRows = Array.from(State.tags.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);

      root.innerHTML = `
      <div class="stack">
        <section class="hero">
          <h2>${greeting()}，今天也来练几道</h2>
          <p>面向低压电工特种作业证（应急管理部）理论考试：单选 / 多选 / 判断题，100 题 120 分钟，80 分及格。数据只保存在本机浏览器，不联网、不上传。</p>
          <div class="hero-stats">
            <div class="hero-stat"><b>${o.seen}</b><span>已刷题目</span></div>
            <div class="hero-stat"><b>${o.accuracy}%</b><span>总正确率</span></div>
            <div class="hero-stat"><b>${o.wrongQ}</b><span>错题待攻</span></div>
            <div class="hero-stat"><b>${last ? last.score : '—'}</b><span>最近模考</span></div>
          </div>
          <div class="hero-actions">
            <button class="btn primary lg" data-act="continue">${icon('practice')} 继续刷题</button>
            <button class="btn ghost lg" data-act="exam">${icon('exam')} 开始模考</button>
            ${o.wrongQ ? `<button class="btn ghost lg" data-act="wrong">${icon('x')} 刷错题 ${o.wrongQ}</button>` : ''}
          </div>
        </section>

        <div class="grid g4">
          <div class="card stat-tile">
            <div class="k">题库总量</div>
            <div class="v">${State.total}</div>
            <div class="d">单选 ${State.typeCount.single} · 多选 ${State.typeCount.multi} · 判断 ${State.typeCount.judge}</div>
          </div>
          <div class="card stat-tile">
            <div class="k">今日进度</div>
            <div class="v">${todayCount()}</div>
            <div class="d">目标 ${State.settings.streakGoal} 题</div>
          </div>
          <div class="card stat-tile">
            <div class="k">已掌握</div>
            <div class="v">${masteredCount()}</div>
            <div class="d">连续答对 ≥2 次</div>
          </div>
          <div class="card stat-tile">
            <div class="k">覆盖率</div>
            <div class="v">${o.coverage}%</div>
            <div class="d">已做 ${o.seen} / ${State.total}</div>
          </div>
        </div>

        <div class="grid g2">
          <section class="card">
            <div class="card-h"><h3>快速开始</h3><span class="sub">按模式选</span></div>
            <div class="card-pad entry-list">
              ${entry('practice', 'seq', 'practice', '顺序刷题', '从第 1 题按题库顺序往后做', 'brand')}
              ${entry('practice', 'random', 'refresh', '随机抽题', '打乱顺序，适合快速过一遍', '')}
              ${entry('practice', 'wrong', 'x', '错题重刷', o.wrongQ ? `${o.wrongQ} 道做错过的题` : '还没有错题，先去练习', 'bad')}
              ${entry('practice', 'fav', 'star', '收藏夹', o.fav ? `${o.fav} 道已收藏` : '把易混难记的题标星', 'gold')}
            </div>
          </section>

          <section class="card">
            <div class="card-h"><h3>考点专项</h3><button class="btn sm ghost" data-act="alltags">全部 ${State.tags.size} 个</button></div>
            <div class="card-pad">
              <div class="row wrap" style="gap:8px">
                ${tagRows.map(([t, n]) => `<button class="chip" data-tag="${esc(t)}">${esc(t)}<span class="n">${n}</span></button>`).join('')}
              </div>
              <p class="tiny muted" style="margin-top:14px">按考点定向刷题，适合考前专项突破。点标签直接开刷。</p>
            </div>
          </section>
        </div>

        ${weakTags.length ? `
        <section class="card">
          <div class="card-h"><h3>薄弱考点</h3><span class="sub">按错题数排序</span></div>
          <div class="card-pad stack">
            ${weakTags.map((t) => `
              <div>
                <div class="row small" style="margin-bottom:5px">
                  <span class="bold">${esc(t.tag)}</span>
                  <span class="badge bad">错 ${t.wrong}</span>
                  <span class="spacer"></span>
                  <span class="muted tiny">正确率 ${t.acc == null ? '—' : t.acc + '%'}</span>
                  <button class="btn sm" data-tag="${esc(t.tag)}">去练</button>
                </div>
                <div class="progress"><i style="width:${t.acc == null ? 0 : t.acc}%;background:var(--bad)"></i></div>
              </div>`).join('')}
          </div>
        </section>` : ''}

        <div class="grid g2">
          <section class="card">
            <div class="card-h"><h3>最近模考</h3><button class="btn sm ghost" data-act="examHis">全部记录</button></div>
            <div class="card-pad">
              ${exams.length ? exams.map((e) => `
                <div class="list-row">
                  <span class="badge ${e.pass ? 'ok' : 'bad'}">${e.pass ? '及格' : '未及格'}</span>
                  <span class="bold mono">${e.score} 分</span>
                  <span class="muted tiny">${e.correct}/${e.total} 题 · ${A.fmtTime(e.used)}</span>
                  <span class="spacer"></span>
                  <span class="muted tiny">${A.fmtDay(e.at)}</span>
                  <button class="btn sm ghost" data-review="${e.id}">回看</button>
                </div>`).join('')
                : `<div class="empty" style="padding:26px 10px">${icon('exam')}<strong>还没有模考记录</strong><span class="tiny">模考按 100 题 120 分钟，80 分及格</span></div>`}
            </div>
          </section>

          <section class="card">
            <div class="card-h"><h3>备考小贴士</h3></div>
            <div class="card-pad stack small" style="color:var(--text-2)">
              <p>· 多选题必须与标准答案<strong>完全一致</strong>才得分，漏选、错选都是 0 分。</p>
              <p>· 数字题最容易混：接地电阻 4Ω／10Ω、安全电压 42／24／12V、安全距离 0.35／0.4m。</p>
              <p>· 考试模式下不显示解析，交卷后才能看答案，和真实考场一致。</p>
              <p>· 数据存在浏览器本地，建议定期到「设置与备份」导出 JSON 备份。</p>
              <p class="tiny muted">本工具仅用于练习，考试要求以应急管理部门官方规定为准，不承诺任何考试结果。</p>
            </div>
          </section>
        </div>
      </div>`;

      A.on('click', async (e) => {
        const act = e.target.closest('[data-act]');
        if (act) {
          const a = act.dataset.act;
          if (a === 'continue') return A.go('practice', { mode: 'seq' });
          if (a === 'exam') return A.go('exam');
          if (a === 'wrong') return A.go('practice', { mode: 'wrong', fresh: 1 });
          if (a === 'random') return A.go('practice', { mode: 'random', fresh: 1 });
          if (a === 'fav') return A.go('practice', { mode: 'fav', fresh: 1 });
          if (a === 'alltags') return showAllTags();
          if (a === 'examHis') return A.go('exam', { tab: 'history' });
        }
        const t = e.target.closest('[data-tag]');
        if (t) return A.go('practice', { mode: 'tag', tag: t.dataset.tag, fresh: 1 });
        const r = e.target.closest('[data-review]');
        if (r) return A.go('review', { id: r.dataset.review });
      });
    },
  };

  function entry(route, mode, ico, title, desc, cls) {
    return `<button class="entry" data-act="${mode === 'seq' ? 'continue' : mode}">
      <span class="entry-ico ${cls}">${icon(ico)}</span>
      <span class="entry-body"><strong>${esc(title)}</strong><span>${esc(desc)}</span></span>
      ${icon('arrowR')}
    </button>`;
  }

  function todayCount() {
    const k = A.dayKey(Date.now());
    let n = 0;
    State.recs.forEach((r) => { if (r.lastAt && A.dayKey(r.lastAt) === k && r.seen) n++; });
    return n;
  }
  function masteredCount() {
    let n = 0;
    State.recs.forEach((r) => { if (r.streak >= 2) n++; });
    return n;
  }

  function showAllTags() {
    const rows = Array.from(State.tags.entries()).sort((a, b) => b[1] - a[1]);
    const m = A.modal({
      title: '全部考点（' + rows.length + '）',
      bodyHTML: `<div class="row wrap" style="gap:8px">
        ${rows.map(([t, n]) => `<button class="chip" data-tag="${esc(t)}">${esc(t)}<span class="n">${n}</span></button>`).join('')}
      </div>`,
      onMount: (box, close) => {
        box.addEventListener('click', (e) => {
          const b = e.target.closest('[data-tag]');
          if (b) { close(); A.go('practice', { mode: 'tag', tag: b.dataset.tag }); }
        });
      },
    });
  }
})();
