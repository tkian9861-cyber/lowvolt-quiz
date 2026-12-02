/* ============================================================
   数据统计 / 错题本 / 收藏夹
   ============================================================ */
(function () {
  'use strict';
  const A = window.App;
  const { $, esc, State, icon, TYPE_LABEL, TYPE_CLASS, LETTERS } = A;
  const Views = window.Views = window.Views || {};

  /* ---------------- 数据统计 ---------------- */
  Views.stats = {
    title: '数据统计',
    sub: '正确率、薄弱考点与模考趋势',
    wide: true,
    async render(root) {
      A.resetHandlers();
      const o = A.Stats.overview();
      const all = await A.DB.all('q');
      const qMap = new Map(all.map((q) => [q.id, q]));
      const tagStats = A.Stats.byTag(qMap);
      const trend = State.exams.slice(0, 12).slice().reverse();
      const hardList = Array.from(State.recs.values()).filter((r) => r.wrong >= 2)
        .sort((a, b) => b.wrong - a.wrong).slice(0, 10);

      root.innerHTML = `
        <div class="stack">
          <div class="grid g4">
            ${tile('累计做题', o.total, `${o.seen} 道不同的题`)}
            ${tile('总正确率', o.accuracy + '%', `答对 ${o.right} / ${o.total}`)}
            ${tile('错题数量', o.wrongQ, `占比 ${o.seen ? Math.round(o.wrongQ / o.seen * 100) : 0}%`)}
            ${tile('覆盖率', o.coverage + '%', `${o.seen}/${State.total} 道已练`)}
          </div>

          <div class="grid g2">
            <section class="card">
              <div class="card-h"><h3>最近模考成绩</h3><span class="sub">最多 12 次</span></div>
              <div class="card-pad">
                ${trend.length ? `
                  <div class="trend">${renderTrend(trend)}</div>
                  ${trend.length > 1 ? `
                  <div class="row tiny muted" style="justify-content:space-between;margin-top:10px">
                    <span class="mono">${A.fmtDay(trend[0].at)}</span>
                    <span class="mono">${A.fmtDay(trend[trend.length - 1].at)}</span>
                  </div>
                  <p class="tiny muted" style="margin-top:8px">及格线 ${trend[trend.length - 1].passLine || 80} 分</p>` : ''}`
                  : `<div class="empty" style="padding:30px 10px">${icon('chart')}<strong>还没有模考数据</strong><span class="tiny">考一次就会出现在这里</span></div>`}
              </div>
            </section>

            <section class="card">
              <div class="card-h"><h3>答题情况</h3></div>
              <div class="card-pad stack">
                <div class="row small"><span>答对</span><span class="spacer"></span><b class="mono" style="color:var(--ok)">${o.right}</b></div>
                <div class="progress"><i style="width:${o.total ? o.right / o.total * 100 : 0}%;background:var(--ok)"></i></div>
                <div class="row small"><span>答错</span><span class="spacer"></span><b class="mono" style="color:var(--bad)">${o.wrong}</b></div>
                <div class="progress"><i style="width:${o.total ? o.wrong / o.total * 100 : 0}%;background:var(--bad)"></i></div>
                <div class="row" style="margin-top:6px;gap:20px">
                  <div><div class="tiny muted">收藏</div><div class="bold mono">${o.fav}</div></div>
                  <div><div class="tiny muted">待复习</div><div class="bold mono">${o.flag}</div></div>
                  <div><div class="tiny muted">笔记</div><div class="bold mono">${o.notes}</div></div>
                  <div><div class="tiny muted">反复错</div><div class="bold mono">${o.hardQ}</div></div>
                </div>
              </div>
            </section>
          </div>

          <section class="card">
            <div class="card-h"><h3>薄弱考点</h3><span class="sub">按做错次数排序，点右侧可直接专项刷</span></div>
            <div class="card-pad">
              ${tagStats.length ? `
              <div class="table-wrap">
                <table class="tbl">
                  <thead><tr><th>考点</th><th>做过</th><th>答对</th><th>答错</th><th style="width:34%">正确率</th><th></th></tr></thead>
                  <tbody>
                    ${tagStats.map((t) => `<tr>
                      <td class="bold">${esc(t.tag)}</td>
                      <td class="num mono">${t.seen}</td>
                      <td class="num mono" style="color:var(--ok)">${t.right}</td>
                      <td class="num mono" style="color:${t.wrong ? 'var(--bad)' : 'inherit'}">${t.wrong}</td>
                      <td>
                        <div class="row" style="gap:8px">
                          <div class="progress" style="flex:1"><i style="width:${t.acc == null ? 0 : t.acc}%;background:${t.acc == null ? 'var(--line-strong)' : t.acc >= 80 ? 'var(--ok)' : t.acc >= 60 ? 'var(--warn)' : 'var(--bad)'}"></i></div>
                          <span class="tiny mono muted" style="width:38px;text-align:right">${t.acc == null ? '—' : t.acc + '%'}</span>
                        </div>
                      </td>
                      <td style="text-align:right"><button class="btn sm" data-tag="${esc(t.tag)}">刷</button></td>
                    </tr>`).join('')}
                  </tbody>
                </table>
              </div>` : `<div class="empty" style="padding:26px 10px">${icon('chart')}<strong>还没有答题记录</strong></div>`}
            </div>
          </section>

          <section class="card">
            <div class="card-h"><h3>反复做错的题</h3><span class="sub">错 2 次以上，重点攻克</span></div>
            <div class="card-pad">
              ${hardList.length ? `<div class="stack">${hardRows(hardList, qMap)}</div>`
                : `<div class="empty" style="padding:26px 10px">${icon('check')}<strong>暂无反复做错的题</strong><span class="tiny">保持住</span></div>`}
            </div>
          </section>

          <div class="row wrap no-print">
            <button class="btn" data-act="report">${icon('download')} 导出刷题报告</button>
            <button class="btn" data-act="wrongPdf">${icon('print')} 打印错题本</button>
            <button class="btn ghost" data-act="reset">${icon('refresh')} 重置统计</button>
          </div>
        </div>`;

      A.on('click', (e) => {
        const t = e.target.closest('[data-tag]');
        if (t) return A.go('practice', { mode: 'tag', tag: t.dataset.tag, fresh: 1 });
        const q = e.target.closest('[data-q]');
        if (q) return A.openQDetail(+q.dataset.q, qMap.get(+q.dataset.q));
        const a = e.target.closest('[data-act]');
        if (!a) return;
        if (a.dataset.act === 'report') exportReport(o, tagStats, qMap);
        if (a.dataset.act === 'wrongPdf') A.go('wrong', { print: 1 });
        if (a.dataset.act === 'reset') resetStats();
      });
    },
  };

  function tile(k, v, d) {
    return `<div class="card stat-tile"><div class="k">${k}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
  }

  function hardRows(hardList, qMap) {
    return hardList.map((r) => {
      const q = qMap.get(r.id);
      if (!q) return '';
      const stem = q.stem.length > 64 ? q.stem.slice(0, 64) + '…' : q.stem;
      return '<div class="list-row" style="align-items:flex-start">'
        + '<span class="badge bad">错 ' + r.wrong + '</span>'
        + '<div style="flex:1;min-width:0">'
        + '<div class="small" style="font-weight:520">' + esc(stem) + '</div>'
        + '<div class="tiny muted" style="margin-top:2px">' + esc(q.tag) + ' · ' + TYPE_LABEL[q.type] + '</div>'
        + '</div>'
        + '<button class="btn sm" data-q="' + q.id + '">解析</button>'
        + '</div>';
    }).join('');
  }

  function renderTrend(list) {
    if (list.length === 1) {
      const e = list[0];
      const pass = e.passLine || 80;
      return `<div class="stack" style="padding:8px 0">
        <div class="row" style="align-items:flex-end;gap:8px">
          <b style="font-size:34px;line-height:1;font-variant-numeric:tabular-nums;color:${e.pass ? 'var(--ok)' : 'var(--bad)'}">${e.score}</b>
          <span class="tiny muted" style="padding-bottom:4px">分 / 满分 100 · 及格线 ${pass}</span>
        </div>
        <div class="progress" style="height:10px"><i style="width:${e.score}%;background:${e.pass ? 'var(--ok)' : 'var(--bad)'}"></i></div>
        <p class="tiny muted">${A.fmtDate(e.at)} · 正确 ${e.correct}/${e.total} · 用时 ${A.fmtTime(e.used)}</p>
        <p class="tiny muted">再考几次就能看到成绩趋势曲线。</p>
      </div>`;
    }
    const max = 100;
    const w = 100 / Math.max(list.length, 1);
    const pts = list.map((e, i) => {
      const x = w * i + w / 2;
      const y = 100 - (e.score / max) * 100;
      return { x, y, e };
    });
    const line = pts.map((p) => `${p.x},${p.y}`).join(' ');
    const passY = 100 - ((list[list.length - 1].passLine || 80) / max) * 100;
    return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="width:100%;height:150px;overflow:visible">
      <line x1="0" y1="${passY}" x2="100" y2="${passY}" stroke="var(--line-strong)" stroke-width="0.4" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"/>
      <polyline points="${line}" fill="none" stroke="var(--brand)" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
      ${pts.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="1.6" fill="${p.e.pass ? 'var(--ok)' : 'var(--bad)'}" vector-effect="non-scaling-stroke"/>`).join('')}
      ${pts.map((p) => `<text x="${p.x}" y="${p.y - 4}" font-size="3.4" text-anchor="middle" fill="var(--text-3)">${p.e.score}</text>`).join('')}
    </svg>`;
  }

  async function resetStats() {
    if (!await A.confirm({
      title: '重置统计',
      html: '将清空所有答题记录、错题本、收藏标记与模考历史（<b>题库本身不会删除</b>）。建议先导出备份。',
      danger: true, okText: '确认重置',
    })) return;
    await A.DB.clear('rec');
    await A.DB.clear('exam');
    State.recs = new Map();
    State.exams = [];
    A.toast('已重置');
    A.rerender();
  }

  async function exportReport(o, tagStats, qMap) {
    const lines = [];
    lines.push('低压电工刷题 · 学习报告');
    lines.push('导出时间：' + A.fmtDate(Date.now()));
    lines.push('');
    lines.push(`题库总量：${State.total} 题（单选 ${State.typeCount.single} / 多选 ${State.typeCount.multi} / 判断 ${State.typeCount.judge}）`);
    lines.push(`累计作答：${o.total} 题次，答对 ${o.right}，答错 ${o.wrong}，总正确率 ${o.accuracy}%`);
    lines.push(`已练题目：${o.seen} 道，覆盖率 ${o.coverage}%`);
    lines.push(`错题 ${o.wrongQ} 道，其中反复错 ${o.hardQ} 道；收藏 ${o.fav} 道，待复习 ${o.flag} 道`);
    lines.push('');
    lines.push('【薄弱考点】');
    tagStats.filter((t) => t.wrong > 0).slice(0, 10).forEach((t, i) => {
      lines.push(`${i + 1}. ${t.tag}：做过 ${t.seen}，答错 ${t.wrong}，正确率 ${t.acc == null ? '—' : t.acc + '%'}`);
    });
    lines.push('');
    lines.push('【模考记录】');
    if (!State.exams.length) lines.push('（暂无）');
    State.exams.slice(0, 20).forEach((e) => {
      lines.push(`${A.fmtDate(e.at)}  ${e.score} 分  ${e.pass ? '及格' : '未及格'}  正确 ${e.correct}/${e.total}  用时 ${A.fmtTime(e.used)}`);
    });
    lines.push('');
    lines.push('说明：本工具仅用于练习，考试要求以应急管理部门官方规定为准。');
    downloadFile(`低压电工学习报告-${A.fmtDay(Date.now())}.txt`, lines.join('\n'), 'text/plain');
  }

  function downloadFile(name, content, mime) {
    const blob = new Blob([content], { type: (mime || 'text/plain') + ';charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  A.downloadFile = downloadFile;

  /* ---------------- 错题本 ---------------- */
  Views.wrong = {
    title: '错题本',
    sub: '做错的题自动收集',
    wide: true,
    async render(root, params) {
      A.resetHandlers();
      const all = await A.DB.all('q');
      const qMap = new Map(all.map((q) => [q.id, q]));
      const recs = Array.from(State.recs.values()).filter((r) => r.wrong > 0)
        .sort((a, b) => b.wrong - a.wrong || b.lastAt - a.lastAt);
      const items = recs.map((r) => ({ r, q: qMap.get(r.id) })).filter((x) => x.q);
      const filterTag = params.tag || '';
      const shown = filterTag ? items.filter((x) => x.q.tag === filterTag) : items;
      const tags = Array.from(new Set(items.map((x) => x.q.tag)));

      root.innerHTML = `
        <div class="stack">
          <div class="practice-bar no-print">
            <span class="badge bad">错题 ${items.length}</span>
            <span class="badge">反复错 ${items.filter((x) => x.r.wrong >= 2).length}</span>
            <span class="spacer"></span>
            <button class="btn sm primary" data-act="drill" ${items.length ? '' : 'disabled'}>${icon('practice')} 开始刷错题</button>
            <button class="btn sm" data-act="hard" ${items.filter((x) => x.r.wrong >= 2).length ? '' : 'disabled'}>只刷反复错</button>
            <button class="btn sm" data-act="print" ${items.length ? '' : 'disabled'}>${icon('print')} 打印</button>
            <button class="btn sm danger" data-act="clear" ${items.length ? '' : 'disabled'}>${icon('trash')} 清空</button>
          </div>

          ${tags.length ? `<div class="row wrap no-print" style="gap:8px">
            <button class="chip ${!filterTag ? 'on' : ''}" data-f="*">全部 ${items.length}</button>
            ${tags.map((t) => `<button class="chip ${filterTag === t ? 'on' : ''}" data-f="${esc(t)}">${esc(t)}<span class="n">${items.filter((x) => x.q.tag === t).length}</span></button>`).join('')}
          </div>` : ''}

          ${shown.length ? `<div class="stack">
            ${shown.map(({ r, q }) => `<section class="card qcard">
              <div class="qhead">
                <span class="badge ${TYPE_CLASS[q.type]}">${TYPE_LABEL[q.type]}</span>
                <span class="badge">${esc(q.tag)}</span>
                <span class="badge bad">错 ${r.wrong} 次</span>
                ${r.wrong >= 2 ? '<span class="badge warn">重点</span>' : ''}
                <span class="spacer"></span>
                <span class="tiny muted">${r.lastAt ? A.ago(r.lastAt) : ''}</span>
                <button class="btn sm" data-q="${q.id}">看解析</button>
              </div>
              <div class="qstem">${esc(q.stem)}</div>
              <div class="opts">
                ${q.options.map((t, i) => {
                  const key = q.type === 'judge' ? (i === 0 ? 'T' : 'F') : LETTERS[i];
                  const isAns = String(q.answer).includes(key);
                  const isMine = String(r.lastAns || '').includes(key);
                  const cls = ' locked' + (isAns ? ' correct' : (isMine ? ' wrong' : ''));
                  return `<div class="opt${cls}"><span class="opt-key">${q.type === 'judge' ? (i === 0 ? '对' : '错') : key}</span><span class="opt-text">${esc(t)}</span></div>`;
                }).join('')}
              </div>
            </section>`).join('')}
          </div>` : `<div class="empty">${icon('check')}<strong>错题本是空的</strong><span class="tiny">做错的题会自动收进来</span></div>`}
        </div>`;

      A.on('click', (e) => {
        const f = e.target.closest('[data-f]');
        if (f) { A.go('wrong', { tag: f.dataset.f === '*' ? '' : f.dataset.f }); return; }
        const q = e.target.closest('[data-q]');
        if (q) { const qq = qMap.get(+q.dataset.q); return A.openQDetail(+q.dataset.q, qq); }
        const a = e.target.closest('[data-act]');
        if (!a) return;
        const act = a.dataset.act;
        if (act === 'drill') A.go('practice', { mode: 'wrong', fresh: 1 });
        if (act === 'hard') A.go('practice', { mode: 'hard', fresh: 1 });
        if (act === 'print') printWrong();
        if (act === 'clear') clearWrong();
      });
      if (params.print) setTimeout(printWrong, 400);
    },
  };

  async function clearWrong() {
    if (!await A.confirm({
      title: '清空错题本',
      html: '将把所有题的“做错”计数清零，错题本会变空。<b>已答对/答错的统计不影响。</b>收藏、笔记、模考记录都会保留。',
      danger: true, okText: '清空错题本',
    })) return;
    State.recs.forEach((r) => { r.wrong = 0; r.hard = 0; });
    await A.DB.bulk('rec', Array.from(State.recs.values()));
    A.toast('错题本已清空');
    A.rerender();
  }

  async function printWrong() {
    A.toast('正在生成打印视图…');
    setTimeout(() => window.print(), 300);
  }

  /* ---------------- 收藏夹 ---------------- */
  Views.fav = {
    title: '收藏夹',
    sub: '你标星的题',
    wide: true,
    async render(root) {
      const all = await A.DB.all('q');
      const qMap = new Map(all.map((q) => [q.id, q]));
      const items = Array.from(State.recs.values()).filter((r) => r.fav)
        .sort((a, b) => b.lastAt - a.lastAt).map((r) => ({ r, q: qMap.get(r.id) })).filter((x) => x.q);
      const flagItems = Array.from(State.recs.values()).filter((r) => r.flag).length;

      root.innerHTML = `
        <div class="stack">
          <div class="practice-bar no-print">
            <span class="badge gold">收藏 ${items.length}</span>
            <span class="badge">待复习 ${flagItems}</span>
            <span class="spacer"></span>
            <button class="btn sm primary" data-act="drill" ${items.length ? '' : 'disabled'}>${icon('star')} 刷收藏题</button>
            <button class="btn sm" data-act="drillFlag" ${flagItems ? '' : 'disabled'}>刷待复习</button>
            <button class="btn sm" data-act="export" ${items.length ? '' : 'disabled'}>${icon('download')} 导出</button>
            <button class="btn sm" data-act="print" ${items.length ? '' : 'disabled'}>${icon('print')} 打印</button>
          </div>
          ${items.length ? `<div class="stack">
            ${items.map(({ r, q }) => `<section class="card qcard">
              <div class="qhead">
                <span class="badge ${TYPE_CLASS[q.type]}">${TYPE_LABEL[q.type]}</span>
                <span class="badge">${esc(q.tag)}</span>
                ${q.hot ? '<span class="badge gold">高频</span>' : ''}
                ${r.note ? '<span class="badge brand">有笔记</span>' : ''}
                <span class="spacer"></span>
                <button class="btn sm ghost" data-unfav="${q.id}">${icon('x')} 取消收藏</button>
                <button class="btn sm" data-q="${q.id}">看解析</button>
              </div>
              <div class="qstem">${esc(q.stem)}</div>
              ${r.note ? `<p class="tiny muted" style="margin-top:8px">笔记：${esc(r.note)}</p>` : ''}
            </section>`).join('')}
          </div>` : `<div class="empty">${icon('star')}<strong>收藏夹是空的</strong><span class="tiny">练习时点右上角星标，把易混题收进来</span></div>`}
        </div>`;

      A.on('click', async (e) => {
        const q = e.target.closest('[data-q]');
        if (q) return A.openQDetail(+q.dataset.q, qMap.get(+q.dataset.q));
        const uf = e.target.closest('[data-unfav]');
        if (uf) {
          const r = A.getRec(+uf.dataset.unfav);
          r.fav = false; A.saveRec(r.id);
          A.toast('已取消收藏');
          A.rerender();
          return;
        }
        const a = e.target.closest('[data-act]');
        if (!a) return;
        const act = a.dataset.act;
        if (act === 'drill') A.go('practice', { mode: 'fav', fresh: 1 });
        if (act === 'drillFlag') A.go('practice', { mode: 'flag', fresh: 1 });
        if (act === 'print') setTimeout(() => window.print(), 300);
        if (act === 'export') {
          const data = items.map(({ q }) => ({
            题型: TYPE_LABEL[q.type], 题干: q.stem, 选项: q.options.join(' | '),
            答案: q.type === 'judge' ? (q.answer === 'T' ? '正确' : '错误') : q.answer,
            解析: q.analysis, 考点: q.tag,
          }));
          A.downloadFile(`收藏题-${A.fmtDay(Date.now())}.json`, JSON.stringify(data, null, 2), 'application/json');
          A.toast('已导出 JSON');
        }
      });
    },
  };
})();
