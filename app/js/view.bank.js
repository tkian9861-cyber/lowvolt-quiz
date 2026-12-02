/* ============================================================
   题库管理
   ============================================================ */
(function () {
  'use strict';
  const A = window.App;
  const { $, $$, esc, State, icon, TYPE_LABEL, TYPE_CLASS, DIFF_LABEL, LETTERS } = A;
  const Views = window.Views = window.Views || {};

  const PAGE_SIZE = 20;
  const F = {
    page: 0, kw: '', type: '', tag: '', ver: '',
    ids: [], total: 0,
  };

  Views.bank = {
    title: '题库管理',
    sub: 'Excel 导入、编辑、备份导出',
    wide: true,
    async render(root, params) {
      F.page = 0; F.kw = ''; F.type = ''; F.tag = ''; F.ver = '';
      if (params.tab === 'import') return renderImport(root);
      await renderList(root);
    },
  };

  /* ---------------- 列表 ---------------- */
  async function renderList(root) {
    A.resetHandlers();
    const all = await A.DB.all('q');
    let list = all;
    if (F.kw) {
      const k = F.kw;
      list = list.filter((q) => (q.stem + q.analysis + q.options.join('') + q.tag).includes(k));
    }
    if (F.type) list = list.filter((q) => q.type === F.type);
    if (F.tag) list = list.filter((q) => q.tag === F.tag);
    if (F.ver) list = list.filter((q) => q.ver === F.ver);
    list.sort((a, b) => a.id - b.id);
    F.total = list.length;
    const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    F.page = A.clamp(F.page, 0, pageCount - 1);
    const pageItems = list.slice(F.page * PAGE_SIZE, F.page * PAGE_SIZE + PAGE_SIZE);

    root.innerHTML = `
      <div class="stack">
        <div class="grid g4">
          <div class="card stat-tile"><div class="k">题库总量</div><div class="v">${all.length}</div></div>
          <div class="card stat-tile"><div class="k">旧版题库</div><div class="v">${all.filter((q) => q.ver !== 'new').length}</div><div class="d">原有题库</div></div>
          <div class="card stat-tile"><div class="k">新版更新题</div><div class="v">${all.filter((q) => q.ver === 'new').length}</div><div class="d">可单独加题</div></div>
          <div class="card stat-tile"><div class="k">当前筛选</div><div class="v">${list.length}</div><div class="d">共 ${pageCount} 页</div></div>
        </div>

        <section class="card">
          <div class="card-h">
            <h3>题目列表</h3>
            <span class="sub">每页 ${PAGE_SIZE} 条，分页加载避免卡顿</span>
          </div>
          <div class="card-pad no-print" style="padding-bottom:0">
            <div class="row wrap" style="gap:8px">
              <input type="search" id="bankKw" placeholder="搜索题干 / 解析" value="${esc(F.kw)}" style="flex:1;min-width:160px">
              <select id="bankType" style="width:auto">
                <option value="">全部题型</option>
                ${['single', 'multi', 'judge'].map((t) => `<option value="${t}" ${F.type === t ? 'selected' : ''}>${TYPE_LABEL[t]}</option>`).join('')}
              </select>
              <select id="bankVer" style="width:auto">
                <option value="">全部版本</option>
                <option value="old" ${F.ver === 'old' ? 'selected' : ''}>旧版题库</option>
                <option value="new" ${F.ver === 'new' ? 'selected' : ''}>新版更新题</option>
              </select>
              <select id="bankTag" style="width:auto">
                <option value="">全部考点</option>
                ${Array.from(State.tags.keys()).sort().map((t) => `<option value="${esc(t)}" ${F.tag === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
              </select>
              <button class="btn primary" data-act="add">${icon('plus')} 新增题目</button>
              <button class="btn" data-act="import">${icon('upload')} Excel 导入</button>
              <button class="btn" data-act="export">${icon('download')} 导出题库</button>
            </div>
          </div>

          <div class="table-wrap" style="border:0;border-radius:0;margin-top:14px">
            <table class="tbl">
              <thead><tr>
                <th style="width:56px">ID</th><th style="width:74px">题型</th><th>题干</th>
                <th style="width:96px">考点</th><th style="width:74px">答案</th><th style="width:110px">操作</th>
              </tr></thead>
              <tbody>
                ${pageItems.map((q) => `<tr>
                  <td class="num mono">${q.id}</td>
                  <td><span class="badge ${TYPE_CLASS[q.type]}">${TYPE_LABEL[q.type].slice(0, 2)}</span>${q.ver === 'new' ? '<span class="badge warn" style="margin-left:3px">新</span>' : ''}</td>
                  <td style="max-width:460px">
                    <div class="small" style="font-weight:520;cursor:pointer" data-q="${q.id}">${esc(q.stem.slice(0, 78))}${q.stem.length > 78 ? '…' : ''}</div>
                    <div class="tiny muted" style="margin-top:2px">${esc(q.options.join(' / ').slice(0, 72))}${q.options.join(' / ').length > 72 ? '…' : ''}</div>
                  </td>
                  <td class="tiny">${esc(q.tag)}</td>
                  <td class="mono bold" style="color:var(--ok)">${esc(q.type === 'judge' ? (q.answer === 'T' ? '正确' : '错误') : q.answer)}</td>
                  <td>
                    <button class="btn sm ghost" data-edit="${q.id}" title="编辑">${icon('edit')}</button>
                    <button class="btn sm ghost" data-del="${q.id}" title="删除">${icon('trash')}</button>
                  </td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>

          <div class="card-pad row" style="border-top:1px solid var(--line)">
            <span class="tiny muted">第 ${F.page + 1} / ${pageCount} 页 · 共 ${list.length} 题</span>
            <span class="spacer"></span>
            <button class="btn sm" data-page="first" ${F.page === 0 ? 'disabled' : ''}>« 首页</button>
            <button class="btn sm" data-page="prev" ${F.page === 0 ? 'disabled' : ''}>上一页</button>
            <button class="btn sm" data-page="next" ${F.page >= pageCount - 1 ? 'disabled' : ''}>下一页</button>
            <button class="btn sm" data-page="last" ${F.page >= pageCount - 1 ? 'disabled' : ''}>末页 »</button>
          </div>
        </section>

        <section class="card card-pad small no-print">
          <h3 style="font-size:14px;margin-bottom:8px">题库版本说明</h3>
          <p class="muted">应急管理厅题库会不定期更新。新增的题目建议标记为<b>「新版更新题」</b>，这样在练习时可以选择只刷更新题，快速补漏。</p>
          <div class="row wrap" style="margin-top:12px;gap:10px">
            <button class="btn sm" data-act="import">${icon('upload')} 批量导入新题</button>
            <button class="btn sm ghost" data-act="backup">${icon('download')} 导出完整备份</button>
            <button class="btn sm ghost" data-act="toMore">恢复到默认题库</button>
          </div>
        </section>
      </div>`;

    // 事件
    const kw = root.querySelector('#bankKw');
    let t = null;
    kw.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => { F.kw = kw.value.trim(); F.page = 0; renderList(root); }, 260);
    });
    ['bankType', 'bankVer', 'bankTag'].forEach((id) => {
      root.querySelector('#' + id).addEventListener('change', (e) => {
        F[id === 'bankType' ? 'type' : id === 'bankVer' ? 'ver' : 'tag'] = e.target.value;
        F.page = 0; renderList(root);
      });
    });

    A.on('click', async (e) => {
      const p = e.target.closest('[data-page]');
      if (p) {
        const pageCount = Math.max(1, Math.ceil(F.total / PAGE_SIZE));
        const d = p.dataset.page;
        F.page = d === 'first' ? 0 : d === 'last' ? pageCount - 1 : d === 'prev' ? F.page - 1 : F.page + 1;
        return renderList(root);
      }
      const ed = e.target.closest('[data-edit]');
      if (ed) return editQuestion(+ed.dataset.edit, root);
      const dl = e.target.closest('[data-del]');
      if (dl) {
        const q = await A.DB.get('q', +dl.dataset.del);
        if (!q) return;
        if (!await A.confirm({ title: '删除题目', html: `确定删除这道题？<br><span class="tiny muted">${esc(q.stem.slice(0, 60))}</span>`, danger: true, okText: '删除' })) return;
        await A.Bank.remove(q.id);
        A.toast('已删除');
        return renderList(root);
      }
      const qa = e.target.closest('[data-q]');
      if (qa) return A.openQDetail(+qa.dataset.q, await A.DB.get('q', +qa.dataset.q));
      const a = e.target.closest('[data-act]');
      if (!a) return;
      const act = a.dataset.act;
      if (act === 'add') return editQuestion(null, root);
      if (act === 'import') return A.go('bank', { tab: 'import' });
      if (act === 'export') return exportExcel();
      if (act === 'backup') return A.go('more', { tab: 'backup' });
      if (act === 'toMore') return A.go('more', { tab: 'backup' });
    });
  }

  /* ---------------- 新增/编辑 ---------------- */
  async function editQuestion(id, root) {
    const q = id ? await A.DB.get('q', id) : null;
    const isNew = !q;
    const tags = Array.from(State.tags.keys()).sort();

    const m = A.modal({
      title: isNew ? '新增题目' : '编辑题目',
      wide: true,
      bodyHTML: `
        <div class="stack">
          <div class="grid g3">
            <div class="field"><label>题型</label>
              <select id="fType">
                ${['single', 'multi', 'judge'].map((t) => `<option value="${t}" ${(q ? q.type : 'single') === t ? 'selected' : ''}>${TYPE_LABEL[t]}</option>`).join('')}
              </select>
            </div>
            <div class="field"><label>考点</label>
              <input type="text" id="fTag" list="tagList" value="${esc(q ? q.tag : '')}" placeholder="如：接地与接零">
              <datalist id="tagList">${tags.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
            </div>
            <div class="field"><label>难度</label>
              <select id="fDiff">${[1, 2, 3].map((d) => `<option value="${d}" ${(q ? q.diff : 2) === d ? 'selected' : ''}>${DIFF_LABEL[d]}</option>`).join('')}</select>
            </div>
          </div>
          <div class="field"><label>题干</label>
            <textarea id="fStem" style="min-height:80px">${esc(q ? q.stem : '')}</textarea>
          </div>
          <div id="optBox"></div>
          <div class="grid g2">
            <div class="field"><label>正确答案</label>
              <input type="text" id="fAnswer" value="${esc(q ? q.answer : 'A')}" placeholder="单选 A；多选 ABD；判断 T/F">
              <p class="tiny muted">判断题为 T（正确）/ F（错误）；多选题可填多个字母。</p>
            </div>
            <div class="field"><label>题库版本</label>
              <select id="fVer">
                <option value="old" ${(!q || q.ver !== 'new') ? 'selected' : ''}>旧版题库</option>
                <option value="new" ${q && q.ver === 'new' ? 'selected' : ''}>新版更新题</option>
              </select>
            </div>
          </div>
          <div class="field"><label>解析（写清记忆点，尤其数字题）</label>
            <textarea id="fAna" style="min-height:100px">${esc(q ? q.analysis : '')}</textarea>
          </div>
          <label class="row small" style="gap:10px;cursor:pointer">
            <span class="switch ${q && q.hot ? 'on' : ''}" id="fHot"></span>
            <span>标记为高频真题</span>
          </label>
        </div>`,
      footHTML: `<button class="btn" data-close>取消</button><button class="btn primary" data-save>保存</button>`,
      onMount: (box, close) => {
        const typeSel = box.querySelector('#fType');
        const optBox = box.querySelector('#optBox');
        let hot = !!(q && q.hot);

        const renderOpts = (type) => {
          if (type === 'judge') {
            optBox.innerHTML = `<p class="tiny muted">判断题固定为「正确 / 错误」两个选项，答案填 T 或 F。</p>`;
            return;
          }
          const cur = q ? q.options : ['', '', '', ''];
          const n = type === 'multi' ? Math.max(cur.length, 4) : Math.max(cur.length, 3);
          optBox.innerHTML = `<div class="field"><label>选项（至少 2 个，留空的会被忽略）</label>
            <div class="stack" style="gap:8px">
              ${Array.from({ length: Math.max(n, 4) }).map((_, i) => `
                <div class="row" style="gap:8px">
                  <span class="opt-key" style="flex:none">${LETTERS[i]}</span>
                  <input type="text" class="optInput" data-i="${i}" value="${esc(cur[i] || '')}" placeholder="选项 ${LETTERS[i]}">
                </div>`).join('')}
            </div></div>`;
          optBox.querySelectorAll('.optInput').forEach((inp) => {
            inp.style.marginBottom = '0';
          });
        };
        renderOpts(typeSel.value);
        typeSel.addEventListener('change', () => {
          renderOpts(typeSel.value);
          const ans = box.querySelector('#fAnswer');
          if (typeSel.value === 'judge') ans.value = /^[TF]$/i.test(ans.value) ? ans.value.toUpperCase() : 'T';
        });
        box.querySelector('#fHot').addEventListener('click', (e) => {
          hot = !hot; e.currentTarget.classList.toggle('on', hot);
        });

        box.querySelector('[data-save]').addEventListener('click', async () => {
          const type = typeSel.value;
          const stem = box.querySelector('#fStem').value.trim();
          if (!stem) return A.toast('题干不能为空', 'bad');
          let options;
          if (type === 'judge') options = ['正确', '错误'];
          else options = $$('.optInput', box).map((i) => i.value.trim()).filter(Boolean);
          if (type !== 'judge' && options.length < 2) return A.toast('至少填写 2 个选项', 'bad');

          let raw = box.querySelector('#fAnswer').value.trim().toUpperCase().replace(/[^A-FTF]/g, '');
          let answer;
          if (type === 'judge') {
            answer = /^(T|正确|对|TRUE)$/i.test(box.querySelector('#fAnswer').value.trim()) || raw[0] === 'T' ? 'T' : 'F';
          } else if (type === 'multi') {
            answer = Array.from(new Set(raw.split('').filter((c) => LETTERS.slice(0, options.length).includes(c)))).sort().join('');
            if (!answer) return A.toast('请填写正确选项字母', 'bad');
          } else {
            answer = raw.split('').find((c) => LETTERS.slice(0, options.length).includes(c)) || 'A';
          }
          const item = {
            id: q ? q.id : await nextId(),
            type, stem, options, answer,
            analysis: box.querySelector('#fAna').value.trim() || '（暂无解析）',
            tag: box.querySelector('#fTag').value.trim() || '未分类',
            diff: +box.querySelector('#fDiff').value || 2,
            hot, ver: box.querySelector('#fVer').value,
            src: q ? q.src : 'manual',
          };
          await A.Bank.save(item);
          close();
          A.toast(isNew ? '题目已添加' : '已保存');
          renderList(root);
        });
        box.addEventListener('keydown', (e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') box.querySelector('[data-save]').click();
        });
      },
    });
  }

  async function nextId() {
    const all = await A.DB.all('q');
    return all.reduce((m, q) => Math.max(m, q.id), 0) + 1;
  }

  /* ---------------- 导出 Excel ---------------- */
  async function exportExcel() {
    const all = await A.DB.all('q');
    all.sort((a, b) => a.id - b.id);
    const rows = all.map((q) => ({
      题型: TYPE_LABEL[q.type],
      题干: q.stem,
      A: q.options[0] || '', B: q.options[1] || '', C: q.options[2] || '', D: q.options[3] || '',
      E: q.options[4] || '', F: q.options[5] || '',
      答案: q.type === 'judge' ? (q.answer === 'T' ? '正确' : '错误') : q.answer,
      考点: q.tag,
      难度: DIFF_LABEL[q.diff] || '中',
      高频: q.hot ? '是' : '否',
      版本: q.ver === 'new' ? '新' : '旧',
      解析: q.analysis,
      ID: q.id,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 8 }, { wch: 60 }, { wch: 22 }, { wch: 22 }, { wch: 22 }, { wch: 22 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 14 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 70 }, { wch: 8 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '题库');
    XLSX.writeFile(wb, `低压电工题库-${A.fmtDay(Date.now())}.xlsx`);
    A.toast(`已导出 ${rows.length} 题`);
  }

  /* ---------------- 导入页 ---------------- */
  async function renderImport(root) {
    A.resetHandlers();
    root.innerHTML = `
      <div class="stack">
        <section class="card">
          <div class="card-h"><h3>Excel / CSV 批量导入</h3><span class="sub">支持 .xlsx .xls .csv</span></div>
          <div class="card-pad stack">
            <div id="dropZone" style="border:2px dashed var(--line-strong);border-radius:14px;padding:34px 20px;text-align:center;transition:.15s;cursor:pointer">
              ${icon('upload')}
              <p class="bold" style="margin-top:8px">点击选择文件，或把表格拖到这里</p>
              <p class="tiny muted">第一行为表头，字段见下方说明</p>
              <input type="file" id="fileInput" accept=".xlsx,.xls,.csv" hidden>
            </div>
            <div class="row wrap" style="gap:10px">
              <button class="btn" data-act="tpl">${icon('download')} 下载导入模板</button>
              <button class="btn" data-act="paste">${icon('edit')} 粘贴表格文本</button>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><h3>表头字段说明</h3></div>
          <div class="table-wrap" style="border:0;border-radius:0">
            <table class="tbl">
              <thead><tr><th>列名</th><th>是否必填</th><th>说明</th></tr></thead>
              <tbody>
                <tr><td class="bold">题型</td><td>建议</td><td>单选题 / 多选题 / 判断题，也可写 单选、判断</td></tr>
                <tr><td class="bold">题干</td><td><span class="badge bad">必填</span></td><td>题目内容，不含选项</td></tr>
                <tr><td class="bold">A / B / C / D</td><td>选择判断题外必填</td><td>选项内容，可留空；也支持到 E、F</td></tr>
                <tr><td class="bold">答案</td><td><span class="badge bad">必填</span></td><td>单选填 A；多选填 ABD；判断填 正确 / 错误（或 T / F）</td></tr>
                <tr><td class="bold">解析</td><td>建议</td><td>写清记忆点，特别是接地电阻、安全距离等数字题</td></tr>
                <tr><td class="bold">考点</td><td>建议</td><td>如：接地与接零、万用表与仪表、触电与急救</td></tr>
                <tr><td class="bold">难度</td><td>可选</td><td>易 / 中 / 难</td></tr>
                <tr><td class="bold">高频</td><td>可选</td><td>是 / 否</td></tr>
                <tr><td class="bold">版本</td><td>可选</td><td>旧 / 新（新=新版更新题）</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <div id="importPreview"></div>
      </div>`;

    const dz = root.querySelector('#dropZone');
    const fi = root.querySelector('#fileInput');
    dz.addEventListener('click', () => fi.click());
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.style.borderColor = 'var(--brand)'; dz.style.background = 'var(--brand-soft)'; });
    dz.addEventListener('dragleave', () => { dz.style.borderColor = 'var(--line-strong)'; dz.style.background = ''; });
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.style.borderColor = 'var(--line-strong)'; dz.style.background = '';
      if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]);
    });
    fi.addEventListener('change', () => { if (fi.files[0]) readFile(fi.files[0]); });

    root.querySelector('[data-act=tpl]').addEventListener('click', downloadTemplate);
    root.querySelector('[data-act=paste]').addEventListener('click', () => pasteImport(root));

    async function readFile(file) {
      const ext = file.name.split('.').pop().toLowerCase();
      try {
        let rows;
        if (ext === 'csv') {
          const txt = await file.text();
          rows = A.Import.parseTSV(txt.includes('\t') ? txt : txt.split('\n').map((l) => l.split(',')).join('\t'));
          if (!Array.isArray(rows[0])) rows = txt.split('\n').map((l) => l.split(','));
        } else {
          const buf = await file.arrayBuffer();
          const wb = XLSX.read(buf, { type: 'array' });
          const ws = wb.Sheets[wb.SheetNames[0]];
          rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });
        }
        doImport(rows, file.name);
      } catch (err) {
        console.error(err);
        A.toast('读取失败：' + err.message, 'bad');
      }
    }

    function doImport(rows, srcName) {
      const { items, errors } = A.Import.fromRows(rows);
      if (!items.length) {
        root.querySelector('#importPreview').innerHTML = `<div class="card card-pad"><p style="color:var(--bad)">没有解析到有效题目。请检查表头是否为「题型、题干、A、B、C、D、答案」。</p></div>`;
        return;
      }
      const box = root.querySelector('#importPreview');
      box.innerHTML = `
        <section class="card">
          <div class="card-h"><h3>预览：共 ${items.length} 题</h3><span class="sub">${esc(srcName || '')}</span></div>
          <div class="card-pad stack">
            ${errors.length ? `<div class="badge bad">${errors.length} 行有问题已跳过</div>` : ''}
            <div class="table-wrap">
              <table class="tbl">
                <thead><tr><th>#</th><th>题型</th><th>题干</th><th>答案</th><th>考点</th></tr></thead>
                <tbody>${items.slice(0, 12).map((q, i) => `<tr>
                  <td class="num">${i + 1}</td>
                  <td><span class="badge ${TYPE_CLASS[q.type]}">${TYPE_LABEL[q.type].slice(0, 2)}</span></td>
                  <td class="small">${esc(q.stem.slice(0, 60))}${q.stem.length > 60 ? '…' : ''}</td>
                  <td class="mono">${esc(q.type === 'judge' ? (q.answer === 'T' ? '正确' : '错误') : q.answer)}</td>
                  <td class="tiny">${esc(q.tag)}</td>
                </tr>`).join('')}</tbody>
              </table>
            </div>
            ${items.length > 12 ? `<p class="tiny muted">… 还有 ${items.length - 12} 题</p>` : ''}
            <div class="grid g2">
              <div class="field"><label>导入到</label>
                <select id="impVer">
                  <option value="old">旧版题库</option>
                  <option value="new" selected>新版更新题（追加）</option>
                </select>
              </div>
              <div class="field"><label>重复题处理</label>
                <select id="impDup">
                  <option value="skip">跳过（题干完全相同）</option>
                  <option value="add">全部追加</option>
                </select>
              </div>
            </div>
            <div class="row">
              <button class="btn primary" data-act="confirmImport">确认导入 ${items.length} 题</button>
              <button class="btn ghost" data-act="cancelImport">取消</button>
            </div>
          </div>
        </section>`;

      box.querySelector('[data-act=cancelImport]').addEventListener('click', () => { box.innerHTML = ''; });
      box.querySelector('[data-act=confirmImport]').addEventListener('click', async (e) => {
        const ver = box.querySelector('#impVer').value;
        const dup = box.querySelector('#impDup').value;
        const exist = await A.DB.all('q');
        const stems = new Set(exist.map((q) => q.stem.replace(/\s/g, '')));
        let maxId = exist.reduce((m, q) => Math.max(m, q.id), 9000);
        const toAdd = [];
        items.forEach((q) => {
          const key = q.stem.replace(/\s/g, '');
          if (dup === 'skip' && stems.has(key)) return;
          stems.add(key);
          toAdd.push({ ...q, id: ++maxId, ver });
        });
        if (!toAdd.length) return A.toast('没有需要导入的新题', 'bad');
        await A.DB.bulk('q', toAdd);
        await A.Bank.stats();
        A.toast(`成功导入 ${toAdd.length} 题`);
        box.innerHTML = `<div class="card card-pad"><p class="bold" style="color:var(--ok)">已导入 ${toAdd.length} 题${items.length - toAdd.length ? `，跳过重复 ${items.length - toAdd.length} 题` : ''}。</p>
          <button class="btn primary" data-act="goBank" style="margin-top:12px">返回题库列表</button></div>`;
        box.querySelector('[data-act=goBank]').addEventListener('click', () => A.go('bank'));
        A.refreshBadges();
      });
    }

    async function pasteImport(root) {
      A.modal({
        title: '粘贴表格文本',
        wide: true,
        bodyHTML: `<p class="tiny muted" style="margin-bottom:10px">直接从 Excel 里复制区域粘贴（制表符分隔），第一行为表头。也支持「[单选题] / 1.题干 / A.xx / 答案：A / 解析：…」这种题库文本。</p>
          <textarea id="pasteArea" style="min-height:220px;font-family:ui-monospace,Consolas,monospace;font-size:12.5px" placeholder="题型&#9;题干&#9;A&#9;B&#9;C&#9;答案&#9;解析&#9;考点&#10;单选题&#9;示例题干&#9;选项1&#9;选项2&#9;选项3&#9;A&#9;解析文本&#9;接地与接零"></textarea>`,
        footHTML: `<button class="btn" data-close>取消</button><button class="btn primary" data-ok>解析</button>`,
        onMount: (box, close) => {
          box.querySelector('[data-ok]').addEventListener('click', () => {
            const txt = box.querySelector('#pasteArea').value;
            close();
            if (txt.includes('\t')) {
              doImport(A.Import.parseTSV(txt), '粘贴内容');
            } else {
              const parsed = A.Import.parsePlain(txt);
              if (!parsed.length) return A.toast('没有解析到题目', 'bad');
              const rows = [['题型', '题干', 'A', 'B', 'C', 'D', '答案', '解析', '考点']];
              parsed.forEach((p) => {
                rows.push([p.type, p.stem, p.options[0] || '', p.options[1] || '', p.options[2] || '', p.options[3] || '', p.answer, p.analysis, '']);
              });
              doImport(rows, '粘贴文本');
            }
          });
        },
      });
    }

    function downloadTemplate() {
      const rows = [
        ['题型', '题干', 'A', 'B', 'C', 'D', '答案', '解析', '考点', '难度', '高频', '版本'],
        ['单选题', '特别潮湿的场所应采用（　）V 的安全特低电压。', '42', '24', '12', '', 'C', '特别潮湿场所（金属容器、隧道、水池）因人体电阻显著降低，需采用 12V。干燥 42V、一般潮湿 24V。', '安全用具与防护', '中', '是', '旧'],
        ['判断题', '保护接零适用于中性点直接接地的配电系统。', '', '', '', '', '正确', 'TN 系统把设备外壳接保护零线，靠短路电流使保护装置动作切断电源。', '接地与接零', '中', '是', '旧'],
        ['多选题', '关于接地电阻的数值，下列说法正确的有（　）。', '共用接地装置一般不大于1Ω', '低压电气设备保护接地一般不大于4Ω', '重复接地一般不大于10Ω', '防静电接地一般不大于100Ω', 'ABCD', '口诀：共用1欧、低压电气4欧、重复防雷10欧、防静电100欧。', '接地与接零', '难', '是', '新'],
      ];
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!cols'] = [{ wch: 8 }, { wch: 50 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 8 }, { wch: 60 }, { wch: 16 }, { wch: 6 }, { wch: 6 }, { wch: 6 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, '导入模板');
      XLSX.writeFile(wb, '低压电工题库导入模板.xlsx');
    }
  }
})();
