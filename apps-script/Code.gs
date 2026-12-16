/**
 * น้องพลเมืองดี — ระบบบันทึกคะแนนรายวิชาหน้าที่พลเมือง
 * Backend: Google Apps Script (ผูกกับชีต "น้องพลเมืองดี")
 * ผู้พัฒนา: นางสาวตรีทิพพา แก้วหานาม ครู โรงเรียนพิทยาลงกรณ์พิทยาคม
 *
 * วิธีติดตั้งโดยย่อ (ดูละเอียดใน README.md)
 *  1) เปิดชีต "น้องพลเมืองดี" > ส่วนขยาย > Apps Script > วางโค้ดนี้
 *  2) เลือกฟังก์ชัน setup แล้วกด Run (อนุญาตสิทธิ์)
 *  3) Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone)
 *  4) นำ URL ที่ได้ไปใส่ใน js/config.js
 */

var CFG = {
  FOLDER_ID: '1P2nR3L1-_g2rpj5r3GCkK4a99P_6Of3J', // โฟลเดอร์ Google Drive เก็บภาพ (เว้นว่าปง = ระบบสร้างโฟลเดอร์ให้เอง)
  IMAGE_KEEP_DAYS: 10,                              // ลบภาพอัตโนมัติเมื่อเก่ากว่า (วัน)
  TZ: 'Asia/Bangkok',
  MENU_KEYWORDS: ['พด'],                            // พิมพ์คำเหล่านี้ใน LINE แล้วบอทตอบการ์ดเมนู (เพิ่มคำได้)
  APP_URL: 'https://treetippakae09.github.io/tonkla/' // ใช้เมื่อยังไม่ได้ใส่ "ลิงก์เว็บแอป" ในหน้าตั้งค่า
};

var SCHEMA = {
  Users:         ['username', 'password', 'role', 'no', 'firstName', 'nickname', 'classRole', 'dutyDay', 'active'],
  Settings:      ['key', 'value'],
  SavingDays:    ['id', 'date', 'amount', 'note', 'createdBy', 'ts'],
  SavingRecords: ['dayId', 'username', 'cash', 'paid', 'extra', 'by', 'ts'],
  Ledger:        ['id', 'date', 'type', 'amount', 'desc', 'by', 'ts'],
  Duty:          ['id', 'date', 'username', 'fileId', 'status', 'checkedBy', 'note', 'ts'],
  Activities:    ['id', 'kind', 'date', 'title', 'detail', 'question', 'points', 'due', 'createdBy', 'ts', 'active', 'closed'],
  Submissions:   ['id', 'activityId', 'username', 'answer', 'fileId', 'status', 'points', 'reviewedBy', 'note', 'ts'],
  Notes:         ['id', 'title', 'detail', 'notifyMsg', 'remindMsg', 'tick', 'fieldLabel', 'closed', 'createdBy', 'ts', 'active'],
  NoteTicks:     ['noteId', 'username', 'done', 'value', 'by', 'ts'],
  Help:          ['id', 'username', 'mood', 'message', 'want', 'status', 'handledBy', 'note', 'ts'],
  Redo:          ['id', 'username', 'part', 'message', 'status', 'until', 'handledBy', 'note', 'ts'],
  LineQueue:     ['id', 'json', 'ts'],
  RoundScores:   ['round', 'username', 'score', 'parts', 'by', 'ts']  // คะแนนแต่ละรอบ (เก็บ 40 / กลางภาค 10 / เก็บ 50)   // การ์ดที่ส่งไม่ได้เพราะโควตา LINE หมด รอส่งฟรีด้วย reply
};

var DEFAULT_SETTINGS = {
  schoolName: 'โรงเรียนพิทยาลงกรณ์พิทยาคม',
  roomName: 'ห้องเรียนของฉัน',
  term: '',
  appUrl: '',
  lineToken: '',
  lineTo: '',
  w_saving: '20', w_duty: '20', w_act: '25', w_special: '15', w_assembly: '20', // รวม 100
  t_duty: '10',     // (ไม่ใช้แล้ว: คะแนนเต็มแต่ละส่วน = คนที่ทำได้มากที่สุดในห้อง)
  t_special: '0',   // (ไม่ใช้แล้ว)
  rounds: JSON.stringify([
    { key: 'r1', name: 'คะแนนเก็บก่อนกลางภาค', max: 40, type: 'calc' },
    { key: 'mid', name: 'สอบกลางภาค', max: 10, type: 'manual' },
    { key: 'r2', name: 'คะแนนเก็บหลังกลางภาค', max: 50, type: 'calc' }]),
  roundMeta: '{}',  // ข้อมูลการคำนวณแต่ละรอบ (ระบบจัดการเอง)
  scoreSince: '',   // ล็อกคะแนน: นับเฉพาะข้อมูลหลังวันที่นี้ (ระบบจัดการเอง)
  gradeScale: JSON.stringify([[80, '4'], [75, '3.5'], [70, '3'], [65, '2.5'], [60, '2'], [55, '1.5'], [50, '1'], [0, '0']])
};
var PUBLIC_SETTINGS = ['schoolName', 'roomName', 'term', 'appUrl'];

/* ============================== ENTRY ============================== */

function doGet() {
  return json_({ ok: true, app: 'น้องพลเมืองดี', time: now_() });
}

function doPost(e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) {}
  if (body.events) { lineWebhook_(body); return json_({ ok: true }); } // LINE webhook
  return json_(handle_(body));
}

function handle_(req) {
  try {
    var fn = ACTIONS[req.action];
    if (!fn) throw new Error('ไม่รู้จักคำสั่ง: ' + req.action);
    var user = null;
    if (req.action !== 'login') user = auth_(req.token);
    var data = fn(req, user);
    return { ok: true, data: data };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ============================== DB LAYER ============================== */

var _sheetMemo = {}, _readMemo = {};

/** โฟลเดอร์เก็บภาพ: ใช้ CFG.FOLDER_ID ถ้ามี ไม่มีก็สร้างโฟลเดอร์ใหม่ใน Drive ให้อัตโนมัติ */
function folder_() {
  if (CFG.FOLDER_ID) return DriveApp.getFolderById(CFG.FOLDER_ID);
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('IMG_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder('น้องพลเมืองดี - ภาพจากนักเรียน');
  p.setProperty('IMG_FOLDER', f.getId());
  return f;
}

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }

function sh_(name) {
  if (_sheetMemo[name]) return _sheetMemo[name];
  var s = ss_().getSheetByName(name);
  if (!s) {
    s = ss_().insertSheet(name);
    var h = SCHEMA[name];
    s.getRange(1, 1, s.getMaxRows(), h.length).setNumberFormat('@'); // เก็บเป็นข้อความ กันเลข 0 นำหน้าหาย
    s.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold');
    s.setFrozenRows(1);
  }
  else if (s.getLastColumn() < SCHEMA[name].length) { // เพิ่มหัวคอลัมน์ใหม่ให้ชีตเดิม (อัปเดตเวอร์ชัน)
    var hh = SCHEMA[name], lc = s.getLastColumn();
    s.getRange(1, lc + 1, Math.max(1, s.getMaxRows()), hh.length - lc).setNumberFormat('@');
    s.getRange(1, 1, 1, hh.length).setValues([hh]).setFontWeight('bold');
  }
  _sheetMemo[name] = s;
  return s;
}

function norm_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, CFG.TZ, 'yyyy-MM-dd');
  return v === null || v === undefined ? '' : String(v);
}

/** อ่านเฉพาะคอลัมน์ที่ใช้ของชีตนั้น ๆ (มี memo ภายในคำขอเดียว) */
function read_(name) {
  if (_readMemo[name]) return _readMemo[name];
  var s = sh_(name), h = SCHEMA[name], lr = s.getLastRow(), out = [];
  if (lr >= 2) {
    var vals = s.getRange(2, 1, lr - 1, h.length).getValues();
    for (var i = 0; i < vals.length; i++) {
      var o = { _r: i + 2 };
      for (var j = 0; j < h.length; j++) o[h[j]] = norm_(vals[i][j]);
      out.push(o);
    }
  }
  _readMemo[name] = out;
  return out;
}

function rowOf_(name, o) { return SCHEMA[name].map(function (k) { return o[k] === undefined || o[k] === null ? '' : String(o[k]); }); }

function append_(name, objs) {
  if (!objs.length) return;
  var s = sh_(name), start = s.getLastRow() + 1;
  var rows = objs.map(function (o) { return rowOf_(name, o); });
  s.getRange(start, 1, rows.length, SCHEMA[name].length).setNumberFormat('@').setValues(rows);
  delete _readMemo[name];
  bust_(name);
}

function update_(name, objs) {
  var s = sh_(name);
  objs.forEach(function (o) { s.getRange(o._r, 1, 1, SCHEMA[name].length).setValues([rowOf_(name, o)]); });
  delete _readMemo[name];
  bust_(name);
}

function remove_(name, objs) {
  var s = sh_(name);
  objs.map(function (o) { return o._r; }).sort(function (a, b) { return b - a; })
    .forEach(function (r) { s.deleteRow(r); });
  delete _readMemo[name];
  bust_(name);
}

/* ---------- cache สำหรับข้อมูลที่อ่านบ่อย (Users, Settings) ---------- */
var CACHED = { Users: 1, Settings: 1 }, _cacheMemo = {};
function cachedRead_(name) {
  if (!CACHED[name]) return read_(name);
  if (_readMemo[name]) return _readMemo[name];
  if (_cacheMemo[name]) return _cacheMemo[name];
  var c = CacheService.getScriptCache(), hit = c.get('t_' + name);
  if (hit) { _cacheMemo[name] = JSON.parse(hit); return _cacheMemo[name]; }
  var rows = read_(name);
  try { c.put('t_' + name, JSON.stringify(rows), 600); } catch (e) {}
  return rows;
}
function bust_(name) { if (CACHED[name]) { delete _cacheMemo[name]; CacheService.getScriptCache().remove('t_' + name); } }

function lock_(fn) {
  var l = LockService.getScriptLock();
  l.waitLock(20000);
  try { return fn(); } finally { l.releaseLock(); }
}

/* ============================== HELPERS ============================== */

function now_() { return Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd HH:mm:ss'); }
function today_() { return Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd'); }
function uid_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 12); }
function num_(v) { var n = parseFloat(v); return isNaN(n) ? 0 : n; }
function r2_(n) { return Math.round(n * 100) / 100; }
/** ปัดเป็นจำนวนเต็ม: ทศนิยม .5 ขึ้นไปปัดขึ้น */
function rInt_(n) { return Math.floor(Number(n || 0) + 0.5 + 1e-9); }
/** แบ่งคะแนนเต็ม max ให้แต่ละส่วนเป็นจำนวนเต็ม ตามสัดส่วน weights (ผลรวม = max พอดี) */
function splitInt_(max, weights) {
  var keys = Object.keys(weights), sum = 0, out = {}, used = 0;
  keys.forEach(function (k) { sum += weights[k]; });
  if (!sum) return out;
  var rem = keys.map(function (k) { var v = max * weights[k] / sum; out[k] = Math.floor(v + 1e-9); used += out[k]; return { k: k, f: v - out[k] }; });
  rem.sort(function (a, b) { return b.f - a.f; });
  for (var i = 0; used < max && i < rem.length; i++, used++) out[rem[i].k]++;
  return out;
}

function hash_(s) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return b.map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('');
}

function settings_() {
  var o = {};
  for (var k in DEFAULT_SETTINGS) o[k] = DEFAULT_SETTINGS[k];
  cachedRead_('Settings').forEach(function (r) { if (r.key) o[r.key] = r.value; });
  return o;
}

function setSettings_(obj) {
  var rows = read_('Settings'), map = {};
  rows.forEach(function (r) { map[r.key] = r; });
  var upd = [], add = [];
  for (var k in obj) {
    if (map[k]) { map[k].value = obj[k]; upd.push(map[k]); } else add.push({ key: k, value: obj[k] });
  }
  if (upd.length) update_('Settings', upd);
  if (add.length) append_('Settings', add);
}

function users_() { return cachedRead_('Users'); }
function students_() {
  return users_().filter(function (u) { return u.role === 'student' && u.active !== 'FALSE'; })
    .sort(function (a, b) { return num_(a.no) - num_(b.no); });
}
function userMap_() { var m = {}; users_().forEach(function (u) { m[u.username] = u; }); return m; }

function pubUser_(u) {
  return { username: u.username, role: u.role, no: u.no, firstName: u.firstName, nickname: u.nickname, classRole: u.classRole, dutyDay: u.dutyDay };
}

function isTeacher_(u) { return u.role === 'admin' || u.role === 'teacher'; }
function isLeader_(u) { return isTeacher_(u) || u.classRole === 'head' || u.classRole === 'deputy'; }
function need_(ok, msg) { if (!ok) throw new Error(msg || 'ไม่มีสิทธิ์ใช้งานส่วนนี้'); }

/* ============================== AUTH ============================== */

function secret_() {
  var p = PropertiesService.getScriptProperties(), s = p.getProperty('SECRET');
  if (!s) { s = Utilities.getUuid(); p.setProperty('SECRET', s); }
  return s;
}
function sign_(u) { return u.username + '.' + hash_(u.username + '|' + u.password + '|' + secret_()).slice(0, 20); }

