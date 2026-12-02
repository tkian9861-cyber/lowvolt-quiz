/* ============================================================
   低压电工刷题 · 核心层
   存储：IndexedDB（题库 + 答题记录 + 模考记录 + 设置）
   ============================================================ */
(function () {
  'use strict';

  /* ---------------- 小工具 ---------------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const pad2 = (n) => String(n).padStart(2, '0');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function shuffle(a) {
    const r = a.slice();
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [r[i], r[j]] = [r[j], r[i]];
    }
    return r;
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
  }
  function fmtDate(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function fmtDay(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  const dayKey = (ts) => fmtDay(ts);
  function ago(ts) {
    const d = (Date.now() - ts) / 1000;
    if (d < 60) return '刚刚';
    if (d < 3600) return Math.floor(d / 60) + ' 分钟前';
    if (d < 86400) return Math.floor(d / 3600) + ' 小时前';
    if (d < 86400 * 30) return Math.floor(d / 86400) + ' 天前';
    return fmtDay(ts);
  }

  const TYPE_LABEL = { single: '单选题', multi: '多选题', judge: '判断题' };
  const TYPE_CLASS = { single: 'type-single', multi: 'type-multi', judge: 'type-judge' };
  const DIFF_LABEL = { 1: '易', 2: '中', 3: '难' };
  const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

  /* ---------------- 默认设置 ---------------- */
  const DEFAULT_SETTINGS = {
    theme: 'auto',            // auto | light | dark
    fontScale: 100,           // 90 ~ 140
    autoNext: true,           // 答对自动下一题
    autoNextDelay: 550,
    sound: false,
    hideMastered: 0,          // 0 关闭；N 表示答对 N 次以上过滤
    examCount: 100,
    examMinutes: 120,
    passScore: 80,
    examNoCopy: true,
    practiceInstant: true,    // 练习即时判题
    order: 'seq',
    lastTag: '',
    streakGoal: 20,
  };

  /* ============================================================
     存储层
     优先 IndexedDB；在 file:// 这类不支持 IndexedDB 的环境里自动降级：
       · 题目：内置题库常驻内存 + localStorage 只存「改动增量」，体积小、够快
       · 记录/模考/设置：localStorage 存 JSON
     ============================================================ */
  const DB_NAME = 'lowvolt-quiz';
  const DB_VER = 1;
  let _db = null;
  let _adapter = null;
  let _usingFallback = false;

  const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

  function openDB() {
    if (_db) return Promise.resolve(_db);
    return new Promise((res, rej) => {
      let req;
      try { req = indexedDB.open(DB_NAME, DB_VER); } catch (e) { return rej(e); }
      if (!req) return rej(new Error('indexedDB unavailable'));
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('q')) {
          const s = db.createObjectStore('q', { keyPath: 'id' });
          s.createIndex('type', 'type');
          s.createIndex('tag', 'tag');
          s.createIndex('ver', 'ver');
        }
        if (!db.objectStoreNames.contains('rec')) db.createObjectStore('rec', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('exam')) db.createObjectStore('exam', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'k' });
      };
      req.onsuccess = () => { _db = req.result; res(_db); };
      req.onerror = () => rej(req.error || new Error('open failed'));
      req.onblocked = () => rej(new Error('blocked'));
      setTimeout(() => { if (!_db) rej(new Error('timeout')); }, 5000);
    });
  }

  /* ---------- IndexedDB 适配器 ---------- */
  const IDB = {
    name: 'IndexedDB',
    tx(store, mode) {
      return openDB().then((db) => db.transaction(store, mode || 'readonly').objectStore(store));
    },
    async get(store, key) { return reqP((await IDB.tx(store)).get(key)); },
    async put(store, val) { return reqP((await IDB.tx(store, 'readwrite')).put(val)); },
    async del(store, key) { return reqP((await IDB.tx(store, 'readwrite')).delete(key)); },
    async all(store) { return reqP((await IDB.tx(store)).getAll()); },
    async count(store) { return reqP((await IDB.tx(store)).count()); },
    async clear(store) { return reqP((await IDB.tx(store, 'readwrite')).clear()); },
    async bulk(store, list) {
      const db = await openDB();
      return new Promise((res, rej) => {
        const t = db.transaction(store, 'readwrite');
        const s = t.objectStore(store);
        list.forEach((v) => s.put(v));
        t.oncomplete = () => res(list.length);
        t.onerror = () => rej(t.error);
      });
    },
    async page(store, indexName, key, offset, limit) {
      const s = await IDB.tx(store);
      const idx = indexName ? s.index(indexName) : s;
      const range = key == null ? null : IDBKeyRange.only(key);
      return new Promise((res, rej) => {
        const out = [];
        let skipped = 0;
        const r = idx.openCursor(range);
        r.onsuccess = () => {
          const c = r.result;
          if (!c) return res(out);
          if (skipped < offset) { skipped++; c.continue(); return; }
          out.push(c.value);
          if (out.length >= limit) return res(out);
          c.continue();
        };
        r.onerror = () => rej(r.error || new Error('cursor failed'));
      });
    },
    async countIndex(store, indexName, key) {
      const s = await IDB.tx(store);
      return reqP(s.index(indexName).count(IDBKeyRange.only(key)));
    },
  };

  /* ---------- localStorage 适配器 ---------- */
  const LSK = (n) => 'lowvolt.v1.' + n;
  function lsRead(n) {
    try { return JSON.parse(localStorage.getItem(LSK(n)) || '{}') || {}; } catch (e) { return {}; }
  }
  function lsWrite(n, obj) {
    try { localStorage.setItem(LSK(n), JSON.stringify(obj)); }
    catch (e) {
      throw new Error('浏览器本地存储已满。请到「设置与备份」导出备份后清理，或改用本地服务器方式打开（支持 IndexedDB）。');
    }
  }

  /** 题目：内置题库在内存 + 改动走 localStorage 增量 */
  const QStore = {
    name: 'localStorage(题目内存+增量)',
    _base: null,
    base() {
      if (!this._base) {
        this._base = new Map();
        const src = (window.BANK_PACK && window.BANK_PACK.questions) || [];
        src.forEach((q) => this._base.set(q.id, q));
      }
      return this._base;
    },
    ov() { return lsRead('qov'); },
    saveOv(o) { lsWrite('qov', o); },
    async get(store, id) {
      const o = this.ov();
      if (o.d && o.d[id]) return undefined;
      if (o.p && o.p[id]) return o.p[id];
      return this.base().get(+id);
    },
    async put(store, q) {
      const o = this.ov();
      o.p = o.p || {}; o.d = o.d || {};
      delete o.d[q.id];
      o.p[q.id] = q;
      this.saveOv(o);
      return q;
    },
    async del(store, id) {
      const o = this.ov();
      o.p = o.p || {}; o.d = o.d || {};
      delete o.p[id];
      o.d[id] = 1;
      this.saveOv(o);
    },
    async all(store) {
      const o = this.ov();
      const out = [];
      this.base().forEach((q, id) => {
        if (o.d && o.d[id]) return;
        out.push((o.p && o.p[id]) || q);
      });
      if (o.p) {
        Object.keys(o.p).forEach((k) => {
          if (o.d && o.d[k]) return;
          if (!this.base().has(+k)) out.push(o.p[k]);
        });
      }
      return out;
    },
    async count(store) { return (await this.all()).length; },
    async clear(store) {
      const o = { p: {}, d: {} };
      this.base().forEach((q, id) => { o.d[id] = 1; });
      const old = this.ov();
      if (old.p) Object.keys(old.p).forEach((k) => { o.d[k] = 1; });
      this.saveOv(o);
    },
    async bulk(store, list) {
      const o = this.ov();
      o.p = o.p || {}; o.d = o.d || {};
      list.forEach((q) => { delete o.d[q.id]; o.p[q.id] = q; });
      this.saveOv(o);
      return list.length;
    },
    async page(store, indexName, key, offset, limit) {
      let list = await this.all();
      if (indexName && key != null) list = list.filter((v) => v[indexName] === key);
      return list.slice(offset, offset + limit);
    },
    async countIndex(store, indexName, key) {
      return (await this.all()).filter((v) => v[indexName] === key).length;
    },
  };

  /** 非题目类：直接 localStorage */
  const LS = {
    name: 'localStorage',
    keyOf(store, val) { return store === 'kv' ? val.k : val.id; },
    async get(store, key) { const m = lsRead(store); return m[String(key)]; },
    async put(store, val) { const m = lsRead(store); m[String(LS.keyOf(store, val))] = val; lsWrite(store, m); return val; },
    async del(store, key) { const m = lsRead(store); delete m[String(key)]; lsWrite(store, m); },
    async all(store) { const m = lsRead(store); return Object.keys(m).map((k) => m[k]).filter(Boolean); },
    async count(store) { return Object.keys(lsRead(store)).length; },
    async clear(store) { lsWrite(store, {}); },
    async bulk(store, list) { const m = lsRead(store); list.forEach((v) => { m[String(LS.keyOf(store, v))] = v; }); lsWrite(store, m); return list.length; },
    async page(store, indexName, key, offset, limit) {
      let list = await LS.all(store);
      if (indexName && key != null) list = list.filter((v) => v[indexName] === key);
      return list.slice(offset, offset + limit);
    },
    async countIndex(store, indexName, key) { return (await LS.all(store)).filter((v) => v[indexName] === key).length; },
  };

  const DB = {
    get usingFallback() { return _usingFallback; },
    get mode() { return _usingFallback ? 'localStorage' : 'IndexedDB'; },
    reset() { _db = null; _adapter = null; _usingFallback = false; },
    async init() {
      if (_adapter) return _adapter;
      // file:// 打开时 IndexedDB 行为不可靠（部分浏览器直接不可用/写入不落盘），直接用降级方案
      if (location.protocol === 'file:') {
        _adapter = true;
        _usingFallback = true;
        return _adapter;
      }
      try {
        await openDB();
        const t = _db.transaction('q', 'readonly');
        await reqP(t.objectStore('q').count());
        _adapter = IDB;
        _usingFallback = false;
      } catch (e) {
        console.warn('[storage] IndexedDB 不可用，已降级到 localStorage：', e && e.message);
        _adapter = true;
        _usingFallback = true;
      }
      return _adapter;
    },
    pick(store) {
      if (!_usingFallback) return IDB;
      return store === 'q' ? QStore : LS;
    },
    async get(store, key) { await DB.init(); return DB.pick(store).get(store, key); },
    async put(store, val) { await DB.init(); return DB.pick(store).put(store, val); },
    async del(store, key) { await DB.init(); return DB.pick(store).del(store, key); },
    async all(store) { await DB.init(); return DB.pick(store).all(store); },
    async count(store) { await DB.init(); return DB.pick(store).count(store); },
    async clear(store) { await DB.init(); return DB.pick(store).clear(store); },
    async bulk(store, list) { await DB.init(); return DB.pick(store).bulk(store, list); },
    async page(store, a, b, c, d) { await DB.init(); return DB.pick(store).page(store, a, b, c, d); },
    async countIndex(store, a, b) { await DB.init(); return DB.pick(store).countIndex(store, a, b); },
  };

  /* ============================================================
     状态层：内存索引 + 记录缓存
     ============================================================ */
  const State = {
    settings: { ...DEFAULT_SETTINGS },
    recs: new Map(),       // id -> record
    exams: [],             // 模考历史（不含大题详情时也保留，量小）
    bankMeta: null,
    tags: new Map(),       // tag -> count
    typeCount: { single: 0, multi: 0, judge: 0 },
    total: 0,
    ready: false,
  };

  function newRec(qid) {
    return {
      id: qid, seen: 0, right: 0, wrong: 0, streak: 0, bestStreak: 0,
      lastAns: '', lastAt: 0, lastRight: null, lastMs: 0,
      fav: false, flag: false, note: '', hard: 0,
    };
  }
  function getRec(qid) {
    let r = State.recs.get(qid);
    if (!r) { r = newRec(qid); State.recs.set(qid, r); }
    return r;
  }
  function recOf(qid) { return State.recs.get(qid) || null; }

  let recTimer = null;
  const dirtyRecs = new Set();
  function saveRec(qid) {
    dirtyRecs.add(qid);
    if (recTimer) return;
    recTimer = setTimeout(flushRecs, 400);
  }
  async function flushRecs() {
    recTimer = null;
    const ids = Array.from(dirtyRecs);
    dirtyRecs.clear();
    if (!ids.length) return;
    await DB.bulk('rec', ids.map((id) => State.recs.get(id)).filter(Boolean));
  }
  window.addEventListener('beforeunload', () => {
    if (dirtyRecs.size) { try { flushRecs(); } catch (e) { } }
  });

  /* ---------------- 判分（核心规则） ---------------- */
  /**
   * 单选题：所选 === 答案
   * 判断题：所选 === 答案（T/F）
   * 多选题：所选集合必须与答案集合完全一致；少选/多选均 0 分
   */
  function judge(q, ans) {
    if (!q) return false;
    if (q.type === 'multi') {
      const a = String(q.answer || '').split('').sort().join('');
      const b = String(ans || '').split('').sort().join('');
      return !!b && a === b;
    }
    return String(ans || '') === String(q.answer || '');
  }
  /** 多选部分对：用于提示“少选/多选” */
  function multiHint(q, ans) {
    const std = String(q.answer || '').split('').sort();
    const mine = String(ans || '').split('').sort();
    const missing = std.filter((x) => !mine.includes(x));
    const extra = mine.filter((x) => !std.includes(x));
    if (!mine.length) return '';
    if (extra.length) return '多选了 ' + extra.join('、');
    if (missing.length) return '漏选了 ' + missing.join('、');
    return '';
  }

  /** 记录一次作答 */
  function recordAnswer(q, ans, ok, opts) {
    const r = getRec(q.id);
    r.seen += 1;
    r.lastAns = ans;
    r.lastAt = Date.now();
    r.lastRight = ok;
    if (opts && opts.ms > 0) {
      r.lastMs = Math.round(opts.ms);
      r.totalMs = (r.totalMs || 0) + Math.round(opts.ms);
    }
    if (ok) {
      r.right += 1; r.streak += 1;
      if (r.streak > r.bestStreak) r.bestStreak = r.streak;
    } else {
      r.wrong += 1; r.streak = 0;
      if (r.wrong >= 3) r.hard = 1;
    }
    if (opts && opts.silent !== true) saveRec(q.id);
    return r;
  }

  /** 是否“已掌握”（用于过滤） */
  function mastered(qid, need) {
    const r = State.recs.get(qid);
    return !!(r && need > 0 && r.streak >= need);
  }

  /* ---------------- 题库读取 ---------------- */
  const Bank = {
    async q(id) { return DB.get('q', id); },
    async list(opt) {
      opt = opt || {};
      const all = await DB.all('q');
      return Bank.filter(all, opt);
    },
    filter(all, opt) {
      opt = opt || {};
      let out = all;
      if (opt.type) out = out.filter((q) => q.type === opt.type);
      if (opt.tag) out = out.filter((q) => q.tag === opt.tag);
      if (opt.ver) out = out.filter((q) => q.ver === opt.ver);
      if (opt.hot) out = out.filter((q) => q.hot);
      if (opt.diff) out = out.filter((q) => q.diff === opt.diff);
      return out;
    },
    /** 按模式取题（返回题目数组） */
    async pick(mode, opt) {
      opt = opt || {};
      const all = await DB.all('q');
      const recs = State.recs;
      const rec = (q) => recs.get(q.id);
      const need = State.settings.hideMastered;
      const notMastered = (q) => !need || !mastered(q.id, need);
      let out = [];
      switch (mode) {
        case 'seq':
        case 'random':
        case 'tag':
        case 'type':
        case 'hot':
        case 'new':
          out = Bank.filter(all, opt);
          break;
        case 'wrong':
          out = all.filter((q) => rec(q) && rec(q).wrong > 0);
          break;
        case 'hard':
          out = all.filter((q) => rec(q) && rec(q).wrong >= 2);
          break;
        case 'fav':
          out = all.filter((q) => rec(q) && rec(q).fav);
          break;
        case 'flag':
          out = all.filter((q) => rec(q) && rec(q).flag);
          break;
        case 'unseen':
          out = all.filter((q) => !rec(q) || !rec(q).seen);
          break;
        default:
          out = all;
      }
      out = Bank.filter(out, opt);
      if (mode !== 'wrong' && mode !== 'hard' && mode !== 'fav' && mode !== 'flag' && opt.includeMastered !== true) {
        // 顺序/随机/考点等模式支持“过滤已掌握”
        if (need > 0) out = out.filter(notMastered);
      }
      if (mode === 'random' || opt.shuffle) out = shuffle(out);
      else out.sort((a, b) => a.id - b.id);
      // 权重：错题多的优先（随机模式 + opt.smart）
      if (opt.smart) {
        out.sort((a, b) => ((rec(b) ? rec(b).wrong : 0) - (rec(a) ? rec(a).wrong : 0)) || 0);
      }
      if (opt.limit) out = out.slice(0, opt.limit);
      return out;
    },
    async stats() {
      const all = await DB.all('q');
      const tags = new Map(), typeCount = { single: 0, multi: 0, judge: 0 };
      let verOld = 0, verNew = 0, hot = 0;
      all.forEach((q) => {
        tags.set(q.tag, (tags.get(q.tag) || 0) + 1);
        typeCount[q.type] = (typeCount[q.type] || 0) + 1;
        if (q.ver === 'new') verNew++; else verOld++;
        if (q.hot) hot++;
      });
      State.tags = tags;
      State.typeCount = typeCount;
      State.total = all.length;
      State.verNew = verNew; State.verOld = verOld; State.hot = hot;
      return { tags, typeCount, total: all.length, verOld, verNew, hot };
    },
    async save(q) { await DB.put('q', q); await Bank.stats(); },
    async remove(id) { await DB.del('q', id); await DB.del('rec', id); State.recs.delete(id); await Bank.stats(); },
  };

  /* ---------------- 统计 ---------------- */
  const Stats = {
    overview() {
      let seen = 0, right = 0, wrong = 0, fav = 0, flag = 0, wrongQ = 0, hardQ = 0, notes = 0;
      State.recs.forEach((r) => {
        if (r.seen) seen++;
        right += r.right; wrong += r.wrong;
        if (r.fav) fav++;
        if (r.flag) flag++;
        if (r.wrong > 0) wrongQ++;
        if (r.wrong >= 2) hardQ++;
        if (r.note) notes++;
      });
      const total = right + wrong;
      return {
        seen, right, wrong, total, fav, flag, wrongQ, hardQ, notes,
        accuracy: total ? Math.round((right / total) * 1000) / 10 : 0,
        coverage: State.total ? Math.round((seen / State.total) * 1000) / 10 : 0,
      };
    },
    byTag(qMap) {
      const m = new Map();
      State.recs.forEach((r) => {
        const q = qMap.get(r.id);
        if (!q) return;
        const t = m.get(q.tag) || { tag: q.tag, seen: 0, right: 0, wrong: 0, total: 0 };
        if (r.seen) t.seen++;
        t.total++;
        t.right += r.right; t.wrong += r.wrong;
        m.set(q.tag, t);
      });
      return Array.from(m.values())
        .map((t) => ({ ...t, acc: t.right + t.wrong ? Math.round((t.right / (t.right + t.wrong)) * 1000) / 10 : null }))
        .sort((a, b) => b.wrong - a.wrong || (a.acc ?? 101) - (b.acc ?? 101));
    },
    examTrend(limit) {
      return State.exams.slice(0, limit || 10).slice().reverse();
    },
  };

  /* ---------------- 导入 / 导出 ---------------- */
  const Import = {
    /** 表头别名 → 字段 */
    COLS: {
      type: ['题型', '类型', 'type'],
      stem: ['题干', '题目', '试题', '题目内容', 'stem', 'question'],
      A: ['A', '选项A', 'a', 'optA'], B: ['B', '选项B', 'b', 'optB'],
      C: ['C', '选项C', 'c', 'optC'], D: ['D', '选项D', 'd', 'optD'],
      E: ['E', '选项E', 'e'], F: ['F', '选项F', 'f'],
      answer: ['答案', '正确答案', 'answer', 'key'],
      analysis: ['解析', '答案解析', 'analysis', 'explain'],
      tag: ['考点', '标签', '考点标签', 'tag', '分类'],
      diff: ['难度', 'diff', 'difficulty'],
      hot: ['高频', '是否高频', '真题', 'hot'],
      ver: ['版本', '题库版本', 'ver'],
    },
    normType(v) {
      const s = String(v || '').trim();
      if (/多选|多选|multiple|multi/i.test(s)) return 'multi';
      if (/判断|judge|tf|对错/i.test(s)) return 'judge';
      if (/单选|single|choice/i.test(s)) return 'single';
      if (/^[TtFf对错]/.test(s)) return 'judge';
      return 'single';
    },
    normAnswer(type, v, opts) {
      if (type === 'judge') {
        const s = String(v == null ? '' : v).trim().toUpperCase();
        if (/^(T|TRUE|正确|对|✓|√|是|1)$/.test(s)) return 'T';
        if (/^(F|FALSE|错误|错|✗|×|否|0)$/.test(s)) return 'F';
        return 'T';
      }
      const raw = String(v == null ? '' : v).toUpperCase().replace(/[^A-F]/g, '');
      if (!raw) return 'A';
      if (type === 'multi') return Array.from(new Set(raw.split(''))).sort().join('');
      return raw[0];
    },
    normDiff(v) {
      const s = String(v == null ? '' : v).trim();
      if (/^(1|易|简单|容易)$/.test(s)) return 1;
      if (/^(3|难|困难)$/.test(s)) return 3;
      return 2;
    },
    normHot(v) {
      const s = String(v == null ? '' : v).trim().toLowerCase();
      return /^(1|y|yes|是|true|高频|√|对)$/.test(s);
    },
    normVer(v) {
      const s = String(v == null ? '' : v).trim();
      return /新|new|2026|更新/i.test(s) ? 'new' : 'old';
    },
    /** 从二维数组导入 */
    fromRows(rows, defaults) {
      defaults = defaults || {};
      if (!rows || !rows.length) return { items: [], errors: ['表格为空'] };
      const header = rows[0].map((h) => String(h == null ? '' : h).trim());
      const idx = {};
      Object.keys(Import.COLS).forEach((k) => {
        const aliases = Import.COLS[k];
        idx[k] = header.findIndex((h) => aliases.some((a) => h.toLowerCase() === a.toLowerCase()));
      });
      // 找不到表头则认为无表头，按固定顺序
      const noHeader = idx.stem < 0;
      const body = noHeader ? rows : rows.slice(1);
      const pos = noHeader
        ? { type: 0, stem: 1, A: 2, B: 3, C: 4, D: 5, E: 6, F: 7, answer: 8, analysis: 9, tag: 10, diff: 11, hot: 12, ver: 13 }
        : idx;
      const items = [], errors = [];
      let seq = 0;
      body.forEach((r, i) => {
        const cell = (k) => (pos[k] >= 0 ? r[pos[k]] : '');
        const stem = String(cell('stem') == null ? '' : cell('stem')).trim();
        if (!stem) return;
        const type = Import.normType(cell('type'));
        let options = [];
        if (type === 'judge') {
          options = ['正确', '错误'];
        } else {
          options = ['A', 'B', 'C', 'D', 'E', 'F'].map((k) => String(cell(k) == null ? '' : cell(k)).trim()).filter(Boolean);
          if (options.length < 2) { errors.push(`第 ${i + 1 + (noHeader ? 1 : 1)} 行：选项不足，已跳过`); return; }
        }
        const answer = Import.normAnswer(type, cell('answer'), options);
        if (type !== 'judge' && answer.length > 1 && type === 'single') { /* 单选只取首个 */ }
        seq++;
        items.push({
          id: defaults.idBase ? defaults.idBase + seq : 100000 + Date.now() % 100000 + seq,
          type, stem, options, answer,
          analysis: String(cell('analysis') == null ? '' : cell('analysis')).trim(),
          tag: String(cell('tag') == null ? '' : cell('tag')).trim() || defaults.tag || '未分类',
          diff: Import.normDiff(cell('diff')),
          hot: Import.normHot(cell('hot')),
          ver: Import.normVer(cell('ver') || defaults.ver),
          src: defaults.src || 'import',
        });
      });
      // id 去重
      const used = new Set();
      items.forEach((q) => { while (used.has(q.id)) q.id++; used.add(q.id); });
      return { items, errors };
    },
    /** xlsx 粘贴文本 → 行 */
    parseTSV(text) {
      return String(text || '').replace(/\r/g, '').split('\n').filter((l) => l.trim()).map((l) => l.split('\t'));
    },
    /** 从 docx 风格文本（用户粘贴）解析 */
    parsePlain(text) {
      const lines = String(text || '').replace(/\r/g, '').split('\n').map((s) => s.trim()).filter(Boolean);
      const out = [];
      let cur = null, curType = '单选题';
      for (const l of lines) {
        const mSec = l.match(/^\[?(单选题|多选题|判断题)\]?$/);
        if (mSec) { if (cur) out.push(cur); cur = null; curType = mSec[1]; continue; }
        const mQ = l.match(/^(\d+)[.、．]\s*(.+)$/);
        if (mQ) { if (cur) out.push(cur); cur = { no: mQ[1], stem: mQ[2], options: [], answer: '', analysis: '', type: curType }; continue; }
        if (!cur) continue;
        const mO = l.match(/^([A-F])[.、．]\s*(.+)$/);
        if (mO && !cur.answer) { cur.options.push(mO[2]); continue; }
        const mA = l.match(/^答案[：:]\s*(.+)$/);
        if (mA && !cur.answer) { cur.answer = mA[1]; continue; }
        const mE = l.match(/^解析[：:]\s*(.*)$/);
        if (mE) { cur.analysis = mE[1]; continue; }
      }
      if (cur) out.push(cur);
      return out;
    },
  };

  /* ---------------- 备份 ---------------- */
  async function exportAll() {
    const [questions, recs, exams] = await Promise.all([DB.all('q'), DB.all('rec'), DB.all('exam')]);
    return {
      app: 'lowvolt-quiz', version: 1, exportedAt: Date.now(),
      settings: State.settings, questions, recs, exams,
    };
  }
  async function importAll(pack, mode) {
    if (!pack || !Array.isArray(pack.questions)) throw new Error('备份文件格式不正确');
    if (mode === 'replace') {
      await DB.clear('q'); await DB.clear('rec');
      if (pack.exams) await DB.clear('exam');
    }
    await DB.bulk('q', pack.questions);
    if (pack.recs && pack.recs.length) {
      const exist = new Map((await DB.all('rec')).map((r) => [r.id, r]));
      const merged = pack.recs.map((r) => {
        const o = exist.get(r.id);
        return o ? { ...o, ...r, right: Math.max(o.right, r.right), wrong: Math.max(o.wrong, r.wrong) } : r;
      });
      await DB.bulk('rec', merged);
    }
    if (pack.exams && pack.exams.length) {
      const ids = new Set((await DB.all('exam')).map((e) => e.id));
      await DB.bulk('exam', pack.exams.filter((e) => !ids.has(e.id)));
    }
    await boot(true);
  }

  /* ---------------- 设置 ---------------- */
  const Settings = {
    async load() {
      const row = await DB.get('kv', 'settings');
      State.settings = { ...DEFAULT_SETTINGS, ...(row && row.v ? row.v : {}) };
      applyTheme();
      applyFont();
      return State.settings;
    },
    async set(patch) {
      Object.assign(State.settings, patch);
      await DB.put('kv', { k: 'settings', v: State.settings });
      applyTheme(); applyFont();
      return State.settings;
    },
  };

  function applyTheme() {
    const s = State.settings;
    let t = s.theme;
    if (t === 'auto') t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#10151a' : '#0f766e');
  }
  function applyFont() {
    document.documentElement.style.setProperty('--fs', (State.settings.fontScale / 100 * 16).toFixed(1) + 'px');
  }
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (State.settings.theme === 'auto') applyTheme();
  });

  /* ---------------- 音效 ---------------- */
  let actx = null;
  function beep(kind) {
    if (!State.settings.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.connect(g); g.connect(actx.destination);
      const now = actx.currentTime;
      if (kind === 'ok') { o.frequency.setValueAtTime(880, now); o.frequency.setValueAtTime(1180, now + .07); }
      else if (kind === 'bad') { o.frequency.setValueAtTime(300, now); o.frequency.setValueAtTime(200, now + .09); }
      else { o.frequency.setValueAtTime(660, now); }
      o.type = 'sine';
      g.gain.setValueAtTime(.0001, now);
      g.gain.exponentialRampToValueAtTime(.12, now + .01);
      g.gain.exponentialRampToValueAtTime(.0001, now + .16);
      o.start(now); o.stop(now + .18);
    } catch (e) { }
  }

  /* ---------------- 启动 ---------------- */
  async function boot(skipSeed) {
    await DB.init();
    const n = await DB.count('q');
    if (!n && !skipSeed && window.BANK_PACK) {
      const list = window.BANK_PACK.questions.map((q) => ({ ...q }));
      await DB.bulk('q', list);
    }
    // 速记口诀只需存一次
    const mn = await DB.get('kv', 'mnemonics');
    if (!mn && window.BANK_PACK) {
      await DB.put('kv', { k: 'mnemonics', v: window.BANK_PACK.mnemonics || [] });
      await DB.put('kv', { k: 'builtAt', v: window.BANK_PACK.meta || {} });
      State.meta = window.BANK_PACK.meta || {};
    } else if (mn) {
      State.meta = (await DB.get('kv', 'builtAt') || {}).v || {};
    }
    await Settings.load();
    const recs = await DB.all('rec');
    State.recs = new Map(recs.map((r) => [r.id, r]));
    const exams = await DB.all('exam');
    exams.sort((a, b) => b.at - a.at);
    State.exams = exams;
    await Bank.stats();
    State.ready = true;
    return State;
  }

  const I = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/>',
    practice: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z"/><path d="M13 4h5.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H13z"/>',
    exam: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    bank: '<path d="M4 6c0-1.1 3.6-2 8-2s8 .9 8 2-3.6 2-8 2-8-.9-8-2Z"/><path d="M4 6v6c0 1.1 3.6 2 8 2s8-.9 8-2V6"/><path d="M4 12v6c0 1.1 3.6 2 8 2s8-.9 8-2v-6"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
    more: '<circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    star: '<path d="m12 3.5 2.6 5.6 6.1.8-4.5 4.2 1.2 6.1L12 17.3l-5.4 2.9 1.2-6.1L3.3 9.9l6.1-.8z"/>',
    flag: '<path d="M5 21V4h9l-1.4 3.5L14 11H5"/>',
    check: '<path d="m4.5 12.5 5 5L20 7"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    arrowL: '<path d="m14 6-6 6 6 6"/>',
    arrowR: '<path d="m10 6 6 6-6 6"/>',
    fire: '<path d="M12 3c1 3-1 4-1 6a3 3 0 0 0 6 0c0 0 2 2 2 5a7 7 0 1 1-14 0c0-2 1-3 2-5 1-1.6 2-2.6 2-4 0 0 1 1 1.6 2"/><path d="M12 20a3 3 0 0 1-3-3c0-1.5 1-2.2 3-4 2 1.8 3 2.5 3 4a3 3 0 0 1-3 3Z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M6 7l1 13h10l1-13"/>',
    upload: '<path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5"/><path d="M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16"/>',
    download: '<path d="M12 4v12m0 0 4.5-4.5M12 16l-4.5-4.5"/><path d="M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="m14.5 5.5 3 3"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4"/>',
    print: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="1.5"/><path d="M7 14h10v6H7z"/>',
    refresh: '<path d="M20 11A8 8 0 0 0 6.3 6.3L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M4 13a8 8 0 0 0 13.7 4.7L20 15.5"/><path d="M20 20v-4.5h-4.5"/>',
    note: '<path d="M5 4h9l5 5v11H5z"/><path d="M14 4v5h5"/><path d="M8.5 13h7M8.5 16.5h5"/>',
    chart: '<path d="M4 17l5-5 4 3 7-8"/><path d="M4 21h16"/>',
    eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  };
  function icon(name, cls) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="${cls || ''}">${I[name] || ''}</svg>`;
  }

  /* ---------------- 导出到全局 ---------------- */
  window.App = {
    I, icon,
    $, $$, esc, clamp, pad2, uid, shuffle, fmtTime, fmtDate, fmtDay, dayKey, ago,
    TYPE_LABEL, TYPE_CLASS, DIFF_LABEL, LETTERS,
    State, DB, Bank, Stats, Settings, Import, judge, multiHint, recordAnswer,
    getRec, recOf, mastered, newRec, saveRec, flushRecs,
    exportAll, importAll, boot, beep, applyTheme, applyFont,
    DEFAULT_SETTINGS,
  };
})();
