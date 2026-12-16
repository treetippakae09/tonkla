/* โหมดทดลอง: จำลอง Google Apps Script ในเบราว์เซอร์ แล้วรันโค้ด apps-script/Code.gs ตัวจริง
 * ข้อมูลเก็บใน localStorage ของเครื่องนี้เท่านั้น (ใช้ทดลอง/สาธิต) */
(function () {
  'use strict';
  const KEY = 'npd_demo_db_v1', IKEY = 'npd_demo_img_v1', PKEY = 'npd_demo_props_v1';
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let db = load(KEY, {}), imgs = load(IKEY, {}), props = load(PKEY, {});
  const persist = () => save(KEY, db);

  /* ---------- SpreadsheetApp ---------- */
  function Range(name, r, c, nr, nc) { this.n = name; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
  Range.prototype.getValues = function () {
    const t = db[this.n], out = [];
    for (let i = 0; i < this.nr; i++) { const row = t[this.r - 1 + i] || []; const o = []; for (let j = 0; j < this.nc; j++) o.push(row[this.c - 1 + j] ?? ''); out.push(o); }
    return out;
  };
  Range.prototype.setValues = function (v) {
    const t = db[this.n];
    for (let i = 0; i < v.length; i++) { const ri = this.r - 1 + i; t[ri] = t[ri] || []; for (let j = 0; j < v[i].length; j++) t[ri][this.c - 1 + j] = v[i][j]; }
    persist(); return this;
  };
  Range.prototype.setNumberFormat = Range.prototype.setFontWeight = function () { return this; };
  function Sheet(name) { this.n = name; }
  Sheet.prototype.getMaxRows = () => 1000;
  Sheet.prototype.getLastRow = function () { return db[this.n].length; };
  Sheet.prototype.getRange = function (r, c, nr, nc) { return new Range(this.n, r, c, nr || 1, nc || 1); };
  Sheet.prototype.setFrozenRows = () => {};
  Sheet.prototype.getLastColumn = function () { return (db[this.n][0] || []).length; };
  Sheet.prototype.deleteRow = function (r) { db[this.n].splice(r - 1, 1); persist(); };
  window.SpreadsheetApp = { getActiveSpreadsheet: () => ({
    getSheetByName: n => db[n] ? new Sheet(n) : null,
    insertSheet: n => { db[n] = []; persist(); return new Sheet(n); }
  }) };

  /* ---------- อื่น ๆ ---------- */
  const mem = {};
  window.CacheService = { getScriptCache: () => ({ get: k => mem[k] || null, put: (k, v) => { mem[k] = v; }, remove: k => { delete mem[k]; } }) };
  window.PropertiesService = { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; save(PKEY, props); }, deleteProperty: k => { delete props[k]; save(PKEY, props); } }) };
  window.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  window.Utilities = {
    DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
    getUuid: () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()),
    computeDigest(a, s) { // แฮชจำลอง (ใช้ในโหมดทดลองเท่านั้น)
      const out = []; let h = 2166136261;
      for (let k = 0; k < 32; k++) { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i) + k; h = Math.imul(h, 16777619); } out.push((h >>> 0) % 256 - 128); }
      return out;
    },
    base64Decode: s => s,
    newBlob: (data, mime, name) => ({ data, mime, name }),
    formatDate(d, tz, fmt) {
      const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
        .formatToParts(d).forEach(x => { p[x.type] = x.value; });
      return fmt.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second);
    }
  };
  const folder = () => ({
      getId: () => 'demo_folder', getFiles: () => ({ hasNext: () => false }),
      getName: () => 'demo',
      createFile(b) {
        const id = 'demo_' + Utilities.getUuid().slice(0, 8);
        imgs[id] = 'data:' + b.mime + ';base64,' + b.data; save(IKEY, imgs);
        return { getId: () => id, setSharing() {} };
      }
    });
  window.DriveApp = { Access: {}, Permission: {}, getFolderById: folder, createFolder: folder };
  window.UrlFetchApp = {
    fetch(url, opt) {
      const body = JSON.parse(opt.payload);
      setTimeout(() => showFlex(body.messages[0]), 300);
      return { getResponseCode: () => 200, getContentText: () => '{}' };
    }
  };
  window.NPD_DEMO_IMG = id => imgs[id] || '';

  /** แสดงตัวอย่างการ์ด LINE ที่ระบบจะส่ง (จำลองการแสดงผล Flex แบบย่อ) */
  function showFlex(m) {
    const e = s => String(s).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));
    const SZ = { xxs: 11, xs: 12, sm: 13.5, md: 15, lg: 18, xl: 20 };
    const r = n => {
      if (!n) return '';
      if (n.type === 'text') return `<div style="flex:${n.flex ?? 1};${n.flex === 0 ? 'flex:none;' : ''}color:${n.color || '#111'};font-size:${SZ[n.size] || 14}px;font-weight:${n.weight === 'bold' ? 700 : 400};text-align:${n.align === 'end' ? 'right' : 'left'};white-space:pre-wrap;${n.margin ? 'margin-top:6px;' : ''}">${e(n.text)}</div>`;
      if (n.type === 'separator') return `<hr style="border:0;border-top:1px solid ${n.color || '#ddd'};margin:6px 0">`;
      if (n.type === 'image') return `<img src="${e(n.url)}" style="width:${/px$/.test(n.size) ? n.size : '44px'};height:auto;align-self:center;flex:none">`;
      if (n.type === 'button') return `<div style="background:${n.color};color:#fff;text-align:center;padding:9px;border-radius:8px;font-weight:700">${e(n.action.label)}</div>`;
      if (n.type === 'box') return `<div style="display:flex;flex-direction:${n.layout === 'horizontal' ? 'row' : 'column'};gap:${n.layout === 'horizontal' ? 8 : 3}px;${n.backgroundColor ? 'background:' + n.backgroundColor + ';' : ''}${n.background ? `background:linear-gradient(${n.background.angle},${n.background.startColor},${n.background.endColor});` : ''}${n.flex === 1 ? 'flex:1;' : ''}${n.alignItems ? 'align-items:center;' : ''}${n.paddingAll ? 'padding:' + n.paddingAll + ';' : ''}${n.cornerRadius ? 'border-radius:' + n.cornerRadius + ';' : ''}${n.borderColor ? 'border:1px solid ' + n.borderColor + ';' : ''}${n.margin ? 'margin-top:8px;' : ''}">${(n.contents || []).map(r).join('')}</div>`;
      return '';
    };
    const one = c => `<div class="flex-preview" style="margin-bottom:12px">${c.hero ? `<img src="${e(c.hero.url)}" style="width:100%;aspect-ratio:3/1;object-fit:cover;display:block">` : r(c.header)}${r(c.body)}${c.footer ? `<div style="background:${c.footer.backgroundColor || '#fff'};padding:0 16px 16px">${r(c.footer.contents[0])}</div>` : ''}</div>`;
    const c = m.contents, list = c.type === 'carousel' ? c.contents : [c];
    UI.open(`<div class="sheet-head"><h3>ตัวอย่างการ์ดที่ส่งไป LINE OA</h3><button class="btn ghost" onclick="UI.close()">✕</button></div>
      <p class="small muted" style="margin-top:0">โหมดทดลองไม่ได้ส่งจริง เมื่อเชื่อม LINE OA แล้ว จะได้รับการ์ดหน้าตาแบบนี้${list.length > 1 ? ` (${list.length} หน้า เลื่อนซ้าย-ขวาใน LINE)` : ''}</p>
      ${list.map(one).join('')}`);
  }

  /* ---------- API ---------- */
  function call(payload) {
    window._readMemo = {}; window._cacheMemo = {}; window._sheetMemo = {};
    return JSON.parse(JSON.stringify(handle_(payload)));
  }
  window.NPD_DEMO_API = payload => new Promise(res => setTimeout(() => res(call(payload)), 120));

  /* ---------- ข้อมูลตัวอย่าง ---------- */
  function photo(emoji, text, c1, c2) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/><text x="400" y="300" font-size="200" text-anchor="middle">${emoji}</text><text x="400" y="460" font-size="44" text-anchor="middle" fill="#fff" font-family="sans-serif">${text}</text></svg>`;
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
  }
  function seed() {
    setup();
    const tok = (u, p) => call({ action: 'login', username: u, password: p }).data.token;
    const admin = tok('admin', 'admin');
    const A = (action, data, t) => call(Object.assign({ action, token: t || admin }, data));
    const names = [['ด.ช.ภูมิ ใจดี', 'ภูมิ'], ['ด.ญ.ใบเตย รักเรียน', 'เตย'], ['ด.ช.ต้นกล้า มีสุข', 'กล้า'], ['ด.ญ.น้ำใส ใฝ่ดี', 'ใส'], ['ด.ช.ธันวา พากเพียร', 'ธัน'],
      ['ด.ญ.พิมพ์ชนก สดใส', 'พิมพ์'], ['ด.ช.กันต์ ปัญญาดี', 'กันต์'], ['ด.ญ.ข้าวหอม งามยิ่ง', 'หอม'], ['ด.ช.ณัฐ ขยันยิ่ง', 'ณัฐ'], ['ด.ญ.มะลิ ศรีสุข', 'มะลิ'],
      ['ด.ช.อชิ บุญมา', 'อชิ'], ['ด.ญ.ฟ้าใส เย็นใจ', 'ฟ้า']];
    A('usersBulkAdd', { rows: names.map((n, i) => ({ no: i + 1, firstName: n[0], nickname: n[1], username: '650' + String(i + 1).padStart(2, '0') })) });
    names.forEach((n, i) => A('userSave', { user: { username: '650' + String(i + 1).padStart(2, '0'), dutyDay: String(i % 5 + 1), classRole: i === 0 ? 'head' : i === 1 ? 'deputy' : '' } }));
    A('userSave', { user: { username: 'teacher1', password: '1234', role: 'teacher', firstName: 'ครูใจดี สอนเก่ง', nickname: 'ครูใจ' } });
    A('settingsSave', { settings: { roomName: 'ม.1/1', term: '2/2569', lineToken: 'DEMO-TOKEN', appUrl: location.href.split('#')[0].split('?')[0] } });
    const today = Utilities.formatDate(new Date(), '', 'yyyy-MM-dd');
    const dayStr = k => Utilities.formatDate(new Date(Date.now() - k * 86400000), '', 'yyyy-MM-dd');
    [6, 5, 1].forEach((k, j) => A('savingSave', { date: dayStr(k), amount: 10, records: names.map((n, i) => ({ username: '650' + String(i + 1).padStart(2, '0'), cash: (i + j) % 4 === 3 ? 0 : i === 2 && j === 0 ? 30 : [10, 5, 20, 10][i % 4] })) }));
    A('ledgerAdd', { entry: { type: 'expense', amount: 45, desc: 'ซื้อไม้กวาดและถุงขยะ', date: dayStr(1) } });
    const a1 = A('actSave', { activity: { kind: 'normal', title: 'ร่วมกิจกรรมเคารพธงชาติ', question: 'การเคารพธงชาติแสดงถึงความเป็นพลเมืองดีอย่างไร', points: 5, due: dayStr(-3) } }).data.activity;
    A('actSave', { activity: { kind: 'normal', title: 'เก็บขยะรอบโรงเรียน', question: 'วันนี้เก็บขยะได้กี่ชิ้น', points: 5 } });
    const sp = A('actSave', { activity: { kind: 'special', title: 'จิตอาสาพัฒนาวัดใกล้บ้าน', detail: 'ร่วมกิจกรรมจิตอาสากับครอบครัวหรือชุมชน ถ่ายภาพมาส่ง', question: 'ทำอะไรบ้าง รู้สึกอย่างไร', points: 10 } }).data.activity;
    const pics = [['🇹🇭', 'เคารพธงชาติ', '#14B8A6', '#0E7490'], ['🧹', 'ทำความสะอาด', '#3DDBB5', '#0891B2'], ['🌳', 'จิตอาสา', '#9BE65A', '#10B981'], ['🙏', 'พัฒนาวัด', '#F59E0B', '#14B8A6']];
    [0, 1, 2, 4, 5, 7].forEach(i => {
      const u = '650' + String(i + 1).padStart(2, '0');
      A('actSubmit', { activityId: a1.id, answer: 'แสดงความรักชาติและเคารพสถาบันครับ/ค่ะ', image: photo(...pics[0]) }, tok(u, u));
    });
    [1, 3, 6, 8, 9, 10, 11].forEach((i, k) => {
      const u = '650' + String(i + 1).padStart(2, '0');
      A('actSubmit', { activityId: sp.id, answer: ['ช่วยกวาดลานวัดกับคุณแม่', 'เก็บขยะริมถนนหน้าบ้าน', 'ล้างจานหลังทำบุญ', 'ปลูกต้นไม้ในชุมชน'][k % 4], image: photo(...pics[2 + k % 2]) }, tok(u, u));
    });
    const wd = new Date(today + 'T12:00:00').getDay();
    names.forEach((n, i) => {
      const u = '650' + String(i + 1).padStart(2, '0');
      if (i % 5 + 1 === wd && i !== 11) A('dutyReport', { image: photo(...pics[1]) }, tok(u, u));
    });
  }

  window.NPD_DEMO_READY = fetch('apps-script/Code.gs', { cache: 'no-cache' }).then(r => r.text()).then(code => {
    const s = document.createElement('script'); s.textContent = code; document.head.appendChild(s);
    if (!db.Users) seed();
  });
  window.NPD_DEMO_RESET = () => { ['npd_demo_db_v1', 'npd_demo_img_v1', 'npd_demo_props_v1', 'npd_token', 'npd_boot'].forEach(k => localStorage.removeItem(k)); location.reload(); };
})();