function auth_(token) {
  token = String(token || '');
  var i = token.lastIndexOf('.');
  need_(i > 0, 'กรุณาเข้าสู่ระบบ');
  var u = userMap_()[token.slice(0, i)];
  need_(u && u.active !== 'FALSE' && sign_(u) === token, 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
  return u;
}

/* ============================== ACTIONS ============================== */

var ACTIONS = {};

ACTIONS.login = function (req) {
  var name = String(req.username || '').trim(), pass = String(req.password || '').trim();
  var u = userMap_()[name];
  need_(u && u.active !== 'FALSE' && String(u.password) === pass, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
  return { token: sign_(u), user: pubUser_(u) };
};

/** ข้อมูลเริ่มต้น ดึงครั้งเดียวตอนเปิดแอป */
ACTIONS.boot = function (req, u) {
  var s = settings_(), pub = {};
  PUBLIC_SETTINGS.forEach(function (k) { pub[k] = s[k]; });
  var out = { user: pubUser_(u), settings: pub, today: today_() };
  if (isLeader_(u)) out.students = students_().map(pubUser_);
  return out;
};

ACTIONS.changePassword = function (req, u) {
  var np = String(req.newPassword || '').trim();
  need_(np.length >= 1, 'กรุณากรอกรหัสผ่านใหม่');
  need_(String(req.oldPassword || '').trim() === String(u.password), 'รหัสผ่านเดิมไม่ถูกต้อง');
  return lock_(function () {
    var row = read_('Users').filter(function (r) { return r.username === u.username; })[0];
    row.password = np; update_('Users', [row]);
    return { token: sign_(row) };
  });
};

/* ---------- ผู้ใช้ ---------- */

ACTIONS.usersList = function (req, u) {
  need_(isTeacher_(u));
  return users_().map(function (x) {
    var o = pubUser_(x); o.active = x.active !== 'FALSE';
    if (u.role === 'admin') o.password = x.password;
    return o;
  }).sort(function (a, b) { return (a.role === 'student') - (b.role === 'student') || num_(a.no) - num_(b.no); });
};

/** เพิ่มนักเรียนทีละมาก ๆ: rows = [{no, firstName, nickname, username}] ชื่อผู้ใช้=รหัสผ่าน */
ACTIONS.usersBulkAdd = function (req, u) {
  need_(u.role === 'admin', 'เฉพาะครูแอดมิน');
  return lock_(function () {
    var exist = {}; read_('Users').forEach(function (r) { exist[r.username] = r; });
    var add = [], upd = [], skipped = [];
    (req.rows || []).forEach(function (r) {
      var name = String(r.username || '').trim();
      if (!name || !String(r.firstName || '').trim()) return;
      var o = exist[name];
      if (o) {
        if (o.role !== 'student') { skipped.push(name); return; }
        o.no = r.no; o.firstName = r.firstName; o.nickname = r.nickname || ''; o.active = 'TRUE'; upd.push(o);
      } else {
        o = { username: name, password: name, role: 'student', no: r.no, firstName: r.firstName, nickname: r.nickname || '', classRole: '', dutyDay: r.dutyDay || '', active: 'TRUE' };
        exist[name] = o; add.push(o);
      }
    });
    if (upd.length) update_('Users', upd);
    append_('Users', add);
    return { added: add.length, updated: upd.length, skipped: skipped };
  });
};

ACTIONS.userSave = function (req, u) {
  need_(u.role === 'admin', 'เฉพาะครูแอดมิน');
  var d = req.user || {};
  return lock_(function () {
    var rows = read_('Users'), row = rows.filter(function (r) { return r.username === d.username; })[0];
    if (!row) {
      need_(d.username && d.firstName, 'กรอกชื่อผู้ใช้และชื่อ');
      row = { username: String(d.username).trim(), password: d.password || d.username, role: d.role || 'student', no: d.no || '', firstName: d.firstName, nickname: d.nickname || '', classRole: d.classRole || '', dutyDay: d.dutyDay || '', active: 'TRUE' };
      append_('Users', [row]);
      return pubUser_(row);
    }
    ['no', 'firstName', 'nickname', 'classRole', 'dutyDay', 'role'].forEach(function (k) { if (d[k] !== undefined) row[k] = d[k]; });
    if (d.password) row.password = d.password;
    if (d.resetPassword) row.password = row.username;
    if (d.active !== undefined) row.active = d.active ? 'TRUE' : 'FALSE';
    if (row.username === u.username) row.role = 'admin'; // กันแอดมินลดสิทธิ์ตัวเอง
    update_('Users', [row]);
    return pubUser_(row);
  });
};

/** จัดเวรทั้งห้องในครั้งเดียว (เฉพาะครูแอดมิน): map = { username: '1,3' } — เขียนทั้งคอลัมน์ทีเดียวให้เร็ว */
ACTIONS.dutyRosterSave = function (req, u) {
  need_(u.role === 'admin', 'เฉพาะครูแอดมินเท่านั้นที่จัดเวรได้');
  var map = req.map || {};
  return lock_(function () {
    var rows = read_('Users'), col = SCHEMA.Users.indexOf('dutyDay') + 1, changed = 0;
    if (!rows.length) return { changed: 0 };
    var vals = rows.map(function (r) {
      if (r.role === 'student' && map.hasOwnProperty(r.username)) {
        var v = String(map[r.username] || '').split(',').filter(function (d) { return /^[1-5]$/.test(d); })
          .filter(function (d, i, a) { return a.indexOf(d) === i; }).sort().join(',');
        if (v !== r.dutyDay) { r.dutyDay = v; changed++; }
      }
      return [r.dutyDay];
    });
    if (changed) {
      sh_('Users').getRange(2, col, vals.length, 1).setNumberFormat('@').setValues(vals);
      delete _readMemo.Users; bust_('Users');
    }
    return { changed: changed };
  });
};

ACTIONS.userDelete = function (req, u) {
  need_(u.role === 'admin', 'เฉพาะครูแอดมิน');
  need_(req.username !== u.username, 'ลบบัญชีตัวเองไม่ได้');
  return lock_(function () {
    remove_('Users', read_('Users').filter(function (r) { return r.username === req.username; }));
    return true;
  });
};

/* ---------- ตั้งค่า ---------- */

ACTIONS.settingsGet = function (req, u) {
  need_(u.role === 'admin', 'เฉพาะครูแอดมิน');
  var s = settings_();
  s.lineTokenSet = !!s.lineToken;
  s.lineToken = s.lineToken ? '••••' + s.lineToken.slice(-6) : '';
  s.detectedGroups = lineGroups_().join(',');
  s.lineQueue = read_('LineQueue').length;
  s.lineLast = PropertiesService.getScriptProperties().getProperty('LINE_LAST') || '';
  return s;
};

ACTIONS.settingsSave = function (req, u) {
  need_(u.role === 'admin', 'เฉพาะครูแอดมิน');
  var d = req.settings || {}, out = {};
  for (var k in DEFAULT_SETTINGS) if (d[k] !== undefined) out[k] = String(d[k]);
  if (out.lineToken !== undefined && (out.lineToken === '' || out.lineToken.indexOf('••••') === 0)) delete out.lineToken;
  if (d.clearLineToken) out.lineToken = '';
  return lock_(function () { setSettings_(out); return true; });
};

/* ---------- ระบบออมเงิน ---------- */

function savingData_() {
  var days = read_('SavingDays').slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  var recs = {}; // recs[dayId][username] = rec
  read_('SavingRecords').forEach(function (r) { (recs[r.dayId] = recs[r.dayId] || {})[r.username] = r; });
  return { days: days, recs: recs };
}

function inRange_(d, from, to) { return (!from || d > from) && (!to || d <= to); }

/** ยอดออมสะสมของทุกคน (ในช่วงวันที่) + ยอดสูงสุดของห้อง = เป้าหมายของเพื่อน ๆ */
function savingTotals_(sd, from, to) {
  var tot = {}, days = 0, top = 0;
  sd.days.forEach(function (d) {
    if (!inRange_(d.date, from, to)) return;
    days++;
    var rs = sd.recs[d.id] || {};
    for (var k in rs) tot[k] = (tot[k] || 0) + num_(rs[k].cash);
  });
  students_().forEach(function (s) { top = Math.max(top, tot[s.username] || 0); });
  return { tot: tot, top: r2_(top), days: days };
}

/** สถานะออมของนักเรียน: ยอดสะสม เทียบกับยอดสูงสุดในห้อง */
function savingStatusOf_(sd, username) {
  var T = savingTotals_(sd), cash = r2_(T.tot[username] || 0), hist = [], times = 0;
  sd.days.forEach(function (d) {
    var r = (sd.recs[d.id] || {})[username], c = r ? num_(r.cash) : 0;
    if (c > 0) times++;
    hist.push({ dayId: d.id, date: d.date, cash: c });
  });
  return { cash: cash, top: T.top, gap: r2_(Math.max(0, T.top - cash)), times: times, days: sd.days.length, hist: hist };
}

ACTIONS.savingDays = function (req, u) {
  need_(isLeader_(u));
  var sd = savingData_();
  var studs = students_().length;
  return sd.days.map(function (d) {
    var rs = sd.recs[d.id] || {}, total = 0, paid = 0;
    for (var k in rs) { total += num_(rs[k].cash); if (num_(rs[k].cash) > 0) paid++; }
    return { id: d.id, date: d.date, amount: num_(d.amount), note: d.note, total: total, payers: paid, students: studs };
  }).reverse();
};

/** โหลดรายการวันเดียวเพื่อบันทึก: ยอดสะสมของแต่ละคน (ไม่รวมวันนี้) + ยอดที่ออมวันนี้ */
ACTIONS.savingDay = function (req, u) {
  need_(isLeader_(u));
  var sd = savingData_();
  var day = sd.days.filter(function (d) { return d.date === req.date; })[0] || null;
  var all = savingTotals_(sd);
  var rows = students_().map(function (s) {
    var r = day ? (sd.recs[day.id] || {})[s.username] : null, c = r ? num_(r.cash) : 0;
    return { username: s.username, total: r2_((all.tot[s.username] || 0) - c), cash: r && c > 0 ? c : '' };
  });
  var lastAmount = sd.days.length ? num_(sd.days[sd.days.length - 1].amount) : 0;
  return { day: day ? { id: day.id, date: day.date, amount: num_(day.amount), note: day.note } : null, lastAmount: lastAmount, rows: rows };
};

/** บันทึกยอดออมรายคน: records = [{username, cash}] (ช่องว่าง/0 = ไม่ได้ออม) */
ACTIONS.savingSave = function (req, u) {
  need_(isLeader_(u));
  var date = String(req.date || ''), amount = Math.max(0, num_(req.amount));
  need_(/^\d{4}-\d{2}-\d{2}$/.test(date), 'วันที่ไม่ถูกต้อง');
  return lock_(function () {
    var days = read_('SavingDays'), day = days.filter(function (d) { return d.date === date; })[0];
    if (!day) {
      day = { id: uid_(), date: date, amount: amount, note: req.note || '', createdBy: u.username, ts: now_() };
      append_('SavingDays', [day]);
    } else {
      day.amount = amount; day.note = req.note || day.note; update_('SavingDays', [day]);
    }
    var mine = {};
    read_('SavingRecords').forEach(function (r) { if (r.dayId === day.id) mine[r.username] = r; });
    var add = [], upd = [], ts = now_();
    (req.records || []).forEach(function (x) {
      var cash = r2_(Math.max(0, num_(x.cash))), r = mine[x.username];
      if (r) {
        if (num_(r.cash) === cash) return;
        r.cash = cash; r.paid = ''; r.extra = ''; r.by = u.username; r.ts = ts; upd.push(r);
      } else if (cash > 0) {
        add.push({ dayId: day.id, username: x.username, cash: cash, paid: '', extra: '', by: u.username, ts: ts });
      }
    });
    if (upd.length) update_('SavingRecords', upd);
    append_('SavingRecords', add);
    return { dayId: day.id, saved: add.length + upd.length };
  });
};

ACTIONS.savingDeleteDay = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  return lock_(function () {
    remove_('SavingRecords', read_('SavingRecords').filter(function (r) { return r.dayId === req.dayId; }));
    remove_('SavingDays', read_('SavingDays').filter(function (r) { return r.id === req.dayId; }));
    return true;
  });
};

/** ภาพรวมยอดออมทุกคน + ยอดสูงสุด */
ACTIONS.savingSummary = function (req, u) {
  need_(isLeader_(u));
  var sd = savingData_(), T = savingTotals_(sd), times = {};
  sd.days.forEach(function (d) { var rs = sd.recs[d.id] || {}; for (var k in rs) if (num_(rs[k].cash) > 0) times[k] = (times[k] || 0) + 1; });
  return { top: T.top, days: sd.days.length, rows: students_().map(function (s) {
    var c = r2_(T.tot[s.username] || 0);
    return { username: s.username, cash: c, gap: r2_(Math.max(0, T.top - c)), times: times[s.username] || 0 };
  }) };
};

ACTIONS.savingMy = function (req, u) {
  var who = isLeader_(u) && req.username ? req.username : u.username;
  var st = savingStatusOf_(savingData_(), who);
  st.hist.reverse();
  return st;
};

/* ---------- รายรับรายจ่าย ---------- */

ACTIONS.ledgerList = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var sd = savingData_(), items = [], saving = 0, inc = 0, exp = 0;
  sd.days.forEach(function (d) {
    var t = 0, rs = sd.recs[d.id] || {};
    for (var k in rs) t += num_(rs[k].cash);
    if (t > 0) items.push({ id: 'sav_' + d.id, date: d.date, type: 'saving', amount: r2_(t), desc: 'เงินออมนักเรียน' + (d.note ? ' (' + d.note + ')' : ''), auto: true });
    saving += t;
  });
  read_('Ledger').forEach(function (r) {
    var a = num_(r.amount);
    if (r.type === 'income') inc += a; else exp += a;
    items.push({ id: r.id, date: r.date, type: r.type, amount: a, desc: r.desc, by: r.by });
  });
  items.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  return { items: items, saving: saving, income: inc, expense: exp, balance: r2_(saving + inc - exp) };
};

