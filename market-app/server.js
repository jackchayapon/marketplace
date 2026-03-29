const express = require('express');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'bups-market-secret-key-2026';

// ============================================================
// MIDDLEWARE
// ============================================================
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${path.extname(file.originalname)}`)
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

// JWT Auth Middleware
const auth = (roles = []) => (req, res, next) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบ' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    if (roles.length && !roles.includes(decoded.role)) return res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึง' });
    next();
  } catch { return res.status(401).json({ error: 'Token ไม่ถูกต้อง' }); }
};

// ============================================================
// DATABASE SETUP
// ============================================================
const db = new Database(path.join(__dirname, 'market.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS company (
    id INTEGER PRIMARY KEY DEFAULT 1,
    name TEXT DEFAULT 'BUPS',
    full_name TEXT DEFAULT 'บริษัท บียูพีเอส จำกัด',
    branch TEXT DEFAULT 'สาขา 00001169',
    address TEXT DEFAULT 'ถนนลงหาดบางแสน ตำบลแสนสุข อำเภอเมืองชลบุรี จังหวัดชลบุรี 20131',
    tax_id TEXT DEFAULT '0115563012581',
    phone TEXT DEFAULT '0-2748-1010-35'
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'tenant',
    status TEXT NOT NULL DEFAULT 'pending',
    mfa_enabled INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS zones (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    floor TEXT,
    price_per_day REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS stalls (
    id TEXT PRIMARY KEY,
    zone_id TEXT NOT NULL,
    number TEXT NOT NULL,
    status TEXT DEFAULT 'available',
    FOREIGN KEY (zone_id) REFERENCES zones(id)
  );

  CREATE TABLE IF NOT EXISTS entitlements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    stall_id TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (stall_id) REFERENCES stalls(id),
    UNIQUE(user_id, stall_id)
  );

  CREATE TABLE IF NOT EXISTS market_days (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    name TEXT NOT NULL,
    status TEXT DEFAULT 'upcoming',
    created_by TEXT,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    tenant_name TEXT,
    stall_id TEXT NOT NULL,
    market_day_id TEXT NOT NULL,
    status TEXT DEFAULT 'pending_payment',
    payment_method TEXT,
    slip_filename TEXT,
    slip_status TEXT,
    amount REAL NOT NULL,
    surcharge REAL DEFAULT 0,
    total REAL NOT NULL,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS tickets (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL,
    tenant_id TEXT NOT NULL,
    stall_id TEXT NOT NULL,
    market_day_id TEXT NOT NULL,
    qr_code TEXT UNIQUE NOT NULL,
    scanned INTEGER DEFAULT 0,
    scanned_at TEXT,
    issued_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL,
    tenant_id TEXT NOT NULL,
    invoice_no TEXT UNIQUE NOT NULL,
    amount REAL NOT NULL,
    discount REAL DEFAULT 0,
    subtotal REAL NOT NULL,
    vat REAL NOT NULL,
    service_charge REAL DEFAULT 0,
    grand_total REAL NOT NULL,
    payment_method TEXT,
    payment_amount REAL,
    items TEXT NOT NULL,
    issued_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS referrals (
    id TEXT PRIMARY KEY,
    submitted_by TEXT NOT NULL,
    ref_name TEXT NOT NULL,
    ref_phone TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    created_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action TEXT NOT NULL,
    target TEXT,
    performed_by TEXT,
    performed_at TEXT DEFAULT (datetime('now','localtime'))
  );
`);

// Helper
const uid = () => crypto.randomBytes(8).toString('hex');
const addAudit = (action, target, by) => db.prepare('INSERT INTO audit_log (action, target, performed_by) VALUES (?,?,?)').run(action, target, by);

