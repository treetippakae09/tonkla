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
  FOLDER_ID: '1P2nR3L1-_g2rpj5r3GCkK4a99P_6Of3J', // โฟลเดอร์ Google Drive เก็บภาพ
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
  Submissions:   ['id', 'activityId', 'username', 'answer', 'fileId', 'status', 'points', 'reviewedBy', 'note', 'ts']
};

var DEFAULT_SETTINGS = {
  schoolName: 'โรงเรียนพิทยาลงกรณ์พิทยาคม',
  roomName: 'ห้องเรียนของฉัน',
  term: '',
  appUrl: '',
  lineToken: '',
  lineTo: '',
  w_saving: '20', w_duty: '20', w_act: '25', w_special: '15', w_assembly: '20', // รวม 100
  t_duty: '10',     // จำนวนครั้งทำเวรสะอาดที่ได้คะแนนเต็ม
  t_special: '0',   // คะแนนกิจกรรมพิเศษที่ได้เต็ม (0 = ใช้คะแนนรวมของทุกกิจกรรมพิเศษ)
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

/** สถานะออมของนักเรียน: เงินที่ออมจริง vs ยอดที่ต้องออม -> ยอดเกิน (ยกไปวันถัดไป) หรือค้าง */
function savingStatusOf_(sd, username, untilDayId) {
  var due = 0, cash = 0, covered = 0, hist = [];
  for (var i = 0; i < sd.days.length; i++) {
    var d = sd.days[i];
    if (d.id === untilDayId) break;
    var r = (sd.recs[d.id] || {})[username];
    var c = r ? num_(r.cash) : 0;
    var before = cash - due;
    due += num_(d.amount); cash += c;
    hist.push({ dayId: d.id, date: d.date, amount: num_(d.amount), cash: c, paid: r ? r.paid === 'TRUE' : false, extra: r ? num_(r.extra) : 0, carryBefore: r2_(before), cumDue: due });
  }
  // นับวันที่ออมครบ: นำเงินที่ออมทั้งหมดไปเติมทีละวันตามลำดับ (จ่ายย้อนหลังก็นับให้)
  hist.forEach(function (h) { h.covered = h.cumDue <= cash + 1e-9; if (h.covered) covered++; delete h.cumDue; });
  return { due: due, cash: cash, balance: r2_(cash - due), covered: covered, days: hist.length, hist: hist };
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

/** โหลดรายการวันเดียวเพื่อบันทึก: ส่งยอดยกมาของแต่ละคน */
ACTIONS.savingDay = function (req, u) {
  need_(isLeader_(u));
  var sd = savingData_();
  var day = sd.days.filter(function (d) { return d.date === req.date; })[0] || null;
  // วันใหม่: คำนวณยอดยกมาจากทุกวันก่อนหน้าวันที่เลือก
  var prevDays = sd.days.filter(function (d) { return d.date < req.date; });
  var sdPrev = { days: prevDays, recs: sd.recs };
  var lastAmount = sd.days.length ? num_(sd.days[sd.days.length - 1].amount) : 0;
  var rows = students_().map(function (s) {
    var st = savingStatusOf_(sdPrev, s.username);
    var r = day ? (sd.recs[day.id] || {})[s.username] : null;
    return { username: s.username, carry: st.balance, paid: r ? r.paid === 'TRUE' : false, extra: r ? num_(r.extra) : 0, has: !!r };
  });
  return { day: day ? { id: day.id, date: day.date, amount: num_(day.amount), note: day.note } : null, lastAmount: lastAmount, rows: rows };
};

ACTIONS.savingSave = function (req, u) {
  need_(isLeader_(u));
  var date = String(req.date || ''), amount = num_(req.amount);
  need_(/^\d{4}-\d{2}-\d{2}$/.test(date), 'วันที่ไม่ถูกต้อง');
  need_(amount >= 0, 'ยอดเก็บไม่ถูกต้อง');
  return lock_(function () {
    var days = read_('SavingDays'), day = days.filter(function (d) { return d.date === date; })[0];
    if (!day) {
      day = { id: uid_(), date: date, amount: amount, note: req.note || '', createdBy: u.username, ts: now_() };
      append_('SavingDays', [day]);
    } else {
      day.amount = amount; day.note = req.note || day.note; update_('SavingDays', [day]);
    }
    var recs = read_('SavingRecords'), mine = {};
    recs.forEach(function (r) { if (r.dayId === day.id) mine[r.username] = r; });
    var add = [], upd = [], ts = now_();
    (req.records || []).forEach(function (x) {
      var paid = !!x.paid, extra = Math.max(0, num_(x.extra));
      var cash = (paid ? amount : 0) + extra;
      var r = mine[x.username];
      if (r) {
        if (r.paid === (paid ? 'TRUE' : 'FALSE') && num_(r.extra) === extra && num_(r.cash) === cash) return;
        r.paid = paid ? 'TRUE' : 'FALSE'; r.extra = extra; r.cash = cash; r.by = u.username; r.ts = ts; upd.push(r);
      } else if (paid || extra > 0) {
        add.push({ dayId: day.id, username: x.username, cash: cash, paid: paid ? 'TRUE' : 'FALSE', extra: extra, by: u.username, ts: ts });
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

/** ภาพรวมยอดออมทุกคน */
ACTIONS.savingSummary = function (req, u) {
  need_(isLeader_(u));
  var sd = savingData_();
  return students_().map(function (s) {
    var st = savingStatusOf_(sd, s.username);
    return { username: s.username, cash: st.cash, balance: st.balance, covered: st.covered, days: st.days };
  });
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
    if (t > 0) items.push({ id: 'sav_' + d.id, date: d.date, type: 'saving', amount: t, desc: 'เงินออมนักเรียน' + (d.note ? ' (' + d.note + ')' : ''), auto: true });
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
  var f = DriveApp.getFolderById(CFG.FOLDER_ID).createFile(blob);
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return f.getId();
}

/** ตั้ง Trigger ให้รันทุกวัน: ลบภาพที่เก่ากว่า 10 วัน */
function cleanupImages() {
  var limit = new Date(Date.now() - CFG.IMAGE_KEEP_DAYS * 86400000);
  var it = DriveApp.getFolderById(CFG.FOLDER_ID).getFiles(), n = 0;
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
  return { date: date, rows: rows };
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

ACTIONS.dutyMy = function (req, u) {
  var rows = read_('Duty').filter(function (r) { return r.username === u.username; })
    .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  return { rows: rows.map(function (r) { delete r._r; return r; }), clean: rows.filter(function (r) { return r.status === 'clean'; }).length, target: num_(settings_().t_duty), dutyDay: u.dutyDay, today: today_() };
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
  var mine = {};
  subs.forEach(function (s) { if (s.username === u.username) mine[s.activityId] = s; });
  return acts.map(function (a) {
    var o = cleanAct_(a), s = mine[a.id];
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
  need_(act.closed !== 'TRUE', 'กิจกรรมนี้ปิดรับส่งแล้ว');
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

ACTIONS.scoreCompute = function (req, u) {
  var st = settings_();
  var W = { saving: num_(st.w_saving), duty: num_(st.w_duty), act: num_(st.w_act), special: num_(st.w_special), assembly: num_(st.w_assembly) };
  var wsum = W.saving + W.duty + W.act + W.special + W.assembly || 1;
  var scale = [];
  try { scale = JSON.parse(st.gradeScale); } catch (e) { scale = JSON.parse(DEFAULT_SETTINGS.gradeScale); }
  scale.sort(function (a, b) { return b[0] - a[0]; });

  var sd = savingData_();
  var dutyClean = {};
  read_('Duty').forEach(function (r) { if (r.status === 'clean') dutyClean[r.username] = (dutyClean[r.username] || 0) + 1; });
  var acts = {}, totalAct = 0, totalSpecial = 0, totalAssembly = 0;
  read_('Activities').forEach(function (a) {
    if (a.active === 'FALSE') return;
    acts[a.id] = a;
    var k = kindOf_(a.kind);
    if (k === 'special') totalSpecial += num_(a.points); else if (k === 'assembly') totalAssembly += num_(a.points); else totalAct += num_(a.points);
  });
  var earned = {};
  read_('Submissions').forEach(function (s) {
    var a = acts[s.activityId];
    if (!a || s.status !== 'approved') return;
    var e = earned[s.username] = earned[s.username] || { act: 0, special: 0, assembly: 0 };
    var k = kindOf_(a.kind);
    e[k === 'normal' ? 'act' : k] += num_(s.points);
  });
  var tDuty = num_(st.t_duty) || 1;
  var tSpecial = num_(st.t_special) || totalSpecial || 1;

  var studs = students_();
  if (!isTeacher_(u)) studs = studs.filter(function (s) { return s.username === u.username; });

  var rows = studs.map(function (s) {
    var sv = savingStatusOf_(sd, s.username);
    var e = earned[s.username] || { act: 0, special: 0, assembly: 0 };
    var raw = {
      assembly: totalAssembly ? Math.min(1, e.assembly / totalAssembly) : 0,
      saving: sd.days.length ? sv.covered / sd.days.length : 0,
      duty: Math.min(1, (dutyClean[s.username] || 0) / tDuty),
      act: totalAct ? Math.min(1, e.act / totalAct) : 0,
      special: Math.min(1, e.special / tSpecial)
    };
    var sc = {}, total = 0;
    for (var k in W) { sc[k] = r2_(raw[k] * W[k]); total += sc[k]; }
    total = r2_(total);
    var pct = total / wsum * 100, grade = '0';
    for (var i = 0; i < scale.length; i++) if (pct + 1e-9 >= scale[i][0]) { grade = String(scale[i][1]); break; }
    return {
      no: s.no, username: s.username, firstName: s.firstName, nickname: s.nickname,
      saving: sc.saving, duty: sc.duty, act: sc.act, special: sc.special, assembly: sc.assembly, total: total, grade: grade,
      detail: { savingCovered: sv.covered, savingDays: sd.days.length, savingCash: sv.cash, dutyClean: dutyClean[s.username] || 0, actEarned: e.act, specialEarned: e.special, assemblyEarned: e.assembly }
    };
  });
  return { weights: W, wsum: wsum, targets: { duty: tDuty, special: tSpecial, act: totalAct, assembly: totalAssembly, savingDays: sd.days.length }, scale: scale, rows: rows, at: now_() };
};

/* ---------- แดชบอร์ด ---------- */

ACTIONS.dashboard = function (req, u) {
  var today = today_();
  if (isTeacher_(u)) {
    var acts = {};
    read_('Activities').forEach(function (a) { if (a.active !== 'FALSE') acts[a.id] = a; });
    var pend = { normal: 0, special: 0, assembly: 0 };
    read_('Submissions').forEach(function (s) { var a = acts[s.activityId]; if (a && s.status === 'pending') pend[kindOf_(a.kind)]++; });
    var dutyPending = 0, dutyToday = 0;
    read_('Duty').forEach(function (r) { if (r.date === today) { dutyToday++; if (r.status === 'pending') dutyPending++; } });
    var savedToday = read_('SavingDays').some(function (d) { return d.date === today; });
    return { role: 'teacher', pendingAct: pend.normal, pendingSpecial: pend.special, pendingAssembly: pend.assembly, dutyPending: dutyPending, dutyToday: dutyToday, savedToday: savedToday, students: students_().length, today: today };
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
  return { role: 'student', savingCash: sv.cash, savingBalance: sv.balance, dutyToday: String(u.dutyDay).split(',').indexOf(wd) >= 0, dutyStatus: duty ? duty.status : 'none', todoAct: todo.normal, todoSpecial: todo.special, todoAssembly: todo.assembly, today: today };
};

/* ============================== LINE OA ============================== */

ACTIONS.lineTest = function (req, u) {
  need_(u.role === 'admin', 'เฉพาะครูแอดมิน');
  return linePush_([flexCard_('new', 'ทดสอบการแจ้งเตือน ✅', 'น้องพลเมืองดีเชื่อมต่อ LINE OA สำเร็จแล้ว', [], 'เปิดแอป')]);
};

/** ส่งรายงานเวรประจำวันเข้า LINE: วันที่ + รายชื่อเวร + สถานะ */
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
    if (r.code !== 200) throw new Error('LINE ตอบกลับ ' + r.code + ': ' + r.text);
    return { mode: 'broadcast', sent: 1 };
  }
  var ok = 0, dead = [], lastErr = '';
  targets.forEach(function (to) {
    var r = lineCall_('https://api.line.me/v2/bot/message/push', { to: to, messages: messages }, st.lineToken);
    if (r.code === 200) ok++;
    else { lastErr = r.code + ': ' + r.text; if (r.code === 400 || r.code === 403 || r.code === 404) dead.push(to); }
  });
  if (!fixed.length && dead.length) setLineGroups_(lineGroups_().filter(function (g) { return dead.indexOf(g) < 0; })); // ลบกลุ่มที่ OA ไม่อยู่แล้ว
  if (!ok) throw new Error('ส่งเข้ากลุ่มไม่สำเร็จ (' + lastErr + ') ลองพิมพ์ข้อความในกลุ่ม 1 ครั้งแล้วส่งใหม่');
  return { mode: 'group', sent: ok };
}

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
  duty:   { img: 'assets/line/duty.jpg',   bg: '#F7F1FF', accent: '#7C3AED', btn: '#8B5CF6' }
};

function flexCard_(theme, title, subtitle, lines, btn) {
  var st = settings_(), th = CARD_THEME[theme] || CARD_THEME.new, base = appBase_();
  var body = [
    { type: 'text', text: '🌱 น้องพลเมืองดี' + (st.roomName ? ' · ' + st.roomName : ''), size: 'xxs', color: th.accent, weight: 'bold' },
    { type: 'text', text: title, weight: 'bold', size: 'lg', wrap: true, color: '#1F2D3D', margin: 'sm' }
  ];
  if (subtitle) body.push({ type: 'text', text: subtitle, size: 'sm', wrap: true, color: '#5B6B7A' });
  lines.forEach(function (l) { body.push(l); });
  var bubble = { type: 'bubble', size: 'mega',
    body: { type: 'box', layout: 'vertical', spacing: 'sm', paddingAll: '16px', backgroundColor: th.bg, contents: body } };
  if (base) bubble.hero = { type: 'image', url: base + th.img, size: 'full', aspectRatio: '3:1', aspectMode: 'cover', action: { type: 'uri', uri: base } };
  else bubble.header = { type: 'box', layout: 'vertical', backgroundColor: th.btn, paddingAll: '12px', contents: [{ type: 'text', text: '🌱 น้องพลเมืองดี', color: '#FFFFFF', weight: 'bold' }] };
  if (base) bubble.footer = { type: 'box', layout: 'vertical', backgroundColor: th.bg, paddingTop: '0px', contents: [
    { type: 'button', style: 'primary', height: 'sm', color: th.btn, action: { type: 'uri', label: btn || 'เปิดแอป', uri: base } }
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
  linePush_([flexCard_('new', 'มีภารกิจใหม่นะ!!', 'ตอบคำถามและแนบภาพร่วมกิจกรรมในแอปได้เลย', [infoBox_(th, rows)], 'ไปทำภารกิจ')]);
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
  linePush_([flexCard_('remind', 'อย่าลืมส่งงานกิจกรรมนะจ๊ะ 🔔', 'รายชื่อเพื่อนที่ยังไม่ส่งงาน', [infoBox_(th, rows)], 'ส่งงานเลย')]);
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
  linePush_([flexCard_('duty', 'รายงานเวรประจำวัน 🧹', 'ผลตรวจความสะอาดของเวรวันนี้', [infoBox_(th, box)], 'ดูผลในแอป')]);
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
  if (!tok || !replyToken) return;
  UrlFetchApp.fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + tok }, payload: JSON.stringify({ replyToken: replyToken, messages: messages })
  });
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
      if ((txt && keys.indexOf(txt) >= 0) || ev.type === 'join') lineReply_(ev.replyToken, [lineMenuCard_()]);
    } catch (e) {}
  });
  setLineGroups_(groups);
}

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
    DriveApp.getFolderById(CFG.FOLDER_ID).getName(); // ขอสิทธิ์ Drive
  }
  return 'ติดตั้งเรียบร้อย ผู้ใช้: admin / รหัส: admin (เปลี่ยนรหัสหลังเข้าใช้)';
}