ACTIONS.ledgerAdd = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var e = req.entry || {};
  need_(num_(e.amount) > 0, 'กรอกจำนวนเงิน');
  need_(e.type === 'income' || e.type === 'expense', 'เลือกประเภท');
  var o = { id: uid_(), date: e.date || today_(), type: e.type, amount: num_(e.amount), desc: e.desc || '', by: u.username, ts: now_() };
  lock_(function () { append_('Ledger', [o]); });
  return o;
};

ACTIONS.ledgerDelete = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  return lock_(function () { remove_('Ledger', read_('Ledger').filter(function (r) { return r.id === req.id; })); return true; });
};

/* ---------- รูปภาพ (Google Drive) ---------- */

function saveImage_(dataUrl, prefix) {
  if (!dataUrl) return '';
  var m = String(dataUrl).match(/^data:(image\/[\w+]+);base64,(.+)$/);
  need_(m, 'ไฟล์ภาพไม่ถูกต้อง');
  var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], prefix + '_' + Utilities.formatDate(new Date(), CFG.TZ, 'yyyyMMdd_HHmmss') + '.jpg');
  var f = folder_().createFile(blob);
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return f.getId();
}

/** ตั้ง Trigger ให้รันทุกวัน: ลบภาพที่เก่ากว่า 10 วัน */
function cleanupImages() {
  var limit = new Date(Date.now() - CFG.IMAGE_KEEP_DAYS * 86400000);
  var it = folder_().getFiles(), n = 0;
  while (it.hasNext()) {
    var f = it.next();
    if (f.getDateCreated() < limit && /^image\//.test(f.getMimeType())) { f.setTrashed(true); n++; }
  }
  return n;
}

/* ---------- ระบบเวร ---------- */

ACTIONS.dutyReport = function (req, u) {
  need_(u.role === 'student', 'สำหรับนักเรียน');
  need_(req.image, 'กรุณาแนบภาพ');
  var date = today_();
  if (req.date && req.date !== date) {
    need_(redoActive_(u.username, 'duty'), 'ครูยังไม่ได้อนุมัติให้ส่งเวรย้อนหลัง');
    need_(/^\d{4}-\d{2}-\d{2}$/.test(req.date) && req.date < date, 'วันที่ไม่ถูกต้อง');
    date = req.date;
  }
  var fileId = saveImage_(req.image, 'duty_' + u.username);
  return lock_(function () {
    var row = read_('Duty').filter(function (r) { return r.date === date && r.username === u.username; })[0];
    if (row) {
      need_(row.status !== 'clean', 'ครูตรวจผ่านแล้ว ไม่ต้องส่งซ้ำ');
      row.fileId = fileId; row.status = 'pending'; row.ts = now_(); update_('Duty', [row]);
    } else {
      row = { id: uid_(), date: date, username: u.username, fileId: fileId, status: 'pending', checkedBy: '', note: '', ts: now_() };
      append_('Duty', [row]);
    }
    return row;
  });
};

ACTIONS.dutyList = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var date = req.date || today_();
  var wd = String(new Date(date + 'T12:00:00').getDay()); // 1=จันทร์ ... 5=ศุกร์
  var reps = {};
  read_('Duty').forEach(function (r) { if (r.date === date) reps[r.username] = r; });
  var rows = students_().filter(function (s) { return reps[s.username] || String(s.dutyDay).split(',').indexOf(wd) >= 0; })
    .map(function (s) {
      var r = reps[s.username];
      return { username: s.username, onDuty: String(s.dutyDay).split(',').indexOf(wd) >= 0, id: r ? r.id : '', fileId: r ? r.fileId : '', status: r ? r.status : 'none', note: r ? r.note : '', ts: r ? r.ts : '' };
    });
  return { date: date, rows: rows, pendingDates: dutyPendingDates_() };
};

/** ครูติ๊กผลตรวจ: items = [{username, status: clean|dirty|pending, note}] */
ACTIONS.dutyCheck = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var date = req.date || today_();
  return lock_(function () {
    var rows = read_('Duty'), map = {};
    rows.forEach(function (r) { if (r.date === date) map[r.username] = r; });
    var add = [], upd = [];
    (req.items || []).forEach(function (it) {
      var r = map[it.username];
      if (r) { r.status = it.status; r.checkedBy = u.username; r.note = it.note || ''; upd.push(r); }
      else add.push({ id: uid_(), date: date, username: it.username, fileId: '', status: it.status, checkedBy: u.username, note: it.note || '', ts: now_() });
    });
    if (upd.length) update_('Duty', upd);
    append_('Duty', add);
    return { saved: add.length + upd.length };
  });
};

/** วันที่มีรายงานเวรที่ครูยังไม่ได้ตรวจ: [{date, n}] ใหม่สุดก่อน */
function dutyPendingDates_() {
  var m = {};
  read_('Duty').forEach(function (r) { if (r.status === 'pending') m[r.date] = (m[r.date] || 0) + 1; });
  return Object.keys(m).sort().reverse().map(function (d) { return { date: d, n: m[d] }; });
}

/**
 * จำนวนครั้งที่ "ถึงเวร" ของนักเรียนแต่ละคน ในช่วงวันที่ (from, to]
 * นับเฉพาะวันที่มีการใช้ระบบเวรจริง (มีคนส่งรายงานเวรวันนั้น) และตรงกับวันเวรของนักเรียน
 * วันนี้ยังไม่นับ ถ้านักเรียนยังไม่ได้ส่ง (ยังมีเวลาส่ง) · ถ้าส่งรายงานในวันที่ไม่ใช่วันเวรของตน ก็นับให้ด้วย
 */
function dutyDays_(rows, studs, from, to, missed) {
  var dates = {}, mine = {}, today = today_(), out = {}, clean = {};
  rows.forEach(function (r) {
    if (!inRange_(r.date, from, to)) return;
    dates[r.date] = 1;
    (mine[r.username] = mine[r.username] || {})[r.date] = 1;
    if (r.status === 'clean') clean[r.username + '|' + r.date] = 1;
  });
  var list = Object.keys(dates);
  studs.forEach(function (s) {
    var days = String(s.dutyDay || '').split(','), m = mine[s.username] || {}, n = 0;
    var miss = [];
    list.forEach(function (d) {
      var hit = false;
      if (m[d]) hit = true;
      else if (d !== today && days.indexOf(String(new Date(d + 'T12:00:00').getDay())) >= 0) hit = true;
      if (!hit) return;
      n++;
      if (!clean[s.username + '|' + d] && d !== today) miss.push(d);
    });
    out[s.username] = n;
    if (missed) missed[s.username] = miss.sort().reverse();
  });
  return out;
}

ACTIONS.dutyMy = function (req, u) {
  var rows = read_('Duty').filter(function (r) { return r.username === u.username; })
    .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  var since = settings_().scoreSince || '';
  var missed = {}, days = dutyDays_(read_('Duty'), [u], since, '', missed)[u.username] || 0;
  var rd = redoActive_(u.username, 'duty');
  var clean = rows.filter(function (r) { return r.status === 'clean' && inRange_(r.date, since, ''); }).length;
  return { rows: rows.map(function (r) { delete r._r; return r; }), clean: clean, target: days, since: since, missed: missed[u.username] || [], redo: rd ? { until: rd.until } : null, dutyDay: u.dutyDay, today: today_() };
};

/* ---------- กิจกรรม / กิจกรรมพิเศษ ---------- */

/** ประเภท: normal = กิจกรรม, special = กิจกรรมพิเศษ, assembly = รายงานการเข้าแถว */
function kindOf_(k) { return k === 'special' || k === 'assembly' ? k : 'normal'; }
function cleanAct_(a) { return { id: a.id, kind: kindOf_(a.kind), date: a.date, title: a.title, detail: a.detail, question: a.question, points: num_(a.points), due: a.due, createdBy: a.createdBy, closed: a.closed === 'TRUE' }; }

ACTIONS.actList = function (req, u) {
  var kind = kindOf_(req.kind);
  var acts = read_('Activities').filter(function (a) { return kindOf_(a.kind) === kind && a.active !== 'FALSE'; })
    .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.ts < b.ts ? 1 : -1); });
  var subs = read_('Submissions');
  if (isTeacher_(u)) {
    var studs = students_().length, cnt = {};
    subs.forEach(function (s) {
      var c = cnt[s.activityId] = cnt[s.activityId] || { sent: 0, pending: 0, approved: 0 };
      c.sent++;
      if (s.status === 'approved') c.approved++; else if (s.status === 'pending') c.pending++;
    });
    return acts.map(function (a) { var o = cleanAct_(a), c = cnt[a.id] || {}; o.sent = c.sent || 0; o.pending = c.pending || 0; o.approved = c.approved || 0; o.students = studs; return o; });
  }
  var mine = {}, rd = redoActive_(u.username, kind);
  subs.forEach(function (s) { if (s.username === u.username) mine[s.activityId] = s; });
  return acts.map(function (a) {
    var o = cleanAct_(a), s = mine[a.id];
    if (rd && o.closed && !(s && s.status === 'approved')) { o.closed = false; o.redo = rd.until; }
    o.my = s ? { id: s.id, answer: s.answer, fileId: s.fileId, status: s.status, points: num_(s.points), note: s.note, ts: s.ts } : null;
    return o;
  });
};

ACTIONS.actSave = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var d = req.activity || {};
  need_(String(d.title || '').trim(), 'กรอกชื่อกิจกรรม');
  var kind = kindOf_(d.kind);
  var res = lock_(function () {
    if (d.id) {
      var row = read_('Activities').filter(function (a) { return a.id === d.id; })[0];
      need_(row, 'ไม่พบกิจกรรม');
      ['title', 'detail', 'question', 'points', 'due', 'date'].forEach(function (k) { if (d[k] !== undefined) row[k] = d[k]; });
      update_('Activities', [row]);
      return { row: row, isNew: false };
    }
    var o = { id: uid_(), kind: kind, date: d.date || today_(), title: d.title, detail: d.detail || '', question: d.question || '', points: num_(d.points) || 1, due: d.due || '', createdBy: u.username, ts: now_(), active: 'TRUE', closed: 'FALSE' };
    append_('Activities', [o]);
    return { row: o, isNew: true };
  });
  var line = null;
  if (res.isNew && d.notify) line = lineSafe_(function () { return lineActivityCard_(res.row); });
  return { activity: cleanAct_(res.row), line: line };
};

/** เสร็จสิ้นกิจกรรม (ปิดรับส่ง) / เปิดรับส่งอีกครั้ง */
ACTIONS.actClose = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  return lock_(function () {
    var row = read_('Activities').filter(function (a) { return a.id === req.id; })[0];
    need_(row, 'ไม่พบกิจกรรม');
    row.closed = req.closed ? 'TRUE' : 'FALSE'; update_('Activities', [row]);
    return { closed: row.closed === 'TRUE' };
  });
};

ACTIONS.actDelete = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  return lock_(function () {
    var row = read_('Activities').filter(function (a) { return a.id === req.id; })[0];
    if (row) { row.active = 'FALSE'; update_('Activities', [row]); }
    return true;
  });
};

ACTIONS.actSubmit = function (req, u) {
  need_(u.role === 'student', 'สำหรับนักเรียน');
  var act = read_('Activities').filter(function (a) { return a.id === req.activityId && a.active !== 'FALSE'; })[0];
  need_(act, 'ไม่พบกิจกรรม');
  need_(act.closed !== 'TRUE' || redoActive_(u.username, kindOf_(act.kind)), 'กิจกรรมนี้ปิดรับส่งแล้ว');
  if (kindOf_(act.kind) === 'assembly') need_(String(req.answer || '').trim().length >= 10, 'กรุณาสรุปความรู้หน้าเสาธงอย่างน้อย 10 ตัวอักษร');
  need_(String(req.answer || '').trim() || req.image, 'กรุณาตอบคำถามหรือแนบภาพ');
  var fileId = req.image ? saveImage_(req.image, act.kind + '_' + u.username) : '';
  return lock_(function () {
    var row = read_('Submissions').filter(function (s) { return s.activityId === act.id && s.username === u.username; })[0];
    if (row) {
      need_(row.status !== 'approved', 'ครูอนุมัติแล้ว');
      row.answer = req.answer || ''; if (fileId) row.fileId = fileId; row.status = 'pending'; row.note = ''; row.ts = now_();
      update_('Submissions', [row]);
    } else {
      row = { id: uid_(), activityId: act.id, username: u.username, answer: req.answer || '', fileId: fileId, status: 'pending', points: 0, reviewedBy: '', note: '', ts: now_() };
      append_('Submissions', [row]);
    }
    return { id: row.id, status: row.status };
  });
};