// ============================================================
// SEED DATA (only if empty)
// ============================================================
const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
if (userCount === 0) {
  console.log('Seeding initial data...');
  const hash = bcrypt.hashSync('1234', 10);

  // Company
  db.prepare('INSERT OR IGNORE INTO company (id) VALUES (1)').run();

  // Users
  const insertUser = db.prepare('INSERT INTO users (id, name, email, phone, password, role, status, mfa_enabled, created_at) VALUES (?,?,?,?,?,?,?,?,?)');
  insertUser.run('u1', 'สมชาย ขายดี', 'somchai@test.com', '081-111-1111', hash, 'tenant', 'approved', 0, '2026-03-01');
  insertUser.run('u2', 'วิชัย ค้าขาย', 'wichai@test.com', '081-222-2222', hash, 'tenant', 'pending', 0, '2026-03-25');
  insertUser.run('u3', 'สุนิสา ใหม่', 'sunisa@test.com', '081-333-3333', hash, 'tenant', 'approved', 0, '2026-03-10');
  insertUser.run('m1', 'ผจก.ประสิทธิ์', 'manager@test.com', '089-000-0001', hash, 'manager', 'approved', 1, '2026-01-01');
  insertUser.run('a1', 'แอดมิน สมศรี', 'admin@test.com', '089-000-0002', hash, 'admin', 'approved', 1, '2026-01-01');
  insertUser.run('ac1', 'บัญชี วิไล', 'acc@test.com', '089-000-0003', hash, 'accountor', 'approved', 1, '2026-01-01');
  insertUser.run('p1', 'P2P นิดา', 'p2p@test.com', '089-000-0004', hash, 'p2p', 'approved', 0, '2026-01-01');
  insertUser.run('i1', 'ตรวจ สมบูรณ์', 'insp@test.com', '089-000-0005', hash, 'inspector', 'approved', 0, '2026-01-01');

  // Zones
  const insertZone = db.prepare('INSERT INTO zones (id, name, floor, price_per_day) VALUES (?,?,?,?)');
  insertZone.run('Z1', 'โซนอาหาร (Food Zone)', 'ชั้น 1', 350);
  insertZone.run('Z2', 'โซนแฟชั่น (Fashion Zone)', 'ชั้น 1', 400);
  insertZone.run('Z3', 'โซนของใช้ (General Zone)', 'ชั้น 2', 300);
  insertZone.run('Z4', 'โซนเครื่องดื่ม (Beverage Zone)', 'ชั้น 1', 250);

  // Stalls
  const insertStall = db.prepare('INSERT INTO stalls (id, zone_id, number) VALUES (?,?,?)');
  ['Z1','Z2','Z3','Z4'].forEach(z => {
    for (let i = 1; i <= 12; i++) {
      insertStall.run(`${z}-S${i}`, z, `${z}-${String(i).padStart(2,'0')}`);
    }
  });

  // Entitlements for u1
  const insertEnt = db.prepare('INSERT INTO entitlements (user_id, stall_id) VALUES (?,?)');
  ['Z1-S1','Z1-S2','Z2-S1'].forEach(s => insertEnt.run('u1', s));
  insertEnt.run('u3', 'Z3-S1');

  // Market Days
  const insertMD = db.prepare('INSERT INTO market_days (id, date, name, status, created_by) VALUES (?,?,?,?,?)');
  const today = new Date();
  const fmt = d => d.toISOString().split('T')[0];
  insertMD.run('md1', fmt(today), `วันตลาดนัด ${today.getDate()} ${['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'][today.getMonth()]}`, 'open', 'm1');
  const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate()+1);
  insertMD.run('md2', fmt(tomorrow), `วันตลาดนัด ${tomorrow.getDate()} ${['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'][tomorrow.getMonth()]}`, 'open', 'm1');
  const nextWeek = new Date(today); nextWeek.setDate(nextWeek.getDate()+7);
  insertMD.run('md3', fmt(nextWeek), `วันตลาดนัด ${nextWeek.getDate()} ${['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'][nextWeek.getMonth()]}`, 'upcoming', 'm1');

  // Sample booking (paid)
  const bId = 'b001';
  db.prepare('INSERT INTO bookings (id,tenant_id,stall_id,market_day_id,status,payment_method,slip_status,amount,surcharge,total) VALUES (?,?,?,?,?,?,?,?,?,?)').run(bId,'u1','Z1-S1','md1','paid','slip','approved',350,0,350);

  // Sample ticket
  const qrCode = `TKT-${fmt(today).replace(/-/g,'')}-Z1S1-001`;
  db.prepare('INSERT INTO tickets (id,booking_id,tenant_id,stall_id,market_day_id,qr_code) VALUES (?,?,?,?,?,?)').run('t001',bId,'u1','Z1-S1','md1',qrCode);

  // Sample invoice
  const invItems = JSON.stringify([{desc:`ค่าเช่าแผง Z1-S1 — วันตลาดนัด ${today.getDate()}`,qty:1,price:350}]);
  db.prepare('INSERT INTO invoices (id,booking_id,tenant_id,invoice_no,amount,discount,subtotal,vat,service_charge,grand_total,payment_method,payment_amount,items) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run('inv001',bId,'u1','INV-2026-0001',350,0,350,24.5,0,374.5,'โอนชำระ',350,invItems);

  // Sample referral
  db.prepare('INSERT INTO referrals (id,submitted_by,ref_name,ref_phone,status) VALUES (?,?,?,?,?)').run('r001','p1','ธนา ชวนขาย','099-999-9999','pending');

  addAudit('System initialized','Seed data','system');
  addAudit('User approved','สมชาย ขายดี','ผจก.ประสิทธิ์');
  console.log('Seed data complete!');
}