/** รายการส่งงานสำหรับครูตรวจ (กรองตามกิจกรรม/สถานะ/ประเภท) */
ACTIONS.actSubs = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var acts = {};
  read_('Activities').forEach(function (a) { if (a.active !== 'FALSE') acts[a.id] = a; });
  var list = read_('Submissions').filter(function (s) {
    var a = acts[s.activityId];
    if (!a) return false;
    if (req.activityId && s.activityId !== req.activityId) return false;
    if (req.kind && kindOf_(a.kind) !== req.kind) return false;
    if (req.status && s.status !== req.status) return false;
    return true;
  }).sort(function (a, b) { return a.ts < b.ts ? -1 : 1; }).map(function (s) {
    var a = acts[s.activityId];
    return { id: s.id, activityId: s.activityId, title: a.title, question: a.question, maxPoints: num_(a.points), username: s.username, answer: s.answer, fileId: s.fileId, status: s.status, points: num_(s.points), note: s.note, ts: s.ts };
  });
  var out = { subs: list };
  if (req.activityId) {
    var sent = {}; read_('Submissions').forEach(function (s) { if (s.activityId === req.activityId) sent[s.username] = 1; });
    out.missing = students_().filter(function (s) { return !sent[s.username]; }).map(function (s) { return s.username; });
    out.activity = acts[req.activityId] ? cleanAct_(acts[req.activityId]) : null;
  }
  return out;
};

/** อนุมัติ/ไม่อนุมัติหลายรายการพร้อมกัน: items = [{id, status: approved|rejected, note}] */
ACTIONS.actReview = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var acts = {};
  read_('Activities').forEach(function (a) { acts[a.id] = a; });
  return lock_(function () {
    var map = {};
    read_('Submissions').forEach(function (s) { map[s.id] = s; });
    var upd = [];
    (req.items || []).forEach(function (it) {
      var s = map[it.id];
      if (!s) return;
      s.status = it.status === 'approved' ? 'approved' : it.status === 'pending' ? 'pending' : 'rejected';
      s.points = s.status === 'approved' ? (it.points !== undefined ? num_(it.points) : num_((acts[s.activityId] || {}).points)) : 0;
      s.note = it.note || ''; s.reviewedBy = u.username;
      upd.push(s);
    });
    if (upd.length) update_('Submissions', upd);
    return { saved: upd.length };
  });
};

/** ทวงงานผ่าน LINE OA: ส่งการ์ดพร้อมรายชื่อคนที่ยังไม่ส่ง (เลขที่ + ชื่อจริง) */
ACTIONS.actRemind = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var act = read_('Activities').filter(function (a) { return a.id === req.activityId; })[0];
  need_(act, 'ไม่พบกิจกรรม');
  var sent = {};
  read_('Submissions').forEach(function (s) { if (s.activityId === act.id && s.status !== 'rejected') sent[s.username] = 1; });
  var missing = students_().filter(function (s) { return !sent[s.username]; });
  need_(missing.length, 'ทุกคนส่งงานแล้ว 🎉');
  lineRemindCard_(act, missing);
  return { count: missing.length };
};

/* ---------- คะแนนและเกรด ---------- */

var PARTS = ['saving', 'duty', 'assembly', 'act', 'special'];
var PART_TH = { saving: 'ออมเงิน', duty: 'ทำเวร', assembly: 'เข้าแถว', act: 'กิจกรรม', special: 'กิจกรรมพิเศษ' };

function gradeScale_() {
  var sc = [];
  try { sc = JSON.parse(settings_().gradeScale); } catch (e) { sc = JSON.parse(DEFAULT_SETTINGS.gradeScale); }
  return sc.sort(function (a, b) { return b[0] - a[0]; });
}
function gradeOf_(pct, scale) {
  for (var i = 0; i < scale.length; i++) if (pct + 1e-9 >= scale[i][0]) return String(scale[i][1]);
  return '0';
}

/**
 * คำนวณคะแนนสะสมช่วงวันที่ (from, to] ของนักเรียน
 * ส่วนที่ยังไม่มีข้อมูลในช่วงนั้น (เช่น ยังไม่เคยเก็บออม) จะไม่นำมาคิด แล้วเฉลี่ยจากส่วนที่มี
 */
function scoreCalc_(from, to, onlyUser) {
  var st = settings_();
  var W = { saving: num_(st.w_saving), duty: num_(st.w_duty), act: num_(st.w_act), special: num_(st.w_special), assembly: num_(st.w_assembly) };
  var wfull = W.saving + W.duty + W.act + W.special + W.assembly || 1;
  var scale = gradeScale_();

  var sv = savingTotals_(savingData_(), from, to);
  var dutyClean = {}, dutySent = {}, dutyAny = false, dutyRows = read_('Duty');
  dutyRows.forEach(function (r) {
    if (!inRange_(r.date, from, to)) return;
    dutyAny = true;
    if (r.fileId) dutySent[r.username] = (dutySent[r.username] || 0) + 1;
    if (r.status === 'clean') dutyClean[r.username] = (dutyClean[r.username] || 0) + 1;
  });
  var acts = {}, T = { normal: { n: 0, pts: 0 }, special: { n: 0, pts: 0 }, assembly: { n: 0, pts: 0 } };
  read_('Activities').forEach(function (a) {
    if (a.active === 'FALSE' || !inRange_(String(a.date || a.ts).slice(0, 10), from, to)) return;
    acts[a.id] = a;
    var t = T[kindOf_(a.kind)]; t.n++; t.pts += num_(a.points);
  });
  var E = {};
  read_('Submissions').forEach(function (s) {
    var a = acts[s.activityId];
    if (!a) return;
    var e = E[s.username] = E[s.username] || { normal: { sent: 0, ok: 0, pts: 0 }, special: { sent: 0, ok: 0, pts: 0 }, assembly: { sent: 0, ok: 0, pts: 0 } };
    var x = e[kindOf_(a.kind)];
    if (s.status !== 'rejected') x.sent++;
    if (s.status === 'approved') { x.ok++; x.pts += num_(s.points); }
  });
  // เต็มของแต่ละส่วน = คนที่ทำได้มากที่สุดในห้อง (ในช่วงวันที่นี้)
  var studsAll = students_(), M = { duty: 0, act: 0, special: 0, assembly: 0 };
  var dutyDays = dutyDays_(dutyRows, studsAll, from, to); // เต็มของเวร = จำนวนครั้งที่ถึงเวรของแต่ละคน
  studsAll.forEach(function (s) {
    var e = E[s.username];
    M.duty = Math.max(M.duty, dutyClean[s.username] || 0);
    if (e) { M.act = Math.max(M.act, e.normal.pts); M.special = Math.max(M.special, e.special.pts); M.assembly = Math.max(M.assembly, e.assembly.pts); }
  });
  var anyDays = studsAll.some(function (s) { return dutyDays[s.username] > 0; });
  var active = { saving: sv.top > 0, duty: anyDays, act: M.act > 0, special: M.special > 0, assembly: M.assembly > 0 };
  var wsum = 0;
  PARTS.forEach(function (k) { if (active[k]) wsum += W[k]; });

  var studs = studsAll;
  if (onlyUser) studs = studs.filter(function (s) { return s.username === onlyUser; });
  var Z = { sent: 0, ok: 0, pts: 0 };
  var rows = studs.map(function (s) {
    var e = E[s.username] || { normal: Z, special: Z, assembly: Z }, cash = r2_(sv.tot[s.username] || 0);
    var raw = {
      saving: sv.top ? Math.min(1, cash / sv.top) : 0,
      // ยังไม่เคยถึงเวรในช่วงนี้ = ไม่ได้พลาดอะไร ได้เต็ม
      duty: dutyDays[s.username] ? Math.min(1, (dutyClean[s.username] || 0) / dutyDays[s.username]) : 1,
      act: M.act ? Math.min(1, e.normal.pts / M.act) : 0,
      special: M.special ? Math.min(1, e.special.pts / M.special) : 0,
      assembly: M.assembly ? Math.min(1, e.assembly.pts / M.assembly) : 0
    };
    var out = { no: s.no, username: s.username, firstName: s.firstName, nickname: s.nickname }, total = 0;
    PARTS.forEach(function (k) { out[k] = active[k] ? rInt_(raw[k] * W[k]) : 0; total += out[k]; });
    out.raw = raw;
    out.total = total;
    out.pct = wsum ? r2_(total / wsum * 100) : 0;
    out.grade = gradeOf_(out.pct, scale);
    out.detail = {
      savingCash: cash, savingTop: sv.top, savingDays: sv.days,
      dutySent: dutySent[s.username] || 0, dutyClean: dutyClean[s.username] || 0, dutyDays: dutyDays[s.username] || 0,
      actSent: e.normal.sent, actOk: e.normal.ok, actEarned: e.normal.pts,
      specialSent: e.special.sent, specialOk: e.special.ok, specialEarned: e.special.pts,
      assemblySent: e.assembly.sent, assemblyOk: e.assembly.ok, assemblyEarned: e.assembly.pts
    };
    return out;
  });
  return { weights: W, wfull: wfull, wsum: wsum, active: active, from: from || '', to: to || '',
    targets: { duty: M.duty, special: M.special, act: M.act, assembly: M.assembly, actN: T.normal.n, specialN: T.special.n, assemblyN: T.assembly.n, savingDays: sv.days, savingTop: sv.top },
    scale: scale, rows: rows, at: now_() };
}

/** คะแนนสะสมปัจจุบัน (นับหลังวันที่ล็อก ถ้ามี) */
ACTIONS.scoreCompute = function (req, u) {
  var from = req.all ? '' : (settings_().scoreSince || '');
  return scoreCalc_(from, '', isTeacher_(u) ? '' : u.username);
};

/** ภาพรวมห้องสำหรับครู: คะแนนทุกคนทุกส่วน + เส้นเวลารายวัน */
ACTIONS.classOverview = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var since = settings_().scoreSince || '', from = req.all ? '' : since;
  var R = scoreCalc_(from, '', '');
  var nDays = Math.min(60, Math.max(7, num_(req.days) || 30));
  var start = Utilities.formatDate(new Date(Date.now() - nDays * 864e5), CFG.TZ, 'yyyy-MM-dd');
  var day = {}, key = function (d) { return day[d] = day[d] || { date: d, saving: 0, savers: 0, dutyOk: 0, dutySent: 0, sent: 0, ok: 0 }; };
  for (var i = nDays - 1; i >= 0; i--) key(Utilities.formatDate(new Date(Date.now() - i * 864e5), CFG.TZ, 'yyyy-MM-dd'));
  var sd = savingData_();
  sd.days.forEach(function (d) {
    if (!day[d.date]) return;
    var recs = sd.recs[d.id] || {};
    Object.keys(recs).forEach(function (k) { var c = num_(recs[k].cash); if (c > 0) { day[d.date].saving += c; day[d.date].savers++; } });
  });
  read_('Duty').forEach(function (r) { if (!day[r.date]) return; if (r.fileId) day[r.date].dutySent++; if (r.status === 'clean') day[r.date].dutyOk++; });
  read_('Submissions').forEach(function (x) {
    var d = String(x.ts).slice(0, 10); if (!day[d]) return;
    if (x.status !== 'rejected') day[d].sent++;
    if (x.status === 'approved') day[d].ok++;
  });
  var timeline = Object.keys(day).sort().map(function (k) { return day[k]; });
  return { calc: R, since: since, all: !!req.all, start: start, timeline: timeline, students: R.rows.length };
};

/* ---------- รอบคะแนน: เก็บ 40 / สอบกลางภาค 10 / เก็บ 50 ---------- */

function roundsCfg_() {
  try { var r = JSON.parse(settings_().rounds); if (r && r.length) return r; } catch (e) {}
  return JSON.parse(DEFAULT_SETTINGS.rounds);
}
function roundMeta_() { try { return JSON.parse(settings_().roundMeta || '{}') || {}; } catch (e) { return {}; } }
function roundOf_(key) { var c = roundsCfg_().filter(function (x) { return x.key === key; })[0]; need_(c, 'ไม่พบรอบคะแนน'); return c; }

ACTIONS.roundsGet = function (req, u) {
  var cfg = roundsCfg_(), scale = gradeScale_(), map = {}, maxSum = 0;
  cfg.forEach(function (c) { maxSum += num_(c.max); });
  read_('RoundScores').forEach(function (r) {
    var p = {}; try { p = JSON.parse(r.parts || '{}'); } catch (e) {}
    if (p.p) Object.keys(p.p).forEach(function (k) { p.p[k] = rInt_(p.p[k]); });
    (map[r.username] = map[r.username] || {})[r.round] = { score: rInt_(num_(r.score)), parts: p.p || null, pmax: p.m || null, detail: p.d || null };
  });
  // คะแนนเต็มแต่ละส่วน + ค่าสูงสุดของห้องในแต่ละประเภท (ต่อรอบ)
  var meta = roundMeta_(), W = {}, st = settings_(), info = {};
  PARTS.forEach(function (k) { W[k] = num_(st['w_' + k]); });
  var TOPK = { saving: 'savingCash', duty: 'dutyClean', assembly: 'assemblyEarned', act: 'actEarned', special: 'specialEarned' };
  cfg.forEach(function (c) {
    if (c.type !== 'calc') return;
    var top = {}, pm = null, any = false;
    Object.keys(map).forEach(function (un) {
      var x = map[un][c.key]; if (!x) return; any = true;
      if (x.pmax && !pm) pm = x.pmax;
      if (x.detail) PARTS.forEach(function (k) { top[k] = Math.max(top[k] || 0, num_(x.detail[TOPK[k]])); });
    });
    if (!any) return;
    if (!pm) { var act = (meta[c.key] || {}).active || {}, wa = {}; PARTS.forEach(function (k) { if (act[k]) wa[k] = W[k]; }); pm = splitInt_(num_(c.max), wa); }
    info[c.key] = { pmax: pm, top: top };
  });
  var studs = students_();
  if (!isTeacher_(u)) studs = studs.filter(function (s) { return s.username === u.username; });
  var rows = studs.map(function (s) {
    var m = map[s.username] || {}, total = 0, filled = 0;
    Object.keys(m).forEach(function (k) { if (info[k]) m[k].pmax = info[k].pmax; });
    cfg.forEach(function (c) { if (m[c.key]) { total += m[c.key].score; filled++; } });
    total = rInt_(total);
    return { no: s.no, username: s.username, firstName: s.firstName, nickname: s.nickname, rounds: m, total: total,
      complete: filled === cfg.length, grade: filled ? gradeOf_(maxSum ? total / maxSum * 100 : 0, scale) : '' };
  });
  return { rounds: cfg, meta: meta, info: info, since: st.scoreSince || '', maxSum: maxSum, scale: scale, rows: rows };
};

/** คำนวณรอบคะแนนเก็บ: เฉลี่ยคะแนนสะสมช่วง (from, to] ให้เต็มตามคะแนนของรอบ แล้วบันทึก */
ACTIONS.roundCalc = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var c = roundOf_(req.round), max = num_(c.max);
  need_(c.type === 'calc', 'รอบนี้ครูกรอกคะแนนเอง');
  var from = String(req.from || ''), to = String(req.to || today_());
  need_(!from || from < to, 'วันที่เริ่มต้องก่อนวันที่สิ้นสุด');
  var R = scoreCalc_(from, to, '');
  need_(R.wsum > 0, 'ยังไม่มีข้อมูลคะแนนในช่วงวันที่นี้');
  var ts = now_(), wAct = {};
  PARTS.forEach(function (k) { if (R.active[k]) wAct[k] = R.weights[k]; });
  var pm = splitInt_(max, wAct); // คะแนนเต็มแต่ละส่วนในรอบนี้ (จำนวนเต็ม รวม = max)
  var rows = R.rows.map(function (r) {
    var parts = {}, score = 0;
    PARTS.forEach(function (k) { if (R.active[k]) { parts[k] = rInt_(r.raw[k] * pm[k]); score += parts[k]; } });
    return { round: c.key, username: r.username, score: score, parts: JSON.stringify({ p: parts, d: r.detail, m: pm }), by: u.username, ts: ts };
  });
  return lock_(function () {
    remove_('RoundScores', read_('RoundScores').filter(function (x) { return x.round === c.key; }));
    append_('RoundScores', rows);
    var meta = roundMeta_();
    meta[c.key] = { from: from, to: to, at: ts, by: u.username, lock: !!req.lock, active: R.active };
    var set = { roundMeta: JSON.stringify(meta) };
    if (req.lock) set.scoreSince = to;
    setSettings_(set);
    return { saved: rows.length, since: req.lock ? to : settings_().scoreSince };
  });
};

/** กรอกคะแนนเอง (เช่น สอบกลางภาค): scores = [{username, score}] */
ACTIONS.roundManual = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var c = roundOf_(req.round), max = num_(c.max), ts = now_();
  var list = (req.scores || []).filter(function (x) { return x.score !== '' && x.score !== null && x.score !== undefined; });
  list.forEach(function (x) { var v = num_(x.score); need_(v >= 0 && v <= max, 'คะแนนต้องอยู่ระหว่าง 0–' + max); });
  return lock_(function () {
    var keep = {};
    (req.scores || []).forEach(function (x) { keep[x.username] = 1; });
    remove_('RoundScores', read_('RoundScores').filter(function (x) { return x.round === c.key && keep[x.username]; }));
    append_('RoundScores', list.map(function (x) { return { round: c.key, username: x.username, score: rInt_(num_(x.score)), parts: '', by: u.username, ts: ts }; }));
    var meta = roundMeta_();
    meta[c.key] = { at: ts, by: u.username };
    setSettings_({ roundMeta: JSON.stringify(meta) });
    return { saved: list.length };
  });
};

ACTIONS.roundClear = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var c = roundOf_(req.round);
  return lock_(function () {
    remove_('RoundScores', read_('RoundScores').filter(function (x) { return x.round === c.key; }));
    var meta = roundMeta_(); delete meta[c.key];
    setSettings_({ roundMeta: JSON.stringify(meta) });
    return true;
  });
};

/** ล็อก/ปลดล็อกคะแนน: ต่อไปนับเฉพาะข้อมูลหลังวันที่ since ('' = นับทั้งหมด) */
ACTIONS.scoreLock = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var d = String(req.since || '');
  need_(!d || /^\d{4}-\d{2}-\d{2}$/.test(d), 'วันที่ไม่ถูกต้อง');
  setSettings_({ scoreSince: d });
  return { since: d };
};

/* ---------- ประกาศคะแนนเข้า LINE (การ์ดอ่านง่าย: ใครได้เท่าไร เพราะส่วนใด) ---------- */

function shortName_(s) { return String(s.nickname || String(s.firstName || '').replace(/^(เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นางสาว|น\.ส\.|นาย|นาง)\s*/, '').split(' ')[0] || s.username); }
function fx_(n) { return String(r2_(n)); }
var PART_SHORT = { saving: 'ออม', duty: 'เวร', assembly: 'แถว', act: 'กิจกรรม', special: 'พิเศษ' };

ACTIONS.scoreAnnounce = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var mode = String(req.mode || 'current'), title, maxLabel, items;
  if (mode === 'current') {
    var R = scoreCalc_(settings_().scoreSince || '', '', '');
    need_(R.wsum > 0, 'ยังไม่มีข้อมูลคะแนน');
    title = 'คะแนนสะสมตอนนี้';
    items = R.rows.map(function (r) {
      var why = PARTS.filter(function (k) { return R.active[k]; }).map(function (k) { return PART_SHORT[k] + ' ' + fx_(r[k]); }).join(' · ');
      return { s: r, score: fx_(r.total) + '/' + fx_(R.wsum), why: why };
    });
    maxLabel = (R.from ? 'นับหลังวันที่ ' + thDate_(R.from) + ' · ' : '') + 'ส่วนที่ได้คะแนน: ' + PARTS.filter(function (k) { return R.active[k]; }).map(function (k) { return PART_TH[k] + ' ' + R.weights[k]; }).join(', ');
  } else {
    var G = ACTIONS.roundsGet({}, u);
    if (mode === 'total') {
      title = 'สรุปคะแนนรวมและเกรด';
      maxLabel = G.rounds.map(function (c) { return c.name + ' ' + c.max; }).join(' + ') + ' = ' + G.maxSum;
      items = G.rows.map(function (r) {
        var why = G.rounds.map(function (c) { var x = r.rounds[c.key]; return (c.type === 'manual' ? 'สอบ' : c.name.replace('คะแนนเก็บ', 'เก็บ')) + ' ' + (x ? fx_(x.score) : '-'); }).join(' · ');
        return { s: r, score: fx_(r.total) + '/' + G.maxSum, why: (r.complete ? '🎓 เกรด ' + r.grade + ' · ' : '') + why };
      });
    } else {
      var c = roundOf_(mode);
      need_(G.meta[c.key], 'รอบนี้ยังไม่ได้บันทึกคะแนน');
      title = 'ประกาศ' + c.name;
      maxLabel = 'เต็ม ' + c.max + ' คะแนน' + (c.type === 'calc' && G.meta[c.key].to ? ' · นับข้อมูลถึง ' + thDate_(G.meta[c.key].to) : '');
      items = G.rows.map(function (r) {
        var x = r.rounds[c.key];
        var why = x && x.parts ? PARTS.filter(function (k) { return x.parts[k] !== undefined; }).map(function (k) { return PART_SHORT[k] + ' ' + fx_(x.parts[k]); }).join(' · ') : '';
        return { s: r, score: (x ? fx_(x.score) : '-') + '/' + c.max, why: why };
      });
    }
  }
  need_(items.length, 'ยังไม่มีรายชื่อนักเรียน');
  var th = CARD_THEME.score, per = 10, pages = Math.ceil(items.length / per), bubbles = [];
  for (var p = 0; p < pages && p < 12; p++) {
    var rows = [];
    items.slice(p * per, p * per + per).forEach(function (it, i) {
      if (i) rows.push({ type: 'separator', margin: 'sm', color: '#E3EEF0' });
      rows.push({ type: 'box', layout: 'horizontal', margin: 'sm', contents: [
        { type: 'text', text: (it.s.no ? it.s.no + '. ' : '') + shortName_(it.s), size: 'sm', color: '#1F2D3D', weight: 'bold', flex: 5, wrap: true },
        { type: 'text', text: it.score, size: 'sm', color: th.accent, weight: 'bold', align: 'end', flex: 4, wrap: true }] });
      if (it.why) rows.push({ type: 'text', text: it.why, size: 'xxs', color: '#6B7A89', wrap: true });
    });
    var card = flexCard_('score', title + (pages > 1 ? ' (' + (p + 1) + '/' + pages + ')' : ''), maxLabel, [infoBox_(th, rows)], 'ดูคะแนนของฉัน', 'score');
    bubbles.push(card.contents);
  }
  linePush_([{ type: 'flex', altText: '📊 ' + title, contents: bubbles.length === 1 ? bubbles[0] : { type: 'carousel', contents: bubbles } }]);
  return { sent: items.length };
};

/* ---------- แดชบอร์ด ---------- */

ACTIONS.dashboard = function (req, u) {
  var today = today_();
  if (isTeacher_(u)) {
    var acts = {};
    read_('Activities').forEach(function (a) { if (a.active !== 'FALSE') acts[a.id] = a; });
    var pend = { normal: 0, special: 0, assembly: 0 };
    read_('Submissions').forEach(function (s) { var a = acts[s.activityId]; if (a && s.status === 'pending') pend[kindOf_(a.kind)]++; });
    var dutyPending = 0, dutyToday = 0, dutyPendingDays = {};
    read_('Duty').forEach(function (r) {
      if (r.date === today) dutyToday++;
      if (r.status === 'pending') { dutyPending++; dutyPendingDays[r.date] = 1; } // นับทุกวันที่ครูยังไม่ได้ตรวจ
    });
    var savedToday = read_('SavingDays').some(function (d) { return d.date === today; });
    var helpNew = read_('Help').filter(function (h) { return h.status === 'new'; }).length;
    var redoNew = read_('Redo').filter(function (h) { return h.status === 'new'; }).length;
    var notesOpen = read_('Notes').filter(function (n) { return n.active !== 'FALSE' && n.closed !== 'TRUE'; }).length;
    return { role: 'teacher', helpNew: helpNew, redoNew: redoNew, notesOpen: notesOpen, pendingAct: pend.normal, pendingSpecial: pend.special, pendingAssembly: pend.assembly, dutyPending: dutyPending, dutyPendingDays: Object.keys(dutyPendingDays).length, dutyToday: dutyToday, savedToday: savedToday, students: students_().length, today: today };
  }
  var sv = savingStatusOf_(savingData_(), u.username);
  var duty = read_('Duty').filter(function (r) { return r.username === u.username && r.date === today; })[0];
  var mySubs = {};
  read_('Submissions').forEach(function (s) { if (s.username === u.username) mySubs[s.activityId] = s.status; });
  var todo = { normal: 0, special: 0, assembly: 0 };
  read_('Activities').forEach(function (a) {
    if (a.active === 'FALSE' || a.closed === 'TRUE') return;
    var st = mySubs[a.id];
    if (!st || st === 'rejected') todo[kindOf_(a.kind)]++;
  });
  var wd = String(new Date(today + 'T12:00:00').getDay());
  var myTicks = {};
  read_('NoteTicks').forEach(function (t) { if (t.username === u.username && t.done === 'TRUE') myTicks[t.noteId] = 1; });
  var notesTodo = read_('Notes').filter(function (n) { return n.active !== 'FALSE' && n.closed !== 'TRUE' && n.tick === 'TRUE' && !myTicks[n.id]; }).length;
  var notesOpen = read_('Notes').filter(function (n) { return n.active !== 'FALSE' && n.closed !== 'TRUE'; }).length;
  return { role: 'student', notesTodo: notesTodo, notesOpen: notesOpen, savingCash: sv.cash, savingTop: sv.top, savingGap: sv.gap, dutyToday: String(u.dutyDay).split(',').indexOf(wd) >= 0, dutyStatus: duty ? duty.status : 'none', todoAct: todo.normal, todoSpecial: todo.special, todoAssembly: todo.assembly, today: today };
};