// ============================================================
// AUTH ROUTES
// ============================================================
app.post('/api/auth/register', (req, res) => {
  try {
    const { name, email, phone, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'กรุณากรอกข้อมูลให้ครบ' });
    const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (exists) return res.status(400).json({ error: 'อีเมลนี้ถูกใช้แล้ว' });
    const id = `u_${uid()}`;
    const hash = bcrypt.hashSync(password, 10);
    db.prepare('INSERT INTO users (id,name,email,phone,password,role,status) VALUES (?,?,?,?,?,?,?)').run(id, name, email, phone || '', hash, 'tenant', 'pending');
    addAudit('New registration', name, 'self');
    res.json({ ok: true, message: 'สมัครสำเร็จ รอการอนุมัติจาก Staff' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { email, password } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !bcrypt.compareSync(password, user.password)) return res.status(401).json({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
    if (user.mfa_enabled) return res.json({ requireMfa: true, userId: user.id });
    const token = jwt.sign({ id: user.id, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: '24h' });
    const { password: _, ...safe } = user;
    res.json({ token, user: safe });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/auth/verify-mfa', (req, res) => {
  try {
    const { userId, code } = req.body;
    // Demo: accept 000000 or any 6-digit code
    if (!code || code.length !== 6) return res.status(400).json({ error: 'รหัส MFA ไม่ถูกต้อง' });
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!user) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    const token = jwt.sign({ id: user.id, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: '24h' });
    const { password: _, ...safe } = user;
    res.json({ token, user: safe });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/auth/me', auth(), (req, res) => {
  const user = db.prepare('SELECT id,name,email,phone,role,status,mfa_enabled,created_at FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
  const ent = db.prepare('SELECT stall_id FROM entitlements WHERE user_id = ?').all(user.id).map(e => e.stall_id);
  res.json({ ...user, entitlements: ent });
});

// ============================================================
// USERS ROUTES
// ============================================================
app.get('/api/users', auth(['manager','admin']), (req, res) => {
  const users = db.prepare('SELECT id,name,email,phone,role,status,created_at FROM users ORDER BY created_at DESC').all();
  res.json(users);
});

app.get('/api/users/pending', auth(['manager','admin']), (req, res) => {
  const users = db.prepare("SELECT id,name,email,phone,role,status,created_at FROM users WHERE status='pending' AND role='tenant' ORDER BY created_at DESC").all();
  res.json(users);
});

app.put('/api/users/:id/approve', auth(['manager','admin']), (req, res) => {
  const u = db.prepare('SELECT name FROM users WHERE id = ?').get(req.params.id);
  if (!u) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
  db.prepare("UPDATE users SET status='approved' WHERE id=?").run(req.params.id);
  addAudit('User approved', u.name, req.user.name);
  res.json({ ok: true });
});

app.put('/api/users/:id/reject', auth(['manager','admin']), (req, res) => {
  const u = db.prepare('SELECT name FROM users WHERE id = ?').get(req.params.id);
  if (!u) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
  db.prepare("UPDATE users SET status='rejected' WHERE id=?").run(req.params.id);
  addAudit('User rejected', u.name, req.user.name);
  res.json({ ok: true });
});

// ============================================================
// ENTITLEMENTS
// ============================================================
app.get('/api/entitlements/:userId', auth(['manager','admin']), (req, res) => {
  const ent = db.prepare('SELECT stall_id FROM entitlements WHERE user_id = ?').all(req.params.userId).map(e => e.stall_id);
  res.json(ent);
});

app.put('/api/entitlements/:userId', auth(['manager','admin']), (req, res) => {
  const { stalls } = req.body; // array of stall IDs
  db.prepare('DELETE FROM entitlements WHERE user_id = ?').run(req.params.userId);
  const insert = db.prepare('INSERT INTO entitlements (user_id, stall_id) VALUES (?,?)');
  const txn = db.transaction((items) => { items.forEach(s => insert.run(req.params.userId, s)); });
  txn(stalls || []);
  const u = db.prepare('SELECT name FROM users WHERE id = ?').get(req.params.userId);
  addAudit('Entitlements updated', `${u?.name}: ${(stalls||[]).length} stalls`, req.user.name);
  res.json({ ok: true });
});

// ============================================================
// ZONES & STALLS
// ============================================================
app.get('/api/zones', auth(), (req, res) => {
  const zones = db.prepare('SELECT * FROM zones ORDER BY id').all();
  res.json(zones);
});

app.get('/api/stalls', auth(), (req, res) => {
  const stalls = db.prepare('SELECT s.*, z.name as zone_name, z.price_per_day, z.floor FROM stalls s JOIN zones z ON s.zone_id = z.id ORDER BY s.id').all();
  res.json(stalls);
});

// ============================================================
// MARKET DAYS
// ============================================================
app.get('/api/market-days', auth(), (req, res) => {
  const days = db.prepare('SELECT * FROM market_days ORDER BY date DESC').all();
  res.json(days);
});

app.post('/api/market-days', auth(['manager','admin']), (req, res) => {
  const { date, name } = req.body;
  if (!date || !name) return res.status(400).json({ error: 'กรุณากรอกข้อมูลให้ครบ' });
  const id = `md_${uid()}`;
  db.prepare('INSERT INTO market_days (id,date,name,status,created_by) VALUES (?,?,?,?,?)').run(id, date, name, 'upcoming', req.user.id);
  addAudit('Market day created', `${name} (${date})`, req.user.name);
  res.json({ ok: true, id });
});

app.put('/api/market-days/:id/status', auth(['manager','admin']), (req, res) => {
  const { status } = req.body;
  db.prepare('UPDATE market_days SET status=? WHERE id=?').run(status, req.params.id);
  const md = db.prepare('SELECT name FROM market_days WHERE id=?').get(req.params.id);
  addAudit(`Market day ${status}`, md?.name, req.user.name);
  res.json({ ok: true });
});

// ============================================================
// BOOKINGS
// ============================================================
app.get('/api/bookings', auth(), (req, res) => {
  let bookings;
  if (req.user.role === 'tenant') {
    bookings = db.prepare('SELECT b.*, md.name as market_day_name, md.date as market_day_date FROM bookings b LEFT JOIN market_days md ON b.market_day_id=md.id WHERE b.tenant_id=? ORDER BY b.created_at DESC').all(req.user.id);
  } else {
    bookings = db.prepare('SELECT b.*, md.name as market_day_name, md.date as market_day_date, u.name as tenant_name_full FROM bookings b LEFT JOIN market_days md ON b.market_day_id=md.id LEFT JOIN users u ON b.tenant_id=u.id ORDER BY b.created_at DESC').all();
  }
  res.json(bookings);
});

app.post('/api/bookings', auth(['tenant']), (req, res) => {
  try {
    const user = db.prepare('SELECT status FROM users WHERE id=?').get(req.user.id);
    if (user.status !== 'approved') return res.status(403).json({ error: 'บัญชียังไม่ได้รับการอนุมัติ' });

    const { stallId, marketDayId } = req.body;
    // Check entitlement
    const ent = db.prepare('SELECT 1 FROM entitlements WHERE user_id=? AND stall_id=?').get(req.user.id, stallId);
    if (!ent) return res.status(403).json({ error: 'ไม่มีสิทธิ์จองแผงนี้' });

    // Check not already booked
    const existing = db.prepare("SELECT 1 FROM bookings WHERE stall_id=? AND market_day_id=? AND status NOT IN ('rejected')").get(stallId, marketDayId);
    if (existing) return res.status(400).json({ error: 'แผงนี้ถูกจองแล้ว' });

    const stall = db.prepare('SELECT s.*, z.price_per_day FROM stalls s JOIN zones z ON s.zone_id=z.id WHERE s.id=?').get(stallId);
    const amount = stall.price_per_day;
    const id = `b_${uid()}`;
    db.prepare('INSERT INTO bookings (id,tenant_id,stall_id,market_day_id,status,amount,surcharge,total) VALUES (?,?,?,?,?,?,?,?)').run(id, req.user.id, stallId, marketDayId, 'pending_payment', amount, 0, amount);
    addAudit('Booking created', `${stallId} by ${req.user.name}`, req.user.name);
    res.json({ ok: true, id, amount });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/bookings/:id/upload-slip', auth(['tenant']), upload.single('slip'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'กรุณาอัปโหลดสลิป' });
  db.prepare("UPDATE bookings SET status='slip_uploaded', slip_filename=?, slip_status='pending', payment_method='slip' WHERE id=? AND tenant_id=?").run(req.file.filename, req.params.id, req.user.id);
  addAudit('Slip uploaded', `Booking ${req.params.id}`, req.user.name);
  res.json({ ok: true, filename: req.file.filename });
});

// Verify slip (manager/admin)
app.put('/api/bookings/:id/verify', auth(['manager','admin']), (req, res) => {
  const { approved } = req.body;
  const booking = db.prepare('SELECT * FROM bookings WHERE id=?').get(req.params.id);
  if (!booking) return res.status(404).json({ error: 'ไม่พบ Booking' });

  if (approved) {
    db.prepare("UPDATE bookings SET status='paid', slip_status='approved' WHERE id=?").run(req.params.id);
    // Create ticket
    const ticketId = `t_${uid()}`;
    const qrCode = `TKT-${Date.now()}-${booking.stall_id.replace(/[^A-Za-z0-9]/g,'')}`;
    db.prepare('INSERT INTO tickets (id,booking_id,tenant_id,stall_id,market_day_id,qr_code) VALUES (?,?,?,?,?,?)').run(ticketId, booking.id, booking.tenant_id, booking.stall_id, booking.market_day_id, qrCode);
    // Create invoice
    const invCount = db.prepare('SELECT COUNT(*) as c FROM invoices').get().c;
    const invNo = `INV-2026-${String(invCount+1).padStart(4,'0')}`;
    const md = db.prepare('SELECT name FROM market_days WHERE id=?').get(booking.market_day_id);
    const items = JSON.stringify([{desc:`ค่าเช่าแผง ${booking.stall_id} — ${md?.name||''}`,qty:1,price:booking.total}]);
    const vat = Math.round(booking.total * 0.07 * 100) / 100;
    const grandTotal = Math.round((booking.total + vat) * 100) / 100;
    db.prepare('INSERT INTO invoices (id,booking_id,tenant_id,invoice_no,amount,discount,subtotal,vat,service_charge,grand_total,payment_method,payment_amount,items) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(`inv_${uid()}`, booking.id, booking.tenant_id, invNo, booking.total, 0, booking.total, vat, 0, grandTotal, 'โอนชำระ', booking.total, items);
    addAudit('Slip approved + Ticket/Invoice issued', `Booking ${booking.id}`, req.user.name);
  } else {
    db.prepare("UPDATE bookings SET status='pending_payment', slip_status='rejected' WHERE id=?").run(req.params.id);
    addAudit('Slip rejected', `Booking ${booking.id}`, req.user.name);
  }
  res.json({ ok: true });
});

// Walk-in
app.post('/api/bookings/walk-in', auth(['manager','admin']), (req, res) => {
  try {
    const { tenantName, stallId, marketDayId } = req.body;
    if (!tenantName || !stallId || !marketDayId) return res.status(400).json({ error: 'ข้อมูลไม่ครบ' });
    const stall = db.prepare('SELECT s.*, z.price_per_day FROM stalls s JOIN zones z ON s.zone_id=z.id WHERE s.id=?').get(stallId);
    const SURCHARGE = 50;
    const amount = stall.price_per_day;
    const total = amount + SURCHARGE;
    const bId = `b_${uid()}`;
    db.prepare('INSERT INTO bookings (id,tenant_id,tenant_name,stall_id,market_day_id,status,payment_method,slip_status,amount,surcharge,total) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(bId,'walkin',tenantName,stallId,marketDayId,'paid','cash','auto_verified',amount,SURCHARGE,total);

    // Ticket
    const tId = `t_${uid()}`;
    const qr = `TKT-WALK-${Date.now()}-${stallId.replace(/[^A-Za-z0-9]/g,'')}`;
    db.prepare('INSERT INTO tickets (id,booking_id,tenant_id,stall_id,market_day_id,qr_code) VALUES (?,?,?,?,?,?)').run(tId,bId,'walkin',stallId,marketDayId,qr);

    // Invoice
    const invCount = db.prepare('SELECT COUNT(*) as c FROM invoices').get().c;
    const invNo = `INV-2026-${String(invCount+1).padStart(4,'0')}`;
    const md = db.prepare('SELECT name FROM market_days WHERE id=?').get(marketDayId);
    const items = JSON.stringify([{desc:`Walk-in ค่าเช่าแผง ${stallId} — ${md?.name||''}`,qty:1,price:amount},{desc:'ค่าธรรมเนียม Walk-in',qty:1,price:SURCHARGE}]);
    const vat = Math.round(total * 0.07 * 100) / 100;
    const grandTotal = Math.round((total + vat) * 100) / 100;
    db.prepare('INSERT INTO invoices (id,booking_id,tenant_id,invoice_no,amount,discount,subtotal,vat,service_charge,grand_total,payment_method,payment_amount,items) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(`inv_${uid()}`,bId,'walkin',invNo,total,0,total,vat,0,grandTotal,'เงินสด',total,items);

    addAudit('Walk-in booking (cash, auto-verified)', `${tenantName} — ${stallId}`, req.user.name);
    res.json({ ok: true, bookingId: bId, ticketQr: qr });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Pending slips
app.get('/api/bookings/pending-slips', auth(['manager','admin']), (req, res) => {
  const slips = db.prepare("SELECT b.*, u.name as tenant_name_full, md.name as market_day_name FROM bookings b LEFT JOIN users u ON b.tenant_id=u.id LEFT JOIN market_days md ON b.market_day_id=md.id WHERE b.slip_status='pending' ORDER BY b.created_at DESC").all();
  res.json(slips);
});

// ============================================================
// TICKETS
// ============================================================
app.get('/api/tickets', auth(), (req, res) => {
  let tickets;
  if (req.user.role === 'tenant') {
    tickets = db.prepare('SELECT t.*, md.name as market_day_name, md.date as market_day_date FROM tickets t LEFT JOIN market_days md ON t.market_day_id=md.id WHERE t.tenant_id=? ORDER BY t.issued_at DESC').all(req.user.id);
  } else {
    tickets = db.prepare('SELECT t.*, md.name as market_day_name, md.date as market_day_date, u.name as tenant_name FROM tickets t LEFT JOIN market_days md ON t.market_day_id=md.id LEFT JOIN users u ON t.tenant_id=u.id ORDER BY t.issued_at DESC').all();
  }
  res.json(tickets);
});

app.get('/api/tickets/today', auth(['inspector','manager','admin']), (req, res) => {
  const today = new Date().toISOString().split('T')[0];
  const tickets = db.prepare('SELECT t.*, md.name as market_day_name, u.name as tenant_name FROM tickets t LEFT JOIN market_days md ON t.market_day_id=md.id LEFT JOIN users u ON t.tenant_id=u.id WHERE md.date=? ORDER BY t.stall_id').all(today);
  res.json(tickets);
});

app.post('/api/tickets/scan', auth(['inspector','manager','admin']), (req, res) => {
  const { qrCode } = req.body;
  const ticket = db.prepare('SELECT t.*, md.date as market_day_date, md.name as market_day_name FROM tickets t LEFT JOIN market_days md ON t.market_day_id=md.id WHERE t.qr_code=?').get(qrCode);
  if (!ticket) return res.json({ valid: false, msg: 'ไม่พบ Ticket นี้ในระบบ' });
  const today = new Date().toISOString().split('T')[0];
  if (ticket.market_day_date !== today) return res.json({ valid: false, msg: `Ticket สำหรับวันที่ ${ticket.market_day_date} ไม่ใช่วันนี้` });
  if (ticket.scanned) return res.json({ valid: false, msg: `สแกนไปแล้วเมื่อ ${ticket.scanned_at}` });
  db.prepare("UPDATE tickets SET scanned=1, scanned_at=datetime('now','localtime') WHERE id=?").run(ticket.id);
  addAudit('Ticket scanned', `${ticket.qr_code} — ${ticket.stall_id}`, req.user.name);
  res.json({ valid: true, msg: `ผ่าน! แผง ${ticket.stall_id} — ${ticket.market_day_name}`, ticket });
});

// ============================================================
// INVOICES
// ============================================================
app.get('/api/invoices', auth(), (req, res) => {
  let invoices;
  if (req.user.role === 'tenant') {
    invoices = db.prepare('SELECT * FROM invoices WHERE tenant_id=? ORDER BY issued_at DESC').all(req.user.id);
  } else {
    invoices = db.prepare('SELECT i.*, u.name as tenant_name FROM invoices i LEFT JOIN users u ON i.tenant_id=u.id ORDER BY i.issued_at DESC').all();
  }
  invoices = invoices.map(i => ({ ...i, items: JSON.parse(i.items) }));
  res.json(invoices);
});

// Receipt HTML (for printing)
app.get('/api/invoices/:id/receipt', (req, res) => {
  const inv = db.prepare('SELECT i.*, u.name as tenant_name FROM invoices i LEFT JOIN users u ON i.tenant_id=u.id WHERE i.id=?').get(req.params.id);
  if (!inv) return res.status(404).json({ error: 'ไม่พบใบเสร็จ' });
  const company = db.prepare('SELECT * FROM company WHERE id=1').get();
  const items = JSON.parse(inv.items);
  const type = req.query.type || 'electronic'; // thermal or electronic

  if (type === 'thermal') {
    res.send(generateThermalReceipt(company, inv, items));
  } else {
    res.send(generateElectronicReceipt(company, inv, items));
  }
});

// ============================================================
// REFERRALS
// ============================================================
app.get('/api/referrals', auth(), (req, res) => {
  let refs;
  if (req.user.role === 'p2p') {
    refs = db.prepare('SELECT * FROM referrals WHERE submitted_by=? ORDER BY created_at DESC').all(req.user.id);
  } else {
    refs = db.prepare('SELECT r.*, u.name as submitter_name FROM referrals r LEFT JOIN users u ON r.submitted_by=u.id ORDER BY r.created_at DESC').all();
  }
  res.json(refs);
});

app.post('/api/referrals', auth(['p2p']), (req, res) => {
  const { refName, refPhone } = req.body;
  if (!refName || !refPhone) return res.status(400).json({ error: 'ข้อมูลไม่ครบ' });
  const id = `r_${uid()}`;
  db.prepare('INSERT INTO referrals (id,submitted_by,ref_name,ref_phone) VALUES (?,?,?,?)').run(id, req.user.id, refName, refPhone);
  addAudit('Referral submitted', `${refName} (${refPhone})`, req.user.name);
  res.json({ ok: true, id });
});

// ============================================================
// AUDIT LOG
// ============================================================
app.get('/api/audit', auth(['admin','manager']), (req, res) => {
  const logs = db.prepare('SELECT * FROM audit_log ORDER BY performed_at DESC LIMIT 100').all();
  res.json(logs);
});

// ============================================================
// COMPANY
// ============================================================
app.get('/api/company', auth(), (req, res) => {
  const c = db.prepare('SELECT * FROM company WHERE id=1').get();
  res.json(c);
});

app.put('/api/company', auth(['admin']), (req, res) => {
  const { name, full_name, branch, address, tax_id, phone } = req.body;
  db.prepare('UPDATE company SET name=?,full_name=?,branch=?,address=?,tax_id=?,phone=? WHERE id=1').run(name, full_name, branch, address, tax_id, phone);
  addAudit('Company info updated', '', req.user.name);
  res.json({ ok: true });
});

// ============================================================
// REPORTS
// ============================================================
app.get('/api/reports/summary', auth(['accountor','admin','manager']), (req, res) => {
  const totalRevenue = db.prepare("SELECT COALESCE(SUM(total),0) as total FROM bookings WHERE status='paid'").get().total;
  const byZone = db.prepare("SELECT substr(b.stall_id,1,2) as zone, z.name as zone_name, SUM(b.total) as total, COUNT(*) as count FROM bookings b LEFT JOIN zones z ON substr(b.stall_id,1,2)=z.id WHERE b.status='paid' GROUP BY zone").all();
  const byMethod = db.prepare("SELECT payment_method, SUM(total) as total, COUNT(*) as count FROM bookings WHERE status='paid' GROUP BY payment_method").all();
  const byDay = db.prepare("SELECT md.date, md.name, SUM(b.total) as total, COUNT(*) as count FROM bookings b LEFT JOIN market_days md ON b.market_day_id=md.id WHERE b.status='paid' GROUP BY b.market_day_id ORDER BY md.date DESC").all();
  const invoiceCount = db.prepare('SELECT COUNT(*) as c FROM invoices').get().c;
  res.json({ totalRevenue, byZone, byMethod, byDay, invoiceCount });
});

// ============================================================
// RECEIPT GENERATORS
// ============================================================
function generateThermalReceipt(company, inv, items) {
  const rows = items.map(i => `
    <tr><td>${i.desc}</td><td class="r">${Number(i.price).toFixed(2)}</td><td class="r">${i.qty}</td><td class="r">${(i.price*i.qty).toFixed(2)}</td></tr>
  `).join('');

  return `<!DOCTYPE html><html><head><meta charset="UTF-8">
<style>
  @media print { @page { size: 80mm auto; margin: 2mm; } body { margin: 0; } }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: 'Sarabun','Courier New',monospace; width: 300px; margin: 0 auto; padding: 10px; font-size: 12px; color: #222; }
  .center { text-align: center; }
  .bold { font-weight: bold; }
  .r { text-align: right; }
  .line { border-top: 1px dashed #999; margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 2px 0; vertical-align: top; }
  .big { font-size: 18px; font-weight: bold; }
  .header { margin-bottom: 8px; }
  .summary td { padding: 1px 0; }
  .total { font-size: 14px; font-weight: bold; border-top: 1px solid #222; padding-top: 4px; }
</style></head><body>
<div class="center header">
  <div class="big">ใบเสร็จ</div>
  <div class="big">${company.name}</div>
  <div>${company.full_name} ${company.branch}</div>
  <div>${company.address}</div>
  <div>เลขประจำตัวผู้เสียภาษี ${company.tax_id}</div>
  <div>${company.phone}</div>
</div>
<div class="line"></div>
<table><tr><td>วันและเวลา:</td><td class="r">${inv.issued_at}</td></tr>
<tr><td>เลขที่ใบเสร็จ:</td><td class="r">${inv.invoice_no}</td></tr></table>
<div class="line"></div>
<table><thead><tr><td class="bold">สินค้า</td><td class="bold r">ราคา</td><td class="bold r">จำนวน</td><td class="bold r">รวม</td></tr></thead>
<tbody>${rows}</tbody></table>
<div class="line"></div>
<table class="summary">
  <tr><td>รวม</td><td class="r">${inv.subtotal.toFixed(2)}</td></tr>
  <tr><td>ยอดรวมส่วนลด</td><td class="r">${inv.discount.toFixed(2)}</td></tr>
  <tr><td>เงินทอน</td><td class="r">0.00</td></tr>
  <tr><td>ยอดรวม</td><td class="r">${inv.subtotal.toFixed(2)}</td></tr>
  <tr><td>ภาษีมูลค่าเพิ่ม (7%)</td><td class="r">${inv.vat.toFixed(2)}</td></tr>
  <tr><td>ค่าบริการ</td><td class="r">${inv.service_charge.toFixed(2)}</td></tr>
  <tr class="total"><td class="bold">ยอดรวมทั้งหมด</td><td class="r bold">${inv.grand_total.toFixed(2)}</td></tr>
</table>
<div class="line"></div>
<table><tr><td>ประเภทการชำระเงิน:</td><td class="r">${inv.payment_method || 'โอนชำระ'}</td></tr>
<tr><td>โอนชำระ:</td><td class="r">${(inv.payment_amount||0).toFixed(2)}</td></tr>
<tr><td class="bold">ยอดชำระ:</td><td class="r bold">${(inv.payment_amount||0).toFixed(2)}</td></tr></table>
<div class="line"></div>
<div class="center" style="margin-top:8px;color:#666;">
  THANK YOU FOR CHOOSING ${company.name}<br>
  ขอบคุณที่ใช้บริการ
</div>
</body></html>`;
}

function generateElectronicReceipt(company, inv, items) {
  const rows = items.map(i => `
    <tr><td>${i.desc}</td><td class="r">${Number(i.price).toFixed(2)}</td><td class="c">${i.qty}</td><td class="r">${(i.price*i.qty).toFixed(2)}</td></tr>
  `).join('');

  return `<!DOCTYPE html><html><head><meta charset="UTF-8">
<style>
  @import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@300;400;600;700&display=swap');
  @media print { @page { size: A4; margin: 15mm; } }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: 'Sarabun', sans-serif; max-width: 700px; margin: 20px auto; padding: 40px; background: #fff; color: #333; border: 1px solid #ddd; }
  .header { text-align: center; margin-bottom: 24px; padding-bottom: 16px; border-bottom: 2px solid #333; }
  .header h1 { font-size: 28px; font-weight: 700; margin-bottom: 4px; letter-spacing: 4px; }
  .header h2 { font-size: 18px; font-weight: 400; margin-bottom: 12px; }
  .header p { font-size: 12px; color: #666; line-height: 1.6; }
  .meta { display: flex; justify-content: space-between; margin-bottom: 20px; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
  thead { border-bottom: 2px solid #333; }
  thead th { padding: 8px 4px; text-align: left; font-size: 12px; text-transform: uppercase; color: #888; font-weight: 600; }
  tbody td { padding: 10px 4px; border-bottom: 1px solid #eee; font-size: 13px; }
  .r { text-align: right; }
  .c { text-align: center; }
  .summary { width: 50%; margin-left: auto; }
  .summary td { padding: 4px 0; font-size: 13px; }
  .summary .total td { font-size: 18px; font-weight: 700; border-top: 2px solid #333; padding-top: 8px; }
  .payment { margin-top: 20px; padding: 16px; background: #f8f8f8; border-radius: 4px; font-size: 13px; }
  .footer { text-align: center; margin-top: 30px; font-size: 11px; color: #999; letter-spacing: 2px; }
</style></head><body>
<div class="header">
  <h1>${company.name}</h1>
  <h2>ใบเสร็จ</h2>
  <p>${company.full_name} ${company.branch}<br>
  ${company.address}<br>
  เลขประจำตัวผู้เสียภาษี: ${company.tax_id}</p>
</div>
<div class="meta">
  <div>วันและเวลา: ${inv.issued_at}</div>
  <div>เลขที่ใบเสร็จ: ${inv.invoice_no}</div>
</div>
<table>
  <thead><tr><th>รายการสินค้า (Description)</th><th class="r">ราคา (Price)</th><th class="c">จำนวน (Qty)</th><th class="r">รวม (Total)</th></tr></thead>
  <tbody>${rows}</tbody>
</table>
<table class="summary">
  <tr><td>รวม (Subtotal)</td><td class="r">${inv.subtotal.toFixed(2)}</td></tr>
  <tr><td>ยอดรวมส่วนลด (Discount)</td><td class="r">${inv.discount.toFixed(2)}</td></tr>
  <tr><td>เงินทอน (Change)</td><td class="r">0.00</td></tr>
  <tr><td>ยอดรวม (Amount)</td><td class="r">${inv.subtotal.toFixed(2)}</td></tr>
  <tr><td>ภาษีมูลค่าเพิ่ม (VAT 7%)</td><td class="r">${inv.vat.toFixed(2)}</td></tr>
  <tr><td>ค่าบริการ (Service Charge)</td><td class="r">${inv.service_charge.toFixed(2)}</td></tr>
  <tr class="total"><td>ยอดรวมทั้งหมด</td><td class="r">${inv.grand_total.toFixed(2)}</td></tr>
</table>
<div class="payment">
  <strong>ประเภทการชำระเงิน:</strong> ${inv.payment_method || 'โอนชำระ'}<br>
  โอนชำระ: ${(inv.payment_amount||0).toFixed(2)}<br>
  <strong>ยอดชำระ: ${(inv.payment_amount||0).toFixed(2)}</strong>
</div>
<div class="footer">
  ขอบคุณที่ใช้บริการ / Thank you for your business<br><br>
  THANK YOU FOR SHOPPING WITH ${company.name}
</div>
</body></html>`;
}

// ============================================================
// QUICK LOGIN LIST (for demo)
// ============================================================
app.get('/api/demo/quick-logins', (req, res) => {
  const users = db.prepare("SELECT id,name,email,role,mfa_enabled FROM users WHERE id IN ('u1','m1','a1','ac1','p1','i1')").all();
  res.json(users);
});

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ============================================================
// START SERVER
// ============================================================
app.listen(PORT, () => {
  console.log(`\n🏪 ระบบจัดการตลาด BUPS Market Management System`);
  console.log(`🌐 เปิดเบราว์เซอร์ไปที่: http://localhost:${PORT}`);
  console.log(`📋 Demo accounts (password: 1234, MFA: 000000):`);
  console.log(`   Tenant:    somchai@test.com`);
  console.log(`   Manager:   manager@test.com`);
  console.log(`   Admin:     admin@test.com`);
  console.log(`   Accountor: acc@test.com`);
  console.log(`   P2P:       p2p@test.com`);
  console.log(`   Inspector: insp@test.com\n`);
});