/* ============================== โน้ตครู (เก็บเอกสาร / เก็บค่า) ============================== */

function cleanNote_(n) { return { id: n.id, title: n.title, detail: n.detail, notifyMsg: n.notifyMsg, remindMsg: n.remindMsg, tick: n.tick === 'TRUE', fieldLabel: n.fieldLabel, closed: n.closed === 'TRUE', createdBy: n.createdBy, ts: n.ts }; }
function noteRow_(id) { var n = read_('Notes').filter(function (x) { return x.id === id && x.active !== 'FALSE'; })[0]; need_(n, 'ไม่พบโน้ต'); return n; }

ACTIONS.notesList = function (req, u) {
  var notes = read_('Notes').filter(function (n) { return n.active !== 'FALSE'; }).sort(function (a, b) { return a.ts < b.ts ? 1 : -1; });
  var ticks = read_('NoteTicks');
  if (isTeacher_(u)) {
    var total = students_().length, cnt = {};
    ticks.forEach(function (t) { if (t.done === 'TRUE') cnt[t.noteId] = (cnt[t.noteId] || 0) + 1; });
    return notes.map(function (n) { var o = cleanNote_(n); o.done = cnt[n.id] || 0; o.students = total; return o; });
  }
  var mine = {};
  ticks.forEach(function (t) { if (t.username === u.username) mine[t.noteId] = t; });
  return notes.map(function (n) { var o = cleanNote_(n), t = mine[n.id]; o.myDone = !!(t && t.done === 'TRUE'); o.myValue = t ? t.value : ''; return o; });
};

ACTIONS.noteSave = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var d = req.note || {};
  need_(String(d.title || '').trim(), 'กรอกหัวข้อโน้ต');
  var res = lock_(function () {
    if (d.id) {
      var row = noteRow_(d.id);
      ['title', 'detail', 'notifyMsg', 'remindMsg', 'fieldLabel'].forEach(function (k) { if (d[k] !== undefined) row[k] = d[k]; });
      if (d.tick !== undefined) row.tick = d.tick ? 'TRUE' : 'FALSE';
      update_('Notes', [row]);
      return row;
    }
    var o = { id: uid_(), title: d.title, detail: d.detail || '', notifyMsg: d.notifyMsg || '', remindMsg: d.remindMsg || '', tick: d.tick ? 'TRUE' : 'FALSE',
      fieldLabel: d.tick ? (d.fieldLabel || '') : '', closed: 'FALSE', createdBy: u.username, ts: now_(), active: 'TRUE' };
    append_('Notes', [o]);
    return o;
  });
  var line = null;
  if (!d.id && d.notify) line = lineSafe_(function () { lineNoteCard_(res); });
  return { note: cleanNote_(res), line: line };
};

ACTIONS.noteClose = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  return lock_(function () { var n = noteRow_(req.id); n.closed = req.closed ? 'TRUE' : 'FALSE'; update_('Notes', [n]); return true; });
};

ACTIONS.noteDelete = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  return lock_(function () { var n = noteRow_(req.id); n.active = 'FALSE'; update_('Notes', [n]); return true; });
};

/** รายชื่อนักเรียนพร้อมสถานะติ๊กของโน้ต */
ACTIONS.noteTicks = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var n = noteRow_(req.id), map = {};
  read_('NoteTicks').forEach(function (t) { if (t.noteId === n.id) map[t.username] = t; });
  return { note: cleanNote_(n), rows: students_().map(function (s) { var t = map[s.username]; return { username: s.username, done: !!(t && t.done === 'TRUE'), value: t ? t.value : '' }; }) };
};

/** บันทึกการติ๊กทีละหลายคน: items = [{username, done, value}] */
ACTIONS.noteTickSave = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var n = noteRow_(req.id);
  return lock_(function () {
    var map = {}, add = [], upd = [], ts = now_();
    read_('NoteTicks').forEach(function (t) { if (t.noteId === n.id) map[t.username] = t; });
    (req.items || []).forEach(function (it) {
      var done = it.done ? 'TRUE' : 'FALSE', val = String(it.value || ''), t = map[it.username];
      if (t) { if (t.done === done && t.value === val) return; t.done = done; t.value = val; t.by = u.username; t.ts = ts; upd.push(t); }
      else if (it.done || val) add.push({ noteId: n.id, username: it.username, done: done, value: val, by: u.username, ts: ts });
    });
    if (upd.length) update_('NoteTicks', upd);
    append_('NoteTicks', add);
    return { saved: add.length + upd.length };
  });
};

ACTIONS.noteNotify = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  lineNoteCard_(noteRow_(req.id));
  return true;
};

ACTIONS.noteRemind = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var n = noteRow_(req.id), missing = [];
  if (n.tick === 'TRUE') {
    var done = {};
    read_('NoteTicks').forEach(function (t) { if (t.noteId === n.id && t.done === 'TRUE') done[t.username] = 1; });
    missing = students_().filter(function (s) { return !done[s.username]; });
    need_(missing.length, 'ทุกคนถูกติ๊กครบแล้ว 🎉');
  }
  lineNoteRemindCard_(n, missing);
  return { count: missing.length };
};

function lineNoteCard_(n) {
  var th = CARD_THEME.new;
  var rows = [{ type: 'text', text: '📝 ' + n.title, wrap: true, weight: 'bold', size: 'md', color: '#1F2D3D' }];
  if (n.detail) rows.push({ type: 'text', text: n.detail, wrap: true, size: 'sm', color: '#3B4A59' });
  linePush_([flexCard_('new', n.notifyMsg || ('ประกาศจากครู: ' + n.title), '', [infoBox_(th, rows)], 'ดูรายละเอียด', 'notes')]);
}

function lineNoteRemindCard_(n, missing) {
  var th = CARD_THEME.remind;
  var rows = [{ type: 'text', text: '📝 ' + n.title, wrap: true, weight: 'bold', size: 'md', color: '#1F2D3D' }];
  if (missing.length) {
    rows.push({ type: 'text', text: 'ยังไม่ส่ง ' + missing.length + ' คน', size: 'xs', color: '#E11D48', weight: 'bold' });
    rows.push({ type: 'separator', margin: 'sm', color: '#F3D9C6' });
    missing.forEach(function (s) {
      rows.push({ type: 'box', layout: 'horizontal', spacing: 'sm', contents: [
        { type: 'text', text: String(s.no || '-'), size: 'sm', color: th.accent, weight: 'bold', flex: 0 },
        { type: 'text', text: s.firstName, size: 'sm', color: '#1F2D3D', wrap: true, flex: 1 }] });
    });
  } else if (n.detail) rows.push({ type: 'text', text: n.detail, wrap: true, size: 'sm', color: '#3B4A59' });
  linePush_([flexCard_('remind', n.remindMsg || ('อย่าลืม' + n.title + 'นะ 🔔'), '', [infoBox_(th, rows)], 'ดูรายละเอียด', 'notes')]);
}

/* ============================== ต้องการครู + สภาพอากาศใจ ============================== */

var MOODS = { sunny: '☀️ แจ่มใส', fair: '🌤️ สดใส', cloudy: '⛅ เฉย ๆ', gloomy: '🌥️ หม่น ๆ', rain: '🌧️ มืดมน', storm: '⛈️ พายุเข้า' };
var MOOD_ALERT = { gloomy: 1, rain: 1, storm: 1 };

function teacherCode_() {
  var p = PropertiesService.getScriptProperties(), c = p.getProperty('TEACHER_CODE');
  if (!c) { c = String(Math.floor(100000 + Math.random() * 900000)); p.setProperty('TEACHER_CODE', c); }
  return c;
}
function teacherLine_() { return (PropertiesService.getScriptProperties().getProperty('TEACHER_LINE') || '').split(',').filter(String); }
function setTeacherLine_(a) { PropertiesService.getScriptProperties().setProperty('TEACHER_LINE', a.slice(0, 10).join(',')); }

/** นักเรียนส่งสภาพอากาศใจ / ขอพบครู (ไม่ใช่แชท ครูติดต่อนักเรียนเอง) */
ACTIONS.helpSend = function (req, u) {
  need_(u.role === 'student', 'สำหรับนักเรียน');
  need_(MOODS[req.mood], 'เลือกสภาพอากาศของใจวันนี้ก่อนนะ');
  var msg = String(req.message || '').trim().slice(0, 500), want = !!req.want;
  var o = { id: uid_(), username: u.username, mood: req.mood, message: msg, want: want ? 'TRUE' : 'FALSE', status: 'new', handledBy: '', note: '', ts: now_() };
  if (!want && !MOOD_ALERT[req.mood] && !msg) o.status = 'seen'; // แค่บันทึกอารมณ์ดี ๆ ไม่ต้องแจ้ง
  lock_(function () { append_('Help', [o]); });
  var alerted = false;
  if (o.status === 'new') {
    var ids = teacherLine_();
    if (ids.length && settings_().lineToken) {
      try { lineHelpCard_(o, u, ids); alerted = true; } catch (e) {}
    }
  }
  return { ok: true, alerted: alerted, status: o.status };
};

ACTIONS.helpMine = function (req, u) {
  return read_('Help').filter(function (h) { return h.username === u.username; }).sort(function (a, b) { return a.ts < b.ts ? 1 : -1; }).slice(0, 10)
    .map(function (h) { return { mood: h.mood, message: h.message, want: h.want === 'TRUE', status: h.status, ts: h.ts }; });
};

ACTIONS.helpList = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var rows = read_('Help').sort(function (a, b) { return a.ts < b.ts ? 1 : -1; });
  if (req.filter === 'new') rows = rows.filter(function (h) { return h.status === 'new'; });
  return rows.slice(0, 200).map(function (h) { return { id: h.id, username: h.username, mood: h.mood, message: h.message, want: h.want === 'TRUE', status: h.status, handledBy: h.handledBy, note: h.note, ts: h.ts }; });
};

ACTIONS.helpUpdate = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  return lock_(function () {
    var h = read_('Help').filter(function (x) { return x.id === req.id; })[0];
    need_(h, 'ไม่พบรายการ');
    if (req.status) h.status = req.status;
    if (req.note !== undefined) h.note = req.note;
    h.handledBy = u.username; update_('Help', [h]);
    return true;
  });
};

/* ---------- ขอส่งงานเพิ่ม / แก้ไข (นักเรียนขอ → ครูอนุมัติ → เปิดให้ส่งได้กี่วัน) ---------- */
var REDO_PART = { duty: 'ทำเวร', assembly: 'เข้าแถว', normal: 'กิจกรรม', special: 'กิจกรรมพิเศษ' };
function redoActive_(username, part) {
  var t = today_();
  return read_('Redo').filter(function (r) { return r.username === username && r.part === part && r.status === 'approved' && r.until >= t; })[0] || null;
}
ACTIONS.redoSend = function (req, u) {
  need_(u.role === 'student', 'สำหรับนักเรียน');
  need_(REDO_PART[req.part], 'ไม่รู้จักส่วนนี้');
  var open = read_('Redo').filter(function (r) { return r.username === u.username && r.part === req.part && (r.status === 'new' || (r.status === 'approved' && r.until >= today_())); })[0];
  need_(!open, open && open.status === 'new' ? 'ส่งคำขอไปแล้ว รอครูอนุมัตินะ' : 'ครูเปิดให้ส่งอยู่แล้ว ไปส่งงานได้เลย');
  var o = { id: uid_(), username: u.username, part: req.part, message: String(req.message || '').trim().slice(0, 300), status: 'new', until: '', handledBy: '', note: '', ts: now_() };
  lock_(function () { append_('Redo', [o]); });
  var ids = teacherLine_(), alerted = false;
  if (ids.length && settings_().lineToken) { try { lineRedoCard_(o, u, ids); alerted = true; } catch (e) {} }
  return { ok: true, alerted: alerted };
};
ACTIONS.redoMine = function (req, u) {
  var t = today_();
  return read_('Redo').filter(function (r) { return r.username === u.username; }).sort(function (a, b) { return a.ts < b.ts ? 1 : -1; }).slice(0, 20)
    .map(function (r) { return { id: r.id, part: r.part, message: r.message, status: r.status === 'approved' && r.until < t ? 'expired' : r.status, until: r.until, note: r.note, ts: r.ts }; });
};
ACTIONS.redoList = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var t = today_();
  return read_('Redo').sort(function (a, b) { return a.ts < b.ts ? 1 : -1; }).slice(0, 200)
    .map(function (r) { return { id: r.id, username: r.username, part: r.part, message: r.message, status: r.status === 'approved' && r.until < t ? 'expired' : r.status, until: r.until, handledBy: r.handledBy, note: r.note, ts: r.ts }; });
};
ACTIONS.redoDecide = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  return lock_(function () {
    var r = read_('Redo').filter(function (x) { return x.id === req.id; })[0];
    need_(r, 'ไม่พบคำขอ');
    if (req.approve) {
      var days = Math.min(30, Math.max(1, num_(req.days) || 3));
      r.status = 'approved'; r.until = Utilities.formatDate(new Date(Date.now() + (days - 1) * 864e5), CFG.TZ, 'yyyy-MM-dd');
    } else { r.status = 'rejected'; r.until = ''; }
    r.note = String(req.note || '').slice(0, 200); r.handledBy = u.username; update_('Redo', [r]);
    return { status: r.status, until: r.until };
  });
};
function lineRedoCard_(o, s, ids) {
  var th = CARD_THEME.help;
  var rows = [{ type: 'text', text: 'เลขที่ ' + (s.no || '-') + '  ' + s.firstName + (s.nickname ? ' (' + s.nickname + ')' : ''), weight: 'bold', size: 'md', color: '#1F2D3D', wrap: true },
    { type: 'text', text: 'ขอส่งเพิ่ม: ' + REDO_PART[o.part], size: 'sm', color: '#0E7490', weight: 'bold' }];
  if (o.message) rows.push({ type: 'text', text: '💬 ' + o.message, size: 'sm', color: '#3B4A59', wrap: true });
  rows.push({ type: 'text', text: '🕒 ' + o.ts.slice(11, 16) + ' น.  ' + thDate_(o.ts.slice(0, 10)), size: 'xs', color: '#8A94A3' });
  var card = flexCard_('help', '📝 นักเรียนขอส่งงานเพิ่ม', 'กดเปิดแอปเพื่ออนุมัติ / ไม่อนุมัติ', [infoBox_(th, rows)], 'อนุมัติในแอป', 'redo');
  var tok = settings_().lineToken;
  ids.forEach(function (to) { lineCall_('https://api.line.me/v2/bot/message/push', { to: to, messages: [card] }, tok); });
}

ACTIONS.teacherAlertInfo = function (req, u) {
  need_(u.role === 'admin', 'เฉพาะครูแอดมิน');
  return { code: teacherCode_(), count: teacherLine_().length, ids: teacherLine_().map(function (x) { return x.slice(0, 6) + '…' + x.slice(-4); }) };
};
ACTIONS.teacherAlertReset = function (req, u) {
  need_(u.role === 'admin', 'เฉพาะครูแอดมิน');
  setTeacherLine_([]); PropertiesService.getScriptProperties().deleteProperty('TEACHER_CODE');
  return { code: teacherCode_() };
};

/** แจ้งครูแบบส่วนตัว (ไม่ส่งเข้ากลุ่มห้อง เพื่อความเป็นส่วนตัวของนักเรียน) */
function lineHelpCard_(h, s, ids) {
  var th = CARD_THEME.help;
  var rows = [{ type: 'text', text: 'เลขที่ ' + (s.no || '-') + '  ' + s.firstName + (s.nickname ? ' (' + s.nickname + ')' : ''), weight: 'bold', size: 'md', color: '#1F2D3D', wrap: true },
    { type: 'text', text: 'สภาพอากาศใจ: ' + MOODS[h.mood], size: 'sm', color: MOOD_ALERT[h.mood] ? '#E11D48' : '#3B4A59', weight: 'bold' }];
  if (h.message) rows.push({ type: 'text', text: '💬 ' + h.message, size: 'sm', color: '#3B4A59', wrap: true });
  rows.push({ type: 'text', text: '🕒 ' + h.ts.slice(11, 16) + ' น.  ' + thDate_(h.ts.slice(0, 10)), size: 'xs', color: '#8A94A3' });
  var card = flexCard_('help', h.want === 'TRUE' ? '🙋 นักเรียนต้องการพบครู' : '🌥️ สภาพอากาศใจนักเรียนไม่ค่อยดี', 'ครูติดต่อพูดคุยกับนักเรียนได้เลย', [infoBox_(th, rows)], 'เปิดดูในแอป', 'help');
  var tok = settings_().lineToken;
  ids.forEach(function (to) { lineCall_('https://api.line.me/v2/bot/message/push', { to: to, messages: [card] }, tok); });
}

/* ============================== LINE OA ============================== */

ACTIONS.lineTest = function (req, u) {
  need_(u.role === 'admin', 'เฉพาะครูแอดมิน');
  return linePush_([flexCard_('new', 'ทดสอบการแจ้งเตือน ✅', 'น้องพลเมืองดีเชื่อมต่อ LINE OA สำเร็จแล้ว', [], 'เปิดแอป')]);
};

/** ส่งรายงานเวรประจำวันเข้า LINE: วันที่ + รายชื่อเวร + สถานะ */
/** ทวงเวร: ส่งการ์ดรายชื่อเวรวันนี้ที่ยังไม่ส่งภาพ ปุ่มพาไปหน้ารายงานเวร */
ACTIONS.dutyRemind = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var date = today_(), wd = String(new Date(date + 'T12:00:00').getDay()), sent = {};
  read_('Duty').forEach(function (r) { if (r.date === date) sent[r.username] = 1; });
  var miss = students_().filter(function (s) { return String(s.dutyDay).split(',').indexOf(wd) >= 0 && !sent[s.username]; });
  need_(miss.length, 'เวรวันนี้ส่งรายงานครบแล้ว 🎉');
  var th = CARD_THEME.duty;
  var names = miss.map(function (s) {
    return { type: 'box', layout: 'horizontal', spacing: 'sm', contents: [
      { type: 'text', text: String(s.no || '-'), size: 'sm', color: th.accent, weight: 'bold', flex: 0 },
      { type: 'text', text: s.firstName, size: 'sm', color: '#1F2D3D', wrap: true, flex: 1 }] };
  });
  var box = [{ type: 'text', text: '📅 ' + thDate_(date, true), weight: 'bold', size: 'sm', color: th.accent },
    { type: 'text', text: 'ยังไม่ส่งภาพรายงานเวร ' + miss.length + ' คน', size: 'xs', color: '#E11D48', weight: 'bold' },
    { type: 'separator', margin: 'sm', color: '#E4D8F7' }].concat(names);
  linePush_([flexCard_('duty', 'อย่าลืมรายงานเวรนะ 🧹', 'ทำความสะอาดเสร็จแล้ว ถ่ายภาพส่งในแอปได้เลย', [infoBox_(th, box)], '📷 ส่งรายงานเวร', 'duty')]);
  return { count: miss.length };
};

ACTIONS.dutyNotify = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  var date = req.date || today_();
  var wd = String(new Date(date + 'T12:00:00').getDay());
  var reps = {};
  read_('Duty').forEach(function (r) { if (r.date === date) reps[r.username] = r; });
  var rows = students_().filter(function (s) { return reps[s.username] || String(s.dutyDay).split(',').indexOf(wd) >= 0; })
    .map(function (s) { return { no: s.no, firstName: s.firstName, status: reps[s.username] ? reps[s.username].status : 'none' }; });
  need_(rows.length, 'วันนี้ไม่มีรายชื่อเวร');
  lineDutyCard_(date, rows);
  return { count: rows.length };
};

function lineSafe_(fn) { try { fn(); return 'sent'; } catch (e) { return 'LINE: ' + e.message; } }

/* ---------- กลุ่ม LINE ที่ OA อยู่ (จดจำอัตโนมัติจาก Webhook) ---------- */
function lineGroups_() { return (PropertiesService.getScriptProperties().getProperty('LINE_GROUPS') || '').split(',').filter(String); }
function setLineGroups_(g) { PropertiesService.getScriptProperties().setProperty('LINE_GROUPS', g.slice(0, 10).join(',')); }

function lineCall_(url, payload, token) {
  var res = UrlFetchApp.fetch(url, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + token }, payload: JSON.stringify(payload)
  });
  return { code: res.getResponseCode(), text: res.getContentText() };
}

/**
 * ส่งการแจ้งเตือน
 *  1) ถ้าตั้ง "ส่งถึง" ไว้ → ส่งไปที่ ID นั้น (คั่นหลาย ID ด้วย , ได้)
 *  2) ถ้าเว้นว่าง และ OA อยู่ในกลุ่ม → ส่งเข้า "ทุกกลุ่ม" ที่ OA อยู่
 *  3) ถ้ายังไม่มีกลุ่มเลย → Broadcast หาเพื่อน OA ทุกคน
 */
function linePush_(messages) {
  var st = settings_();
  need_(st.lineToken, 'ยังไม่ได้ตั้งค่า LINE Channel Access Token');
  var fixed = String(st.lineTo || '').split(',').map(function (x) { return x.trim(); }).filter(String);
  var targets = fixed.length ? fixed : lineGroups_();
  if (!targets.length) {
    var r = lineCall_('https://api.line.me/v2/bot/message/broadcast', { messages: messages }, st.lineToken);
    if (r.code === 429) { lineQueue_(messages); throw new Error(LINE_QUEUED_MSG); }
    if (r.code !== 200) throw new Error('LINE ตอบกลับ ' + r.code + ': ' + r.text);
    return { mode: 'broadcast', sent: 1 };
  }
  var ok = 0, dead = [], lastErr = '', quota = false;
  targets.forEach(function (to) {
    var r = lineCall_('https://api.line.me/v2/bot/message/push', { to: to, messages: messages }, st.lineToken);
    if (r.code === 200) ok++;
    else { lastErr = r.code + ': ' + r.text; if (r.code === 429) quota = true; if (r.code === 400 || r.code === 403 || r.code === 404) dead.push(to); }
  });
  if (!fixed.length && dead.length) setLineGroups_(lineGroups_().filter(function (g) { return dead.indexOf(g) < 0; })); // ลบกลุ่มที่ OA ไม่อยู่แล้ว
  if (!ok && quota) { lineQueue_(messages); throw new Error(LINE_QUEUED_MSG); }
  if (!ok) throw new Error('ส่งเข้ากลุ่มไม่สำเร็จ (' + lastErr + ') ลองพิมพ์ข้อความในกลุ่ม 1 ครั้งแล้วส่งใหม่');
  return { mode: 'group', sent: ok };
}

/* ---------- โควตาหมด: เก็บการ์ดไว้ แล้วส่งฟรีด้วย reply เมื่อมีคนพิมพ์ในกลุ่ม ---------- */
var LINE_QUEUED_MSG = '⏳ โควตาส่ง LINE ฟรีของเดือนนี้หมดแล้ว ระบบเก็บการ์ดไว้ให้ จะส่งเข้ากลุ่มอัตโนมัติเมื่อมีคนพิมพ์ข้อความในกลุ่ม (เช่น พิมพ์ “พด”) โดยไม่เสียโควตา';
function lineQueue_(messages) { append_('LineQueue', [{ id: uid_(), json: JSON.stringify(messages), ts: now_() }]); }

/** ดึงการ์ดที่ค้างส่ง (ไม่เกิน max ข้อความ) และลบออกจากคิว · การ์ดเก่ากว่า 7 วันทิ้งไป */
function lineTakeQueue_(max) {
  var rows = read_('LineQueue');
  if (!rows.length || max <= 0) return [];
  var old = Utilities.formatDate(new Date(Date.now() - 7 * 864e5), CFG.TZ, 'yyyy-MM-dd HH:mm:ss');
  var out = [], used = [];
  rows.forEach(function (r) {
    if (r.ts < old) { used.push(r); return; }
    var m = []; try { m = JSON.parse(r.json); } catch (e) {}
    if (out.length + m.length <= max) { out = out.concat(m); used.push(r); }
  });
  if (used.length) remove_('LineQueue', used);
  return out;
}

/** ล้างการ์ดที่ค้างส่งทั้งหมด */
ACTIONS.lineQueueClear = function (req, u) {
  need_(u.role === 'admin', 'เฉพาะครูแอดมิน');
  remove_('LineQueue', read_('LineQueue'));
  return true;
};

/** ลบกลุ่มออกจากรายการ (เช่น กลุ่มทดสอบ) */
ACTIONS.lineGroupRemove = function (req, u) {
  need_(u.role === 'admin', 'เฉพาะครูแอดมิน');
  setLineGroups_(lineGroups_().filter(function (g) { return g !== req.id; }));
  return true;
};

function thDate_(s, withDay) {
  if (!s) return '';
  var m = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  var d = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  var p = String(s).split('-');
  if (p.length < 3) return s;
  var w = withDay ? 'วัน' + d[new Date(+p[0], +p[1] - 1, +p[2]).getDay()] + 'ที่ ' : '';
  return w + (+p[2]) + ' ' + m[+p[1] - 1] + ' ' + (+p[0] + 543);
}

/** ลิงก์เว็บแอป (ใช้หาภาพหัวการ์ดใน assets/line/) */
function appBase_() {
  var u = String(settings_().appUrl || CFG.APP_URL || '').trim().replace(/[?#].*$/, '').replace(/index\.html$/, '');
  if (!/^https?:\/\//.test(u)) return '';
  return /\/$/.test(u) ? u : u + '/';
}

/** ธีมการ์ดแต่ละแบบ: ภาพหัวการ์ด + สี */
var CARD_THEME = {
  remind: { img: 'assets/line/remind.jpg', bg: '#FFF6EE', accent: '#E8743B', btn: '#E8743B' },
  new:    { img: 'assets/line/new.jpg',    bg: '#EEFCF8', accent: '#0F9F8C', btn: '#14B8A6' },
  duty:   { img: 'assets/line/duty.jpg',   bg: '#F7F1FF', accent: '#7C3AED', btn: '#8B5CF6' },
  help:   { img: '',                       bg: '#FFF1F2', accent: '#E11D48', btn: '#E11D48' },
  score:  { img: '',                       bg: '#EEFCF8', accent: '#0F9F8C', btn: '#0F9F8C', head: '📊 ประกาศคะแนน · น้องพลเมืองดี' }
};

/** ลิงก์ตรงไปหน้าในแอป: go = 'act/normal/ID' | 'duty' | 'duty/2026-12-01' */
function appLink_(go) { var base = appBase_(); return base && go ? base + '?go=' + encodeURIComponent(go) : base; }

function flexCard_(theme, title, subtitle, lines, btn, go) {
  var st = settings_(), th = CARD_THEME[theme] || CARD_THEME.new, base = appBase_(), link = appLink_(go);
  var body = [
    { type: 'text', text: '🌱 น้องพลเมืองดี' + (st.roomName ? ' · ' + st.roomName : ''), size: 'xxs', color: th.accent, weight: 'bold' },
    { type: 'text', text: title, weight: 'bold', size: 'lg', wrap: true, color: '#1F2D3D', margin: 'sm' }
  ];
  if (subtitle) body.push({ type: 'text', text: subtitle, size: 'sm', wrap: true, color: '#5B6B7A' });
  lines.forEach(function (l) { body.push(l); });
  var bubble = { type: 'bubble', size: 'mega',
    body: { type: 'box', layout: 'vertical', spacing: 'sm', paddingAll: '16px', backgroundColor: th.bg, contents: body } };
  if (base && th.img) bubble.hero = { type: 'image', url: base + th.img, size: 'full', aspectRatio: '3:1', aspectMode: 'cover', action: { type: 'uri', uri: link } };
  else bubble.header = { type: 'box', layout: 'vertical', backgroundColor: th.btn, paddingAll: '12px', contents: [{ type: 'text', text: th.head || '🌱 น้องพลเมืองดี', color: '#FFFFFF', weight: 'bold' }] };
  if (base) bubble.footer = { type: 'box', layout: 'vertical', backgroundColor: th.bg, paddingTop: '0px', contents: [
    { type: 'button', style: 'primary', height: 'sm', color: th.btn, action: { type: 'uri', label: btn || 'เปิดแอป', uri: link } }
  ] };
  return { type: 'flex', altText: title + (subtitle ? ' - ' + subtitle : ''), contents: bubble };
}

function infoBox_(th, rows) {
  return { type: 'box', layout: 'vertical', margin: 'md', paddingAll: '12px', cornerRadius: '12px', backgroundColor: '#FFFFFF', spacing: 'xs', borderColor: th.accent + '55', borderWidth: '1px', contents: rows };
}

/** ประกาศกิจกรรมใหม่ (ภาพ: มีภารกิจใหม่นะ!!) */
function lineActivityCard_(a) {
  var th = CARD_THEME.new, k = kindOf_(a.kind);
  var rows = [{ type: 'text', text: k === 'special' ? '⭐ กิจกรรมพิเศษ' : k === 'assembly' ? '🚩 รายงานการเข้าแถว' : '📌 กิจกรรม', size: 'xs', color: th.accent, weight: 'bold' },
    { type: 'text', text: a.title, wrap: true, weight: 'bold', size: 'md', color: '#1F2D3D' }];
  if (a.question) rows.push({ type: 'text', text: '❓ ' + a.question, wrap: true, size: 'sm', color: '#3B4A59' });
  rows.push({ type: 'text', text: '🏅 ' + num_(a.points) + ' คะแนน' + (a.due ? '   ⏰ ส่งภายใน ' + thDate_(a.due) : ''), size: 'xs', color: '#5B6B7A', wrap: true, margin: 'sm' });
  linePush_([flexCard_('new', 'มีภารกิจใหม่นะ!!', 'ตอบคำถามและแนบภาพร่วมกิจกรรมในแอปได้เลย', [infoBox_(th, rows)], 'ไปทำภารกิจ', 'act/' + k + '/' + a.id)]);
}

/** ทวงงาน (ภาพ: อย่าลืมส่งงานกิจกรรมนะจ๊ะ!!!) */
function lineRemindCard_(a, missing) {
  var th = CARD_THEME.remind;
  var names = missing.map(function (s) {
    return { type: 'box', layout: 'horizontal', spacing: 'sm', contents: [
      { type: 'text', text: String(s.no || '-'), size: 'sm', color: th.accent, weight: 'bold', flex: 0 },
      { type: 'text', text: s.firstName, size: 'sm', color: '#1F2D3D', wrap: true, flex: 1 }] };
  });
  var rows = [{ type: 'text', text: '📌 ' + a.title, wrap: true, weight: 'bold', size: 'md', color: '#1F2D3D' },
    { type: 'text', text: 'ยังไม่ส่ง ' + missing.length + ' คน' + (a.due ? '  ·  ส่งภายใน ' + thDate_(a.due) : ''), size: 'xs', color: '#E11D48', weight: 'bold' },
    { type: 'separator', margin: 'sm', color: '#F3D9C6' }].concat(names);
  linePush_([flexCard_('remind', 'อย่าลืมส่งงานกิจกรรมนะจ๊ะ 🔔', 'รายชื่อเพื่อนที่ยังไม่ส่งงาน', [infoBox_(th, rows)], 'ส่งงานเลย', 'act/' + kindOf_(a.kind) + '/' + a.id)]);
}

/** รายงานเวรประจำวัน (ภาพ: รายงานเวรประจำวัน) */
function lineDutyCard_(date, rows) {
  var th = CARD_THEME.duty;
  var ST = { clean: ['✅ สะอาด', '#16A34A'], dirty: ['❌ ไม่สะอาด', '#E11D48'], pending: ['⏳ รอตรวจ', '#D97706'], none: ['➖ ยังไม่ส่ง', '#94A3B8'] };
  var cnt = { clean: 0, dirty: 0, pending: 0, none: 0 };
  var list = rows.map(function (r) {
    var s = ST[r.status] || ST.none; cnt[r.status in cnt ? r.status : 'none']++;
    return { type: 'box', layout: 'horizontal', spacing: 'sm', contents: [
      { type: 'text', text: String(r.no || '-'), size: 'sm', color: th.accent, weight: 'bold', flex: 0 },
      { type: 'text', text: r.firstName, size: 'sm', color: '#1F2D3D', wrap: true, flex: 5 },
      { type: 'text', text: s[0], size: 'sm', color: s[1], weight: 'bold', align: 'end', flex: 3 }] };
  });
  var sum = '✅ ' + cnt.clean + '   ❌ ' + cnt.dirty + (cnt.pending ? '   ⏳ ' + cnt.pending : '') + (cnt.none ? '   ➖ ' + cnt.none : '');
  var box = [{ type: 'text', text: '📅 ' + thDate_(date, true), weight: 'bold', size: 'sm', color: th.accent },
    { type: 'text', text: sum, size: 'xs', color: '#5B6B7A' },
    { type: 'separator', margin: 'sm', color: '#E4D8F7' }].concat(list);
  linePush_([flexCard_('duty', 'รายงานเวรประจำวัน 🧹', 'ผลตรวจความสะอาดของเวรวันนี้', [infoBox_(th, box)], 'ดูผลในแอป', 'duty/' + date)]);
}

/** การ์ดเมนูน้องพลเมืองดี (พิมพ์ "พด"): ภาพหัว "น้องพลเมืองดีมาแล้ว" + ปุ่มคลิกเพื่อเข้าสู่ระบบ */
function lineMenuCard_() {
  var st = settings_(), base = appBase_();
  return { type: 'flex', altText: '🌱 น้องพลเมืองดีมาแล้ว — คลิกเพื่อเข้าสู่ระบบ', contents: { type: 'bubble', size: 'mega',
    hero: { type: 'image', url: base + 'assets/line/menu.jpg', size: 'full', aspectRatio: '3:1', aspectMode: 'cover', action: { type: 'uri', uri: base } },
    body: { type: 'box', layout: 'vertical', spacing: 'sm', paddingAll: '16px', backgroundColor: '#EEFCF6', contents: [
      { type: 'text', text: '🌱 น้องพลเมืองดี' + (st.roomName ? ' · ' + st.roomName : ''), size: 'xxs', color: '#0F9F8C', weight: 'bold' },
      { type: 'text', text: 'บันทึกออม · ส่งเวร · ส่งกิจกรรม · ดูคะแนน', size: 'sm', color: '#3B4A59', wrap: true },
      { type: 'button', style: 'primary', color: '#14B8A6', margin: 'md', action: { type: 'uri', label: '👉 คลิกเพื่อเข้าสู่ระบบ', uri: base } }] } } };
}

/** ตอบกลับข้อความ (ฟรี ไม่นับโควตา) */
function lineReply_(replyToken, messages) {
  var tok = settings_().lineToken;
  if (!tok || !replyToken) return 'no-token';
  var res = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + tok }, payload: JSON.stringify({ replyToken: replyToken, messages: messages })
  });
  var code = res.getResponseCode();
  return code === 200 ? '200' : code + ': ' + String(res.getContentText()).slice(0, 160);
}

/** ส่งการ์ดเมนูเข้ากลุ่ม/ทุกคน (ปุ่มในหน้าตั้งค่า) */
ACTIONS.lineMenuSend = function (req, u) {
  need_(isTeacher_(u), 'เฉพาะครู');
  linePush_([lineMenuCard_()]);
  return true;
};

/** รับ webhook จาก LINE: จดจำ groupId + ตอบการ์ดเมนูเมื่อพิมพ์คำว่า "พด" */
function lineWebhook_(body) {
  var groups = lineGroups_();
  var keys = CFG.MENU_KEYWORDS.map(function (k) { return String(k).replace(/\s+/g, ''); });
  (body.events || []).forEach(function (ev) {
    var id = ev.source && (ev.source.groupId || ev.source.roomId);
    if (id) {
      groups = groups.filter(function (g) { return g !== id; });
      if (ev.type !== 'leave') groups.unshift(id); // OA ถูกเชิญ/มีข้อความในกลุ่ม = จำไว้, ถูกนำออก = ลบทิ้ง
    }
    try {
      var txt = ev.type === 'message' && ev.message && ev.message.type === 'text' ? String(ev.message.text).replace(/\s+/g, '') : '';
      var reg = txt.match(/^ลงทะเบียนครู(\d{4,8})$/);
      if (reg && ev.source && ev.source.userId) {
        var ok = reg[1] === teacherCode_();
        if (ok) setTeacherLine_(teacherLine_().filter(function (x) { return x !== ev.source.userId; }).concat([ev.source.userId]));
        lineReply_(ev.replyToken, [{ type: 'text', text: ok ? '✅ ลงทะเบียนรับแจ้งเตือนครูเรียบร้อย\nเมื่อมีนักเรียนกด “ต้องการครู” จะแจ้งมาที่แชทนี้' : '❌ รหัสไม่ถูกต้อง ดูรหัสได้ที่หน้า ตั้งค่าระบบ ในแอป' }]);
      } else if (ev.replyToken && (ev.type === 'message' || ev.type === 'join')) {
        var out = (txt && keys.indexOf(txt) >= 0) || ev.type === 'join' ? [lineMenuCard_()] : [];
        var waiting = id ? read_('LineQueue').length : 0, took = [];
        if (id) { took = lineTakeQueue_(5 - out.length); out = out.concat(took); } // ส่งการ์ดที่ค้างเพราะโควตาหมด (reply ฟรี)
        var rc = out.length ? lineReply_(ev.replyToken, out) : '-';
        if (took.length && rc !== '200') lineQueue_(took); // ส่งไม่ผ่าน → เก็บกลับเข้าคิว
        lineLog_({ ts: now_(), where: id ? 'กลุ่ม' : 'แชทส่วนตัว', type: ev.type, waiting: waiting, sent: took.length, reply: rc });
      }
    } catch (e) { lineLog_({ ts: now_(), error: String(e && e.message || e) }); }
  });
  setLineGroups_(groups);
}

/** จดผล webhook ล่าสุด (ดูได้ที่หน้าตั้งค่า) */
function lineLog_(o) { try { PropertiesService.getScriptProperties().setProperty('LINE_LAST', JSON.stringify(o)); } catch (e) {} }

/* ============================== SETUP ============================== */

/** รันครั้งแรกครั้งเดียว: สร้างชีต, บัญชีแอดมิน, ตั้ง trigger ลบภาพ */
function setup() {
  Object.keys(SCHEMA).forEach(sh_);
  if (!read_('Users').some(function (u) { return u.role === 'admin'; })) {
    append_('Users', [{ username: 'admin', password: 'admin', role: 'admin', no: '', firstName: 'ครูแอดมิน', nickname: '', classRole: '', dutyDay: '', active: 'TRUE' }]);
  }
  var s = read_('Settings'), have = {};
  s.forEach(function (r) { have[r.key] = 1; });
  var add = [];
  for (var k in DEFAULT_SETTINGS) if (!have[k]) add.push({ key: k, value: DEFAULT_SETTINGS[k] });
  append_('Settings', add);
  secret_();
  if (typeof ScriptApp !== 'undefined') {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'cleanupImages') ScriptApp.deleteTrigger(t); });
    ScriptApp.newTrigger('cleanupImages').timeBased().everyDays(1).atHour(2).create();
    folder_().getName(); // ขอสิทธิ์ Drive
  }
  return 'ติดตั้งเรียบร้อย ผู้ใช้: admin / รหัส: admin (เปลี่ยนรหัสหลังเข้าใช้)';
}
