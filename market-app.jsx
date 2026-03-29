import { useState, useEffect, useCallback, useMemo } from "react";

// ============================================================
// MOCK DATA & HELPERS
// ============================================================
const ROLES = {
  TENANT: "tenant",
  MANAGER: "manager",
  ADMIN: "admin",
  ACCOUNTOR: "accountor",
  P2P: "p2p",
  INSPECTOR: "inspector",
};

const ROLE_LABELS = {
  tenant: "Tenant (ผู้เช่า)",
  manager: "Manager (คนคุมตลาด)",
  admin: "Admin (ผู้บริหาร)",
  accountor: "Accountor (ฝ่ายบัญชี)",
  p2p: "P2P Referral",
  inspector: "Inspector (ตรวจหน้างาน)",
};

const ZONES = [
  { id: "Z1", name: "โซนอาหาร (Food Zone)", floor: "ชั้น 1", pricePerDay: 350 },
  { id: "Z2", name: "โซนแฟชั่น (Fashion Zone)", floor: "ชั้น 1", pricePerDay: 400 },
  { id: "Z3", name: "โซนของใช้ (General Zone)", floor: "ชั้น 2", pricePerDay: 300 },
  { id: "Z4", name: "โซนเครื่องดื่ม (Beverage Zone)", floor: "ชั้น 1", pricePerDay: 250 },
];

const generateStalls = () => {
  const stalls = [];
  ZONES.forEach((z) => {
    for (let i = 1; i <= 8; i++) {
      stalls.push({
        id: `${z.id}-S${i}`,
        zone: z.id,
        zoneName: z.name,
        number: `${z.id}-${String(i).padStart(2, "0")}`,
        pricePerDay: z.pricePerDay,
        status: "available",
      });
    }
  });
  return stalls;
};

const generateId = () => Math.random().toString(36).substr(2, 9);
const formatDate = (d) => new Date(d).toLocaleDateString("th-TH", { year: "numeric", month: "short", day: "numeric" });
const formatMoney = (n) => `฿${Number(n).toLocaleString("th-TH")}`;
const today = () => new Date().toISOString().split("T")[0];

const INITIAL_DATA = {
  users: [
    { id: "u1", name: "สมชาย ขายดี", email: "somchai@test.com", phone: "081-111-1111", role: "tenant", password: "1234", status: "approved", entitlements: ["Z1-S1", "Z1-S2", "Z2-S1"], createdAt: "2026-03-01" },
    { id: "u2", name: "วิชัย ค้าขาย", email: "wichai@test.com", phone: "081-222-2222", role: "tenant", password: "1234", status: "pending", entitlements: [], createdAt: "2026-03-25" },
    { id: "u3", name: "สุนิสา ใหม่", email: "sunisa@test.com", phone: "081-333-3333", role: "tenant", password: "1234", status: "approved", entitlements: ["Z3-S1"], createdAt: "2026-03-10" },
    { id: "m1", name: "ผจก.ประสิทธิ์", email: "manager@test.com", phone: "089-000-0001", role: "manager", password: "1234", status: "approved", mfa: true },
    { id: "a1", name: "แอดมิน สมศรี", email: "admin@test.com", phone: "089-000-0002", role: "admin", password: "1234", status: "approved", mfa: true },
    { id: "ac1", name: "บัญชี วิไล", email: "acc@test.com", phone: "089-000-0003", role: "accountor", password: "1234", status: "approved", mfa: true },
    { id: "p1", name: "P2P นิดา", email: "p2p@test.com", phone: "089-000-0004", role: "p2p", password: "1234", status: "approved" },
    { id: "i1", name: "ตรวจ สมบูรณ์", email: "insp@test.com", phone: "089-000-0005", role: "inspector", password: "1234", status: "approved" },
  ],
  stalls: generateStalls(),
  marketDays: [
    { id: "md1", date: "2026-03-29", name: "วันตลาดนัด 29 มี.ค.", status: "open", createdBy: "m1" },
    { id: "md2", date: "2026-03-30", name: "วันตลาดนัด 30 มี.ค.", status: "open", createdBy: "m1" },
    { id: "md3", date: "2026-04-05", name: "วันตลาดนัด 5 เม.ย.", status: "upcoming", createdBy: "m1" },
  ],
  bookings: [
    { id: "b1", tenantId: "u1", stallId: "Z1-S1", marketDayId: "md1", status: "paid", paymentMethod: "slip", slipUrl: "slip_somchai.jpg", slipStatus: "approved", amount: 350, surcharge: 0, total: 350, createdAt: "2026-03-27" },
    { id: "b2", tenantId: "u1", stallId: "Z2-S1", marketDayId: "md1", status: "pending_payment", paymentMethod: null, slipUrl: null, slipStatus: null, amount: 400, surcharge: 0, total: 400, createdAt: "2026-03-28" },
  ],
  tickets: [
    { id: "t1", bookingId: "b1", tenantId: "u1", stallId: "Z1-S1", marketDayId: "md1", qrCode: "TKT-2026-MD1-Z1S1-001", scanned: false, scannedAt: null, issuedAt: "2026-03-27" },
  ],
  invoices: [
    { id: "inv1", bookingId: "b1", tenantId: "u1", invoiceNo: "INV-2026-0001", amount: 350, vat: 24.5, total: 374.5, issuedAt: "2026-03-27", items: [{ desc: "ค่าเช่าแผง Z1-S1 วันที่ 29 มี.ค. 2569", qty: 1, price: 350 }] },
  ],
  referrals: [
    { id: "r1", submittedBy: "p1", refName: "ธนา ชวนขาย", refPhone: "099-999-9999", status: "pending", createdAt: "2026-03-28" },
  ],
  auditLog: [
    { id: "al1", action: "User approved", target: "สมชาย ขายดี", by: "ผจก.ประสิทธิ์", at: "2026-03-02T10:00:00" },
    { id: "al2", action: "Slip approved", target: "Booking b1", by: "ผจก.ประสิทธิ์", at: "2026-03-27T14:00:00" },
  ],
  company: {
    name: "BUPS",
    fullName: "บริษัท บียูพีเอส จำกัด",
    branch: "สาขา 00001",
    address: "169 ถนนพลพิชัย ตำบลหมากแข้ง อำเภอเมือง จังหวัดอุดรธานี 30131",
    taxId: "0135568012961",
    phone: "0-2748-1010-35",
  },
};

const loadData = () => {
  try {
    const saved = localStorage.getItem("marketAppData");
    return saved ? JSON.parse(saved) : { ...INITIAL_DATA };
  } catch { return { ...INITIAL_DATA }; }
};

// ============================================================
// ICON COMPONENTS
// ============================================================
const Icon = ({ name, size = 20 }) => {
  const icons = {
    home: <path d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-4 0a1 1 0 01-1-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 01-1 1" />,
    users: <path d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />,
    calendar: <path d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />,
    ticket: <path d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />,
    receipt: <path d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />,
    check: <path d="M5 13l4 4L19 7" />,
    x: <path d="M6 18L18 6M6 6l12 12" />,
    search: <path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />,
    qr: <><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3z" /><path d="M14 14h3v3h-3zM17 17h3v3h-3zM14 20h3v1h-3z" /></>,
    chart: <path d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />,
    upload: <path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />,
    store: <path d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />,
    money: <path d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />,
    logout: <path d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />,
    user: <path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />,
    shield: <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />,
    settings: <path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />,
    eye: <><path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></>,
    link: <path d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />,
    clip: <path d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />,
    plus: <path d="M12 4v16m8-8H4" />,
    grid: <path d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zm10 0a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zm10 0a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />,
    doc: <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />,
    download: <path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />,
    bell: <path d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />,
    map: <path d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L16 4m0 13V4m0 0L9 7" />,
    building: <path d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0H5m14 0h2m-2 0a2 2 0 01-2 2H7a2 2 0 01-2-2m0 0H3" />,
    list: <path d="M4 6h16M4 10h16M4 14h16M4 18h16" />,
    clock: <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />,
    walk: <path d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{icons[name]}</svg>
  );
};

// ============================================================
// SHARED UI COMPONENTS
// ============================================================
const Badge = ({ children, color = "gray" }) => {
  const colors = {
    green: "bg-emerald-100 text-emerald-800",
    red: "bg-red-100 text-red-800",
    yellow: "bg-amber-100 text-amber-800",
    blue: "bg-blue-100 text-blue-800",
    gray: "bg-gray-100 text-gray-700",
    purple: "bg-purple-100 text-purple-800",
    orange: "bg-orange-100 text-orange-800",
  };
  return <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${colors[color]}`}>{children}</span>;
};

const Card = ({ children, className = "" }) => (
  <div className={`bg-white rounded-xl shadow-sm border border-gray-100 p-5 ${className}`}>{children}</div>
);

const Button = ({ children, onClick, variant = "primary", size = "md", disabled = false, className = "" }) => {
  const base = "inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed";
  const variants = {
    primary: "bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm",
    success: "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm",
    danger: "bg-red-600 text-white hover:bg-red-700 shadow-sm",
    warning: "bg-amber-500 text-white hover:bg-amber-600 shadow-sm",
    outline: "border border-gray-300 text-gray-700 hover:bg-gray-50",
    ghost: "text-gray-600 hover:bg-gray-100",
  };
  const sizes = { sm: "px-3 py-1.5 text-sm", md: "px-4 py-2 text-sm", lg: "px-6 py-3 text-base" };
  return <button onClick={onClick} disabled={disabled} className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}>{children}</button>;
};

const StatCard = ({ icon, label, value, color = "indigo" }) => {
  const colors = { indigo: "bg-indigo-50 text-indigo-600", emerald: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600", red: "bg-red-50 text-red-600", blue: "bg-blue-50 text-blue-600", purple: "bg-purple-50 text-purple-600" };
  return (
    <Card>
      <div className="flex items-center gap-4">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${colors[color]}`}><Icon name={icon} /></div>
        <div><p className="text-sm text-gray-500">{label}</p><p className="text-2xl font-bold text-gray-900">{value}</p></div>
      </div>
    </Card>
  );
};

const Modal = ({ open, onClose, title, children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b"><h3 className="text-lg font-semibold">{title}</h3><button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg"><Icon name="x" size={18} /></button></div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
};

const EmptyState = ({ icon = "search", text }) => (
  <div className="flex flex-col items-center justify-center py-12 text-gray-400"><Icon name={icon} size={40} /><p className="mt-3 text-sm">{text}</p></div>
);

const StatusBadge = ({ status }) => {
  const map = {
    approved: { label: "อนุมัติแล้ว", color: "green" },
    pending: { label: "รอดำเนินการ", color: "yellow" },
    pending_payment: { label: "รอชำระเงิน", color: "yellow" },
    rejected: { label: "ถูกปฏิเสธ", color: "red" },
    paid: { label: "ชำระแล้ว", color: "green" },
    open: { label: "เปิด", color: "green" },
    upcoming: { label: "กำลังจะมา", color: "blue" },
    closed: { label: "ปิดแล้ว", color: "gray" },
    slip_uploaded: { label: "อัปโหลดสลิปแล้ว", color: "blue" },
    valid: { label: "ใช้ได้", color: "green" },
    invalid: { label: "ใช้ไม่ได้", color: "red" },
    used: { label: "ใช้แล้ว", color: "gray" },
  };
  const s = map[status] || { label: status, color: "gray" };
  return <Badge color={s.color}>{s.label}</Badge>;
};

// ============================================================
// SIDEBAR NAVIGATION
// ============================================================
const Sidebar = ({ role, page, setPage, user, onLogout }) => {
  const navItems = {
    tenant: [
      { id: "dashboard", icon: "home", label: "Dashboard" },
      { id: "book", icon: "store", label: "จองแผง (Book Stalls)" },
      { id: "payment", icon: "money", label: "ชำระเงิน (Payment)" },
      { id: "tickets", icon: "ticket", label: "ตั๋วของฉัน (My Tickets)" },
      { id: "invoices", icon: "receipt", label: "ใบแจ้งหนี้ (My Invoices)" },
      { id: "profile", icon: "user", label: "โปรไฟล์ (Profile)" },
    ],
    manager: [
      { id: "dashboard", icon: "home", label: "Staff Dashboard" },
      { id: "approve", icon: "users", label: "อนุมัติสมาชิก (Approve)" },
      { id: "entitlements", icon: "shield", label: "สิทธิ์แผง (Entitlements)" },
      { id: "marketdays", icon: "calendar", label: "วันตลาด (Market Days)" },
      { id: "verify", icon: "check", label: "ตรวจสลิป (Verify Slips)" },
      { id: "walkin", icon: "walk", label: "Walk-in" },
    ],
    admin: [
      { id: "dashboard", icon: "home", label: "Staff Dashboard" },
      { id: "approve", icon: "users", label: "อนุมัติสมาชิก (Approve)" },
      { id: "entitlements", icon: "shield", label: "สิทธิ์แผง (Entitlements)" },
      { id: "marketdays", icon: "calendar", label: "วันตลาด (Market Days)" },
      { id: "verify", icon: "check", label: "ตรวจสลิป (Verify Slips)" },
      { id: "walkin", icon: "walk", label: "Walk-in" },
      { id: "markets", icon: "map", label: "ตลาด/โซน (Markets)" },
      { id: "stallmgmt", icon: "grid", label: "จัดการแผง (Stalls)" },
      { id: "usermgmt", icon: "users", label: "จัดการผู้ใช้ (Users)" },
      { id: "company", icon: "building", label: "ข้อมูลบริษัท (Company)" },
      { id: "audit", icon: "list", label: "Audit Log" },
    ],
    accountor: [
      { id: "dashboard", icon: "home", label: "Dashboard" },
      { id: "reports", icon: "chart", label: "รายงาน (Reports)" },
      { id: "export", icon: "download", label: "ส่งออก (Export)" },
      { id: "taxinvoices", icon: "receipt", label: "ใบกำกับภาษี (Tax Inv.)" },
    ],
    p2p: [
      { id: "dashboard", icon: "home", label: "Dashboard" },
      { id: "submit", icon: "plus", label: "ส่ง Referral (Submit)" },
      { id: "track", icon: "eye", label: "ติดตามสถานะ (Track)" },
    ],
    inspector: [
      { id: "dashboard", icon: "home", label: "Dashboard" },
      { id: "scan", icon: "qr", label: "สแกน QR (Scan)" },
      { id: "todaylist", icon: "list", label: "รายการวันนี้ (Today)" },
    ],
  };

  const items = navItems[role] || [];
  const roleColors = {
    tenant: "from-emerald-600 to-emerald-700",
    manager: "from-amber-600 to-amber-700",
    admin: "from-indigo-600 to-indigo-700",
    accountor: "from-blue-600 to-blue-700",
    p2p: "from-pink-600 to-pink-700",
    inspector: "from-orange-600 to-orange-700",
  };

  return (
    <aside className={`w-64 min-h-screen bg-gradient-to-b ${roleColors[role]} text-white flex flex-col`}>
      <div className="p-5 border-b border-white/20">
        <h1 className="text-xl font-bold flex items-center gap-2"><Icon name="store" size={24} /> ระบบตลาด</h1>
        <p className="text-xs mt-1 text-white/70">{ROLE_LABELS[role]}</p>
      </div>
      <div className="p-3 mx-3 mt-3 bg-white/10 rounded-lg">
        <p className="text-sm font-medium truncate">{user?.name}</p>
        <p className="text-xs text-white/60 truncate">{user?.email}</p>
      </div>
      <nav className="flex-1 mt-4 px-3 space-y-1">
        {items.map((item) => (
          <button key={item.id} onClick={() => setPage(item.id)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${page === item.id ? "bg-white/25 font-medium" : "hover:bg-white/10 text-white/80"}`}>
            <Icon name={item.icon} size={18} />{item.label}
          </button>
        ))}
      </nav>
      <div className="p-3 mt-auto">
        <button onClick={onLogout} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm hover:bg-white/10 text-white/80"><Icon name="logout" size={18} />ออกจากระบบ (Logout)</button>
      </div>
    </aside>
  );
};

// ============================================================
// AUTH PAGES
// ============================================================
const LoginPage = ({ data, onLogin, onGoSignup }) => {
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [mfa, setMfa] = useState("");
  const [step, setStep] = useState("login");
  const [err, setErr] = useState("");
  const [pendingUser, setPendingUser] = useState(null);

  const handleLogin = () => {
    const u = data.users.find((u) => u.email === email && u.password === pass);
    if (!u) { setErr("อีเมลหรือรหัสผ่านไม่ถูกต้อง"); return; }
    if (u.mfa) { setPendingUser(u); setStep("mfa"); setErr(""); return; }
    onLogin(u);
  };

  const handleMfa = () => {
    if (mfa === "000000" || mfa.length === 6) { onLogin(pendingUser); }
    else { setErr("รหัส MFA ไม่ถูกต้อง (ทดลอง: 000000)"); }
  };

  // Quick login buttons for demo
  const quickLogins = data.users.filter((u) => ["u1", "m1", "a1", "ac1", "p1", "i1"].includes(u.id));

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-emerald-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg"><Icon name="store" size={32} /></div>
          <h1 className="text-3xl font-bold text-gray-900">ระบบจัดการตลาด</h1>
          <p className="text-gray-500 mt-1">Market Management System</p>
        </div>

        <Card>
          {step === "login" ? (
            <>
              <h2 className="text-lg font-semibold mb-4">เข้าสู่ระบบ (Sign In)</h2>
              {err && <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg mb-3">{err}</div>}
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">อีเมล (Email)</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" placeholder="email@example.com" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">รหัสผ่าน (Password)</label>
                  <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" placeholder="****" onKeyDown={(e) => e.key === "Enter" && handleLogin()} />
                </div>
                <Button onClick={handleLogin} className="w-full">เข้าสู่ระบบ (Login)</Button>
                <Button onClick={onGoSignup} variant="outline" className="w-full">สมัครสมาชิกใหม่ (Sign Up)</Button>
              </div>
              <div className="mt-6 pt-4 border-t">
                <p className="text-xs text-gray-500 mb-3 text-center">⚡ Quick Login (Demo) — รหัสผ่าน: 1234</p>
                <div className="grid grid-cols-2 gap-2">
                  {quickLogins.map((u) => (
                    <button key={u.id} onClick={() => { if (u.mfa) { setPendingUser(u); setStep("mfa"); } else onLogin(u); }} className="text-left px-3 py-2 border rounded-lg text-xs hover:bg-gray-50 transition">
                      <span className="font-medium block truncate">{u.name}</span>
                      <span className="text-gray-400">{ROLE_LABELS[u.role]?.split(" ")[0]}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-lg font-semibold mb-4">ยืนยัน MFA</h2>
              <p className="text-sm text-gray-500 mb-4">กรุณากรอกรหัส 6 หลักจาก Authenticator App</p>
              {err && <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg mb-3">{err}</div>}
              <input value={mfa} onChange={(e) => setMfa(e.target.value)} maxLength={6} className="w-full border rounded-lg px-3 py-3 text-center text-2xl tracking-[0.5em] font-mono focus:ring-2 focus:ring-indigo-500 outline-none" placeholder="000000" onKeyDown={(e) => e.key === "Enter" && handleMfa()} />
              <p className="text-xs text-gray-400 mt-2 text-center">Demo: กรอก 000000</p>
              <div className="flex gap-2 mt-4">
                <Button onClick={() => { setStep("login"); setErr(""); }} variant="outline" className="flex-1">กลับ</Button>
                <Button onClick={handleMfa} className="flex-1">ยืนยัน</Button>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
};

const SignupPage = ({ onSignup, onBack }) => {
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", confirm: "" });
  const [err, setErr] = useState("");
  const [ok, setOk] = useState(false);

  const handleSubmit = () => {
    if (!form.name || !form.email || !form.phone || !form.password) { setErr("กรุณากรอกข้อมูลให้ครบ"); return; }
    if (form.password !== form.confirm) { setErr("รหัสผ่านไม่ตรงกัน"); return; }
    onSignup({ ...form, id: `u_${generateId()}`, role: "tenant", status: "pending", entitlements: [], createdAt: today() });
    setOk(true);
  };

  if (ok) return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-emerald-50 flex items-center justify-center p-4">
      <Card className="max-w-md w-full text-center">
        <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4"><Icon name="check" size={32} /></div>
        <h2 className="text-xl font-bold mb-2">สมัครสำเร็จ!</h2>
        <p className="text-gray-500 text-sm mb-6">บัญชีของคุณอยู่ระหว่างรอการอนุมัติจาก Staff กรุณารอการตอบกลับ</p>
        <Button onClick={onBack}>กลับหน้า Login</Button>
      </Card>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-emerald-50 flex items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <h2 className="text-xl font-bold mb-4">สมัครสมาชิก (Sign Up)</h2>
        <p className="text-sm text-gray-500 mb-4">สำหรับ Tenant (ผู้เช่าแผง) — หลังสมัครต้องรอ Staff อนุมัติก่อนจึงจะจองแผงได้</p>
        {err && <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg mb-3">{err}</div>}
        <div className="space-y-3">
          {[
            { key: "name", label: "ชื่อ-นามสกุล", placeholder: "สมชาย ใจดี" },
            { key: "email", label: "อีเมล", placeholder: "email@example.com", type: "email" },
            { key: "phone", label: "เบอร์โทร", placeholder: "081-xxx-xxxx" },
            { key: "password", label: "รหัสผ่าน", placeholder: "****", type: "password" },
            { key: "confirm", label: "ยืนยันรหัสผ่าน", placeholder: "****", type: "password" },
          ].map((f) => (
            <div key={f.key}>
              <label className="block text-sm font-medium text-gray-700 mb-1">{f.label}</label>
              <input type={f.type || "text"} value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" placeholder={f.placeholder} />
            </div>
          ))}
          <Button onClick={handleSubmit} className="w-full">สมัครสมาชิก</Button>
          <Button onClick={onBack} variant="outline" className="w-full">กลับหน้า Login</Button>
        </div>
      </Card>
    </div>
  );
};

// ============================================================
// TENANT PAGES
// ============================================================
const TenantDashboard = ({ data, user }) => {
  const myBookings = data.bookings.filter((b) => b.tenantId === user.id);
  const myTickets = data.tickets.filter((t) => t.tenantId === user.id);
  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">สวัสดี, {user.name} 👋</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <StatCard icon="store" label="จำนวนจอง" value={myBookings.length} color="indigo" />
        <StatCard icon="ticket" label="ตั๋วที่ได้รับ" value={myTickets.length} color="emerald" />
        <StatCard icon="money" label="รอชำระ" value={myBookings.filter((b) => b.status === "pending_payment").length} color="amber" />
      </div>
      {user.status === "pending" && (
        <Card className="border-amber-200 bg-amber-50 mb-4">
          <div className="flex items-center gap-3">
            <Icon name="clock" size={24} />
            <div><p className="font-semibold text-amber-800">บัญชีของคุณยังรอการอนุมัติ</p><p className="text-sm text-amber-600">คุณจะยังจองแผงไม่ได้จนกว่า Staff จะอนุมัติบัญชี</p></div>
          </div>
        </Card>
      )}
      {user.entitlements?.length > 0 && (
        <Card className="mb-4">
          <h3 className="font-semibold mb-3">แผงที่ได้รับสิทธิ์ (Entitlements)</h3>
          <div className="flex flex-wrap gap-2">
            {user.entitlements.map((s) => <Badge key={s} color="blue">{s}</Badge>)}
          </div>
        </Card>
      )}
      {myBookings.length > 0 && (
        <Card>
          <h3 className="font-semibold mb-3">การจองล่าสุด</h3>
          <div className="space-y-2">
            {myBookings.slice(-5).reverse().map((b) => {
              const md = data.marketDays.find((m) => m.id === b.marketDayId);
              return (
                <div key={b.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="text-sm font-medium">แผง {b.stallId}</p>
                    <p className="text-xs text-gray-500">{md?.name} — {formatMoney(b.total)}</p>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
};

const BookStalls = ({ data, setData, user }) => {
  const [selectedDay, setSelectedDay] = useState(null);
  const openDays = data.marketDays.filter((d) => d.status === "open" || d.status === "upcoming");

  if (user.status !== "approved") {
    return <Card className="border-amber-200 bg-amber-50"><div className="flex items-center gap-3"><Icon name="clock" /><p className="text-amber-800">บัญชีของคุณยังไม่ได้รับการอนุมัติ ไม่สามารถจองแผงได้</p></div></Card>;
  }
  if (!user.entitlements?.length) {
    return <Card className="border-blue-200 bg-blue-50"><div className="flex items-center gap-3"><Icon name="shield" /><p className="text-blue-800">คุณยังไม่ได้รับสิทธิ์แผง กรุณาติดต่อ Staff</p></div></Card>;
  }

  const handleBook = (stallId) => {
    const stall = data.stalls.find((s) => s.id === stallId);
    const newBooking = {
      id: `b_${generateId()}`, tenantId: user.id, stallId, marketDayId: selectedDay,
      status: "pending_payment", paymentMethod: null, slipUrl: null, slipStatus: null,
      amount: stall.pricePerDay, surcharge: 0, total: stall.pricePerDay, createdAt: today(),
    };
    setData({ ...data, bookings: [...data.bookings, newBooking] });
  };

  const bookedStalls = data.bookings.filter((b) => b.marketDayId === selectedDay && b.status !== "rejected").map((b) => b.stallId);

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">จองแผง (Book Stalls)</h2>
      <Card className="mb-4">
        <h3 className="font-semibold mb-3">เลือกวันตลาด</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {openDays.map((d) => (
            <button key={d.id} onClick={() => setSelectedDay(d.id)} className={`p-3 rounded-lg border text-left transition ${selectedDay === d.id ? "border-indigo-500 bg-indigo-50" : "hover:border-gray-300"}`}>
              <p className="font-medium text-sm">{d.name}</p>
              <p className="text-xs text-gray-500">{formatDate(d.date)}</p>
              <StatusBadge status={d.status} />
            </button>
          ))}
        </div>
      </Card>

      {selectedDay && (
        <Card>
          <h3 className="font-semibold mb-3">แผงที่จองได้ (เฉพาะแผงที่ได้รับสิทธิ์)</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {user.entitlements.map((stallId) => {
              const stall = data.stalls.find((s) => s.id === stallId);
              if (!stall) return null;
              const isBooked = bookedStalls.includes(stallId);
              const myBooked = data.bookings.find((b) => b.stallId === stallId && b.marketDayId === selectedDay && b.tenantId === user.id);
              return (
                <div key={stallId} className={`p-3 rounded-lg border text-center ${isBooked ? "bg-gray-100 border-gray-200" : "bg-white hover:border-indigo-300"}`}>
                  <p className="font-mono text-sm font-bold">{stall.number}</p>
                  <p className="text-xs text-gray-500">{stall.zoneName?.split(" ")[0]}</p>
                  <p className="text-sm font-semibold text-indigo-600 my-1">{formatMoney(stall.pricePerDay)}/วัน</p>
                  {myBooked ? <Badge color="blue">จองแล้ว</Badge> : isBooked ? <Badge color="gray">ไม่ว่าง</Badge> : (
                    <Button size="sm" onClick={() => handleBook(stallId)}>จอง</Button>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
};

const PaymentPage = ({ data, setData, user }) => {
  const pending = data.bookings.filter((b) => b.tenantId === user.id && (b.status === "pending_payment" || b.slipStatus === "rejected"));

  const handleUploadSlip = (bookingId) => {
    setData({
      ...data,
      bookings: data.bookings.map((b) =>
        b.id === bookingId ? { ...b, status: "slip_uploaded", slipUrl: `slip_${generateId()}.jpg`, slipStatus: "pending", paymentMethod: "slip" } : b
      ),
    });
  };

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">ชำระเงิน (Payment)</h2>
      {pending.length === 0 ? (
        <EmptyState icon="money" text="ไม่มีรายการที่ต้องชำระเงิน" />
      ) : (
        <div className="space-y-4">
          {pending.map((b) => {
            const md = data.marketDays.find((m) => m.id === b.marketDayId);
            return (
              <Card key={b.id}>
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-semibold">แผง {b.stallId}</p>
                    <p className="text-sm text-gray-500">{md?.name} — {formatDate(md?.date)}</p>
                    <p className="text-lg font-bold text-indigo-600 mt-1">{formatMoney(b.total)}</p>
                    {b.surcharge > 0 && <p className="text-xs text-amber-600">+ ค่าธรรมเนียม Walk-in {formatMoney(b.surcharge)}</p>}
                  </div>
                  <StatusBadge status={b.slipStatus === "rejected" ? "rejected" : b.status} />
                </div>
                {b.slipStatus === "rejected" && (
                  <div className="mt-3 p-3 bg-red-50 rounded-lg text-sm text-red-700">สลิปถูกปฏิเสธ กรุณาอัปโหลดใหม่</div>
                )}
                <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm font-medium mb-2">ข้อมูลการโอน:</p>
                  <p className="text-xs text-gray-600">ธนาคาร: กสิกรไทย (KBANK)</p>
                  <p className="text-xs text-gray-600">เลขที่บัญชี: 123-4-56789-0</p>
                  <p className="text-xs text-gray-600">ชื่อบัญชี: บจก. บียูพีเอส</p>
                  <Button onClick={() => handleUploadSlip(b.id)} className="mt-3 w-full" variant={b.slipStatus === "rejected" ? "warning" : "primary"}>
                    <Icon name="upload" size={16} />{b.slipStatus === "rejected" ? "อัปโหลดสลิปใหม่" : "อัปโหลดสลิป"}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

const MyTickets = ({ data, user }) => {
  const tickets = data.tickets.filter((t) => t.tenantId === user.id);
  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">ตั๋วของฉัน (My Tickets)</h2>
      {tickets.length === 0 ? <EmptyState icon="ticket" text="ยังไม่มีตั๋ว — ตั๋วจะออกเมื่อชำระเงินเรียบร้อย" /> : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {tickets.map((t) => {
            const md = data.marketDays.find((m) => m.id === t.marketDayId);
            return (
              <Card key={t.id} className="border-2 border-dashed border-indigo-200">
                <div className="text-center">
                  <div className="w-32 h-32 bg-gray-100 rounded-xl mx-auto flex items-center justify-center mb-3 border">
                    <div className="text-center"><Icon name="qr" size={48} /><p className="text-[8px] mt-1 font-mono">{t.qrCode}</p></div>
                  </div>
                  <p className="font-bold text-lg">แผง {t.stallId}</p>
                  <p className="text-sm text-gray-500">{md?.name}</p>
                  <p className="text-xs text-gray-400 mt-1">ออกเมื่อ: {formatDate(t.issuedAt)}</p>
                  <div className="mt-2">{t.scanned ? <Badge color="gray">สแกนแล้ว {t.scannedAt && `(${new Date(t.scannedAt).toLocaleTimeString("th-TH")})`}</Badge> : <Badge color="green">ใช้ได้</Badge>}</div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

const MyInvoices = ({ data, user }) => {
  const invoices = data.invoices.filter((i) => i.tenantId === user.id);
  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">ใบแจ้งหนี้ (My Invoices)</h2>
      {invoices.length === 0 ? <EmptyState icon="receipt" text="ยังไม่มีใบแจ้งหนี้" /> : (
        <div className="space-y-4">
          {invoices.map((inv) => (
            <Card key={inv.id}>
              <div className="flex justify-between items-start mb-4">
                <div>
                  <p className="font-bold text-lg">{inv.invoiceNo}</p>
                  <p className="text-sm text-gray-500">วันที่ออก: {formatDate(inv.issuedAt)}</p>
                </div>
                <Badge color="green">ออกแล้ว</Badge>
              </div>
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50"><tr><th className="text-left p-2">รายการ</th><th className="text-right p-2">จำนวน</th><th className="text-right p-2">ราคา</th></tr></thead>
                  <tbody>
                    {inv.items.map((it, idx) => <tr key={idx} className="border-t"><td className="p-2">{it.desc}</td><td className="text-right p-2">{it.qty}</td><td className="text-right p-2">{formatMoney(it.price)}</td></tr>)}
                  </tbody>
                  <tfoot className="bg-gray-50 font-medium">
                    <tr className="border-t"><td className="p-2" colSpan={2}>ราคาก่อน VAT</td><td className="text-right p-2">{formatMoney(inv.amount)}</td></tr>
                    <tr><td className="p-2" colSpan={2}>VAT 7%</td><td className="text-right p-2">{formatMoney(inv.vat)}</td></tr>
                    <tr className="text-indigo-700 font-bold"><td className="p-2" colSpan={2}>รวมทั้งสิ้น</td><td className="text-right p-2">{formatMoney(inv.total)}</td></tr>
                  </tfoot>
                </table>
              </div>
              <div className="mt-3 text-xs text-gray-400">
                <p>{data.company.fullName} | สาขา: {data.company.branch}</p>
                <p>เลขผู้เสียภาษี: {data.company.taxId}</p>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

const ProfilePage = ({ user }) => (
  <div>
    <h2 className="text-2xl font-bold mb-6">โปรไฟล์ (Profile)</h2>
    <Card>
      <div className="flex items-center gap-4 mb-6">
        <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-600 text-xl font-bold">{user.name?.[0]}</div>
        <div><p className="text-xl font-bold">{user.name}</p><StatusBadge status={user.status} /></div>
      </div>
      <div className="space-y-3">
        {[{ l: "อีเมล", v: user.email }, { l: "เบอร์โทร", v: user.phone }, { l: "Role", v: ROLE_LABELS[user.role] }, { l: "สมัครเมื่อ", v: user.createdAt ? formatDate(user.createdAt) : "-" }].map((r) => (
          <div key={r.l} className="flex justify-between py-2 border-b last:border-0"><span className="text-gray-500 text-sm">{r.l}</span><span className="text-sm font-medium">{r.v}</span></div>
        ))}
      </div>
    </Card>
  </div>
);

// ============================================================
// MANAGER / ADMIN PAGES
// ============================================================
const StaffDashboard = ({ data }) => {
  const pendingUsers = data.users.filter((u) => u.status === "pending").length;
  const pendingSlips = data.bookings.filter((b) => b.slipStatus === "pending").length;
  const openDays = data.marketDays.filter((d) => d.status === "open").length;
  const totalRevenue = data.bookings.filter((b) => b.status === "paid").reduce((s, b) => s + b.total, 0);
  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Staff Dashboard</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard icon="users" label="รอ Approve" value={pendingUsers} color="amber" />
        <StatCard icon="receipt" label="สลิปรอตรวจ" value={pendingSlips} color="red" />
        <StatCard icon="calendar" label="Market Day เปิด" value={openDays} color="emerald" />
        <StatCard icon="money" label="รายได้รวม" value={formatMoney(totalRevenue)} color="indigo" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <h3 className="font-semibold mb-3">สมาชิกรอ Approve ล่าสุด</h3>
          {data.users.filter((u) => u.status === "pending").length === 0 ? <p className="text-sm text-gray-400">ไม่มี</p> : (
            data.users.filter((u) => u.status === "pending").slice(0, 5).map((u) => (
              <div key={u.id} className="flex justify-between items-center py-2 border-b last:border-0">
                <div><p className="text-sm font-medium">{u.name}</p><p className="text-xs text-gray-400">{u.email}</p></div>
                <StatusBadge status="pending" />
              </div>
            ))
          )}
        </Card>
        <Card>
          <h3 className="font-semibold mb-3">สลิปรอตรวจล่าสุด</h3>
          {data.bookings.filter((b) => b.slipStatus === "pending").length === 0 ? <p className="text-sm text-gray-400">ไม่มี</p> : (
            data.bookings.filter((b) => b.slipStatus === "pending").slice(0, 5).map((b) => {
              const t = data.users.find((u) => u.id === b.tenantId);
              return (
                <div key={b.id} className="flex justify-between items-center py-2 border-b last:border-0">
                  <div><p className="text-sm font-medium">{t?.name} — แผง {b.stallId}</p><p className="text-xs text-gray-400">{formatMoney(b.total)}</p></div>
                  <Badge color="yellow">รอตรวจ</Badge>
                </div>
              );
            })
          )}
        </Card>
      </div>
    </div>
  );
};

const ApproveMembers = ({ data, setData, user: currentUser }) => {
  const pending = data.users.filter((u) => u.status === "pending" && u.role === "tenant");

  const handleApprove = (uid) => {
    setData({
      ...data,
      users: data.users.map((u) => u.id === uid ? { ...u, status: "approved" } : u),
      auditLog: [...data.auditLog, { id: `al_${generateId()}`, action: "User approved", target: data.users.find((u) => u.id === uid)?.name, by: currentUser.name, at: new Date().toISOString() }],
    });
  };
  const handleReject = (uid) => {
    setData({
      ...data,
      users: data.users.map((u) => u.id === uid ? { ...u, status: "rejected" } : u),
      auditLog: [...data.auditLog, { id: `al_${generateId()}`, action: "User rejected", target: data.users.find((u) => u.id === uid)?.name, by: currentUser.name, at: new Date().toISOString() }],
    });
  };

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">อนุมัติสมาชิก (Approve Members)</h2>
      {pending.length === 0 ? <EmptyState icon="users" text="ไม่มีสมาชิกรอ Approve" /> : (
        <div className="space-y-3">
          {pending.map((u) => (
            <Card key={u.id}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold">{u.name}</p>
                  <p className="text-sm text-gray-500">{u.email} | {u.phone}</p>
                  <p className="text-xs text-gray-400">สมัครเมื่อ: {formatDate(u.createdAt)}</p>
                </div>
                <div className="flex gap-2">
                  <Button onClick={() => handleApprove(u.id)} variant="success" size="sm"><Icon name="check" size={14} />อนุมัติ</Button>
                  <Button onClick={() => handleReject(u.id)} variant="danger" size="sm"><Icon name="x" size={14} />ปฏิเสธ</Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

const EntitlementsPage = ({ data, setData }) => {
  const [selectedUser, setSelectedUser] = useState(null);
  const tenants = data.users.filter((u) => u.role === "tenant" && u.status === "approved");

  const toggleEntitlement = (userId, stallId) => {
    setData({
      ...data,
      users: data.users.map((u) => {
        if (u.id !== userId) return u;
        const ent = u.entitlements || [];
        return { ...u, entitlements: ent.includes(stallId) ? ent.filter((e) => e !== stallId) : [...ent, stallId] };
      }),
    });
  };

  const sel = tenants.find((u) => u.id === selectedUser);

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">กำหนดสิทธิ์แผง (Entitlements)</h2>
      <Card className="mb-4">
        <h3 className="font-semibold mb-3">เลือก Tenant</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {tenants.map((u) => (
            <button key={u.id} onClick={() => setSelectedUser(u.id)} className={`p-3 rounded-lg border text-left text-sm transition ${selectedUser === u.id ? "border-indigo-500 bg-indigo-50" : "hover:border-gray-300"}`}>
              <p className="font-medium">{u.name}</p>
              <p className="text-xs text-gray-400">สิทธิ์: {u.entitlements?.length || 0} แผง</p>
            </button>
          ))}
        </div>
      </Card>
      {sel && (
        <Card>
          <h3 className="font-semibold mb-3">กำหนดแผงสำหรับ {sel.name}</h3>
          {ZONES.map((z) => (
            <div key={z.id} className="mb-4">
              <p className="text-sm font-medium text-gray-700 mb-2">{z.name} — {z.floor}</p>
              <div className="flex flex-wrap gap-2">
                {data.stalls.filter((s) => s.zone === z.id).map((s) => {
                  const has = sel.entitlements?.includes(s.id);
                  return (
                    <button key={s.id} onClick={() => toggleEntitlement(sel.id, s.id)} className={`px-3 py-1.5 rounded-lg text-xs font-mono transition border ${has ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-gray-600 hover:border-indigo-300"}`}>
                      {s.number}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
};

const MarketDaysPage = ({ data, setData, user }) => {
  const [showAdd, setShowAdd] = useState(false);
  const [newDay, setNewDay] = useState({ date: "", name: "" });

  const handleAdd = () => {
    if (!newDay.date || !newDay.name) return;
    setData({
      ...data,
      marketDays: [...data.marketDays, { id: `md_${generateId()}`, date: newDay.date, name: newDay.name, status: "upcoming", createdBy: user.id }],
    });
    setNewDay({ date: "", name: "" });
    setShowAdd(false);
  };

  const toggleStatus = (mdId, newStatus) => {
    setData({ ...data, marketDays: data.marketDays.map((d) => d.id === mdId ? { ...d, status: newStatus } : d) });
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold">วันตลาด (Market Days)</h2>
        <Button onClick={() => setShowAdd(true)}><Icon name="plus" size={16} />เพิ่มวัน</Button>
      </div>
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="เพิ่มวันตลาดใหม่">
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium mb-1">วันที่</label>
            <input type="date" value={newDay.date} onChange={(e) => setNewDay({ ...newDay, date: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">ชื่อวัน</label>
            <input value={newDay.name} onChange={(e) => setNewDay({ ...newDay, name: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="วันตลาดนัด..." />
          </div>
          <Button onClick={handleAdd} className="w-full">เพิ่ม</Button>
        </div>
      </Modal>
      <div className="space-y-3">
        {data.marketDays.map((d) => (
          <Card key={d.id}>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">{d.name}</p>
                <p className="text-sm text-gray-500">{formatDate(d.date)}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={d.status} />
                {d.status === "upcoming" && <Button size="sm" variant="success" onClick={() => toggleStatus(d.id, "open")}>เปิด</Button>}
                {d.status === "open" && <Button size="sm" variant="danger" onClick={() => toggleStatus(d.id, "closed")}>ปิด</Button>}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

const VerifySlips = ({ data, setData, user: currentUser }) => {
  const pending = data.bookings.filter((b) => b.slipStatus === "pending");

  const handleVerify = (bookingId, approved) => {
    const booking = data.bookings.find((b) => b.id === bookingId);
    let newTickets = [...data.tickets];
    let newInvoices = [...data.invoices];

    if (approved && booking) {
      const tId = `t_${generateId()}`;
      newTickets.push({
        id: tId, bookingId, tenantId: booking.tenantId, stallId: booking.stallId,
        marketDayId: booking.marketDayId, qrCode: `TKT-${Date.now()}-${booking.stallId}`,
        scanned: false, scannedAt: null, issuedAt: today(),
      });
      const invNo = `INV-2026-${String(data.invoices.length + 1).padStart(4, "0")}`;
      const md = data.marketDays.find((m) => m.id === booking.marketDayId);
      newInvoices.push({
        id: `inv_${generateId()}`, bookingId, tenantId: booking.tenantId, invoiceNo: invNo,
        amount: booking.total, vat: Math.round(booking.total * 0.07 * 100) / 100,
        total: Math.round(booking.total * 1.07 * 100) / 100, issuedAt: today(),
        items: [{ desc: `ค่าเช่าแผง ${booking.stallId} — ${md?.name || ""}`, qty: 1, price: booking.total }],
      });
    }

    setData({
      ...data,
      bookings: data.bookings.map((b) => b.id === bookingId ? { ...b, status: approved ? "paid" : "pending_payment", slipStatus: approved ? "approved" : "rejected" } : b),
      tickets: newTickets,
      invoices: newInvoices,
      auditLog: [...data.auditLog, { id: `al_${generateId()}`, action: approved ? "Slip approved" : "Slip rejected", target: `Booking ${bookingId}`, by: currentUser.name, at: new Date().toISOString() }],
    });
  };

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">ตรวจสลิป (Verify Slips)</h2>
      {pending.length === 0 ? <EmptyState icon="check" text="ไม่มีสลิปรอตรวจ" /> : (
        <div className="space-y-3">
          {pending.map((b) => {
            const tenant = data.users.find((u) => u.id === b.tenantId);
            const md = data.marketDays.find((m) => m.id === b.marketDayId);
            return (
              <Card key={b.id}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold">{tenant?.name} — แผง {b.stallId}</p>
                    <p className="text-sm text-gray-500">{md?.name} | {formatMoney(b.total)}</p>
                    <p className="text-xs text-gray-400">สลิป: {b.slipUrl}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={() => handleVerify(b.id, true)} variant="success" size="sm"><Icon name="check" size={14} />อนุมัติ</Button>
                    <Button onClick={() => handleVerify(b.id, false)} variant="danger" size="sm"><Icon name="x" size={14} />ปฏิเสธ</Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

const WalkInPage = ({ data, setData, user: currentUser }) => {
  const [stallId, setStallId] = useState("");
  const [dayId, setDayId] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [done, setDone] = useState(false);
  const openDays = data.marketDays.filter((d) => d.status === "open");
  const SURCHARGE = 50;

  const handleWalkIn = () => {
    if (!stallId || !dayId || !tenantName) return;
    const stall = data.stalls.find((s) => s.id === stallId);
    const amount = stall?.pricePerDay || 300;
    const total = amount + SURCHARGE;
    const bId = `b_${generateId()}`;
    const tId = `t_${generateId()}`;
    const invNo = `INV-2026-${String(data.invoices.length + 1).padStart(4, "0")}`;
    const md = data.marketDays.find((m) => m.id === dayId);

    setData({
      ...data,
      bookings: [...data.bookings, { id: bId, tenantId: "walkin", tenantName, stallId, marketDayId: dayId, status: "paid", paymentMethod: "cash", slipUrl: null, slipStatus: "auto_verified", amount, surcharge: SURCHARGE, total, createdAt: today() }],
      tickets: [...data.tickets, { id: tId, bookingId: bId, tenantId: "walkin", stallId, marketDayId: dayId, qrCode: `TKT-WALK-${Date.now()}`, scanned: false, scannedAt: null, issuedAt: today() }],
      invoices: [...data.invoices, { id: `inv_${generateId()}`, bookingId: bId, tenantId: "walkin", invoiceNo: invNo, amount: total, vat: Math.round(total * 0.07 * 100) / 100, total: Math.round(total * 1.07 * 100) / 100, issuedAt: today(), items: [{ desc: `Walk-in แผง ${stallId} — ${md?.name || ""}`, qty: 1, price: total }] }],
      auditLog: [...data.auditLog, { id: `al_${generateId()}`, action: "Walk-in booking (cash, auto-verified)", target: `${tenantName} — ${stallId}`, by: currentUser.name, at: new Date().toISOString() }],
    });
    setDone(true);
    setTimeout(() => { setDone(false); setStallId(""); setDayId(""); setTenantName(""); }, 2000);
  };

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Walk-in (จอง+เงินสด)</h2>
      <Card>
        {done ? (
          <div className="text-center py-8"><div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-3"><Icon name="check" size={32} /></div><p className="text-lg font-bold text-emerald-700">บันทึกเรียบร้อย! (Auto-verified)</p><p className="text-sm text-gray-500">ออก Ticket + Invoice แล้ว</p></div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-gray-500">จอง Walk-in พร้อมเงินสด — ระบบจะ auto-verify และออก Ticket + Invoice ทันที (มีค่าธรรมเนียมเพิ่ม {formatMoney(SURCHARGE)})</p>
            <div>
              <label className="block text-sm font-medium mb-1">ชื่อผู้เช่า</label>
              <input value={tenantName} onChange={(e) => setTenantName(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="ชื่อ-นามสกุล" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">วันตลาด</label>
              <select value={dayId} onChange={(e) => setDayId(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm">
                <option value="">— เลือก —</option>
                {openDays.map((d) => <option key={d.id} value={d.id}>{d.name} ({formatDate(d.date)})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">แผง</label>
              <select value={stallId} onChange={(e) => setStallId(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm">
                <option value="">— เลือก —</option>
                {data.stalls.map((s) => <option key={s.id} value={s.id}>{s.number} — {s.zoneName?.split("(")[0]} ({formatMoney(s.pricePerDay)} + {formatMoney(SURCHARGE)})</option>)}
              </select>
            </div>
            <Button onClick={handleWalkIn} className="w-full" variant="success"><Icon name="money" size={16} />บันทึก Walk-in (เงินสด)</Button>
          </div>
        )}
      </Card>
    </div>
  );
};

// ============================================================
// ADMIN-ONLY PAGES
// ============================================================
const MarketsPage = ({ data }) => (
  <div>
    <h2 className="text-2xl font-bold mb-6">ตลาด / โซน (Markets & Zones)</h2>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {ZONES.map((z) => (
        <Card key={z.id}>
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-indigo-100 rounded-lg flex items-center justify-center text-indigo-600 font-bold text-sm">{z.id}</div>
            <div><p className="font-semibold">{z.name}</p><p className="text-xs text-gray-500">{z.floor} — {formatMoney(z.pricePerDay)}/วัน</p></div>
          </div>
          <p className="text-sm text-gray-500">จำนวนแผง: {data.stalls.filter((s) => s.zone === z.id).length}</p>
        </Card>
      ))}
    </div>
  </div>
);

const StallMgmt = ({ data }) => (
  <div>
    <h2 className="text-2xl font-bold mb-6">จัดการแผง (Stalls)</h2>
    {ZONES.map((z) => (
      <Card key={z.id} className="mb-4">
        <h3 className="font-semibold mb-3">{z.name}</h3>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {data.stalls.filter((s) => s.zone === z.id).map((s) => (
            <div key={s.id} className="p-2 rounded-lg border text-center text-xs font-mono bg-emerald-50 border-emerald-200">{s.number}</div>
          ))}
        </div>
      </Card>
    ))}
  </div>
);

const UserMgmt = ({ data }) => (
  <div>
    <h2 className="text-2xl font-bold mb-6">จัดการผู้ใช้ (Users)</h2>
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50"><tr>{["ชื่อ","อีเมล","Role","สถานะ","สมัครเมื่อ"].map((h) => <th key={h} className="text-left p-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {data.users.map((u) => (
              <tr key={u.id} className="border-t hover:bg-gray-50">
                <td className="p-3 font-medium">{u.name}</td>
                <td className="p-3 text-gray-500">{u.email}</td>
                <td className="p-3"><Badge color="blue">{ROLE_LABELS[u.role]?.split(" ")[0]}</Badge></td>
                <td className="p-3"><StatusBadge status={u.status} /></td>
                <td className="p-3 text-gray-500">{u.createdAt ? formatDate(u.createdAt) : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  </div>
);

const CompanyPage = ({ data }) => (
  <div>
    <h2 className="text-2xl font-bold mb-6">ข้อมูลบริษัท (Company)</h2>
    <Card>
      {[{ l: "ชื่อบริษัท", v: data.company.fullName }, { l: "ชื่อย่อ", v: data.company.name }, { l: "สาขา", v: data.company.branch }, { l: "ที่อยู่", v: data.company.address }, { l: "เลขผู้เสียภาษี", v: data.company.taxId }, { l: "โทรศัพท์", v: data.company.phone }].map((r) => (
        <div key={r.l} className="flex justify-between py-3 border-b last:border-0"><span className="text-gray-500 text-sm">{r.l}</span><span className="text-sm font-medium text-right max-w-[60%]">{r.v}</span></div>
      ))}
    </Card>
  </div>
);

const AuditLogPage = ({ data }) => (
  <div>
    <h2 className="text-2xl font-bold mb-6">Audit Log</h2>
    <Card>
      <div className="space-y-2">
        {data.auditLog.slice().reverse().map((a) => (
          <div key={a.id} className="flex items-start gap-3 py-3 border-b last:border-0">
            <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center flex-shrink-0"><Icon name="list" size={14} /></div>
            <div>
              <p className="text-sm"><span className="font-medium">{a.action}</span> — {a.target}</p>
              <p className="text-xs text-gray-400">โดย {a.by} | {new Date(a.at).toLocaleString("th-TH")}</p>
            </div>
          </div>
        ))}
      </div>
    </Card>
  </div>
);

// ============================================================
// ACCOUNTOR PAGES
// ============================================================
const AccountorDashboard = ({ data }) => {
  const totalPaid = data.bookings.filter((b) => b.status === "paid").reduce((s, b) => s + b.total, 0);
  const totalInvoices = data.invoices.length;
  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Accountor Dashboard</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard icon="money" label="รายได้รวม" value={formatMoney(totalPaid)} color="emerald" />
        <StatCard icon="receipt" label="Invoice ทั้งหมด" value={totalInvoices} color="blue" />
        <StatCard icon="chart" label="จำนวน Booking" value={data.bookings.filter((b) => b.status === "paid").length} color="purple" />
      </div>
    </div>
  );
};

const ReportsPage = ({ data }) => {
  const paidBookings = data.bookings.filter((b) => b.status === "paid");
  const byZone = {};
  paidBookings.forEach((b) => {
    const zone = b.stallId.split("-")[0];
    byZone[zone] = (byZone[zone] || 0) + b.total;
  });
  const byMethod = {};
  paidBookings.forEach((b) => {
    const m = b.paymentMethod || "อื่นๆ";
    byMethod[m] = (byMethod[m] || 0) + b.total;
  });

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">รายงาน (Reports)</h2>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <h3 className="font-semibold mb-4">รายได้แยกตามโซน</h3>
          {Object.entries(byZone).map(([z, total]) => {
            const zone = ZONES.find((zo) => zo.id === z);
            const max = Math.max(...Object.values(byZone));
            return (
              <div key={z} className="mb-3">
                <div className="flex justify-between text-sm mb-1"><span>{zone?.name || z}</span><span className="font-medium">{formatMoney(total)}</span></div>
                <div className="h-3 bg-gray-100 rounded-full overflow-hidden"><div className="h-full bg-indigo-500 rounded-full" style={{ width: `${(total / max) * 100}%` }} /></div>
              </div>
            );
          })}
        </Card>
        <Card>
          <h3 className="font-semibold mb-4">รายได้แยกตามวิธีจ่าย</h3>
          {Object.entries(byMethod).map(([m, total]) => (
            <div key={m} className="flex justify-between py-3 border-b last:border-0">
              <span className="text-sm"><Badge color={m === "cash" ? "green" : m === "slip" ? "blue" : "gray"}>{m === "cash" ? "เงินสด" : m === "slip" ? "โอน/สลิป" : m}</Badge></span>
              <span className="font-medium text-sm">{formatMoney(total)}</span>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
};

const ExportPage = () => (
  <div>
    <h2 className="text-2xl font-bold mb-6">ส่งออกข้อมูล (Export)</h2>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {[{ title: "รายงานรายได้ (Excel)", icon: "chart", desc: "ส่งออกรายงานรายได้ตามช่วงเวลา" },
        { title: "รายการ Invoice (PDF)", icon: "receipt", desc: "ส่งออก Invoice ทั้งหมดเป็น PDF" },
        { title: "รายชื่อสมาชิก (Excel)", icon: "users", desc: "ส่งออกรายชื่อ Tenant ทั้งหมด" },
        { title: "สรุป Market Day (Excel)", icon: "calendar", desc: "สรุปยอดตามวันตลาด" },
      ].map((e) => (
        <Card key={e.title}>
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center text-blue-600"><Icon name={e.icon} /></div>
            <div className="flex-1">
              <p className="font-medium text-sm">{e.title}</p>
              <p className="text-xs text-gray-500 mt-0.5">{e.desc}</p>
              <Button size="sm" variant="outline" className="mt-2"><Icon name="download" size={14} />ส่งออก</Button>
            </div>
          </div>
        </Card>
      ))}
    </div>
  </div>
);

const TaxInvoicesPage = ({ data }) => (
  <div>
    <h2 className="text-2xl font-bold mb-6">ใบกำกับภาษี (Tax Invoices)</h2>
    {data.invoices.length === 0 ? <EmptyState icon="receipt" text="ยังไม่มี Invoice" /> : (
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50"><tr>{["เลขที่","Tenant","ราคา","VAT 7%","รวม","วันที่"].map((h) => <th key={h} className="text-left p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {data.invoices.map((inv) => {
                const t = data.users.find((u) => u.id === inv.tenantId);
                return (
                  <tr key={inv.id} className="border-t hover:bg-gray-50">
                    <td className="p-3 font-mono text-xs">{inv.invoiceNo}</td>
                    <td className="p-3">{t?.name || "Walk-in"}</td>
                    <td className="p-3">{formatMoney(inv.amount)}</td>
                    <td className="p-3">{formatMoney(inv.vat)}</td>
                    <td className="p-3 font-bold">{formatMoney(inv.total)}</td>
                    <td className="p-3 text-gray-500">{formatDate(inv.issuedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    )}
  </div>
);

// ============================================================
// P2P PAGES
// ============================================================
const P2PDashboard = ({ data, user }) => {
  const my = data.referrals.filter((r) => r.submittedBy === user.id);
  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">P2P Dashboard</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard icon="users" label="Referral ทั้งหมด" value={my.length} color="purple" />
        <StatCard icon="clock" label="รอดำเนินการ" value={my.filter((r) => r.status === "pending").length} color="amber" />
        <StatCard icon="check" label="สำเร็จ" value={my.filter((r) => r.status === "approved").length} color="emerald" />
      </div>
    </div>
  );
};

const SubmitReferral = ({ data, setData, user }) => {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [ok, setOk] = useState(false);

  const handleSubmit = () => {
    if (!name || !phone) return;
    setData({
      ...data,
      referrals: [...data.referrals, { id: `r_${generateId()}`, submittedBy: user.id, refName: name, refPhone: phone, status: "pending", createdAt: today() }],
    });
    setOk(true);
    setTimeout(() => { setOk(false); setName(""); setPhone(""); }, 2000);
  };

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">ส่ง Referral</h2>
      <Card>
        {ok ? (
          <div className="text-center py-8"><div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-3"><Icon name="check" size={32} /></div><p className="text-lg font-bold text-emerald-700">ส่งสำเร็จ!</p></div>
        ) : (
          <div className="space-y-4">
            <div><label className="block text-sm font-medium mb-1">ชื่อผู้ถูกแนะนำ</label><input value={name} onChange={(e) => setName(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="ชื่อ-นามสกุล" /></div>
            <div><label className="block text-sm font-medium mb-1">เบอร์โทร</label><input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="081-xxx-xxxx" /></div>
            <Button onClick={handleSubmit} className="w-full"><Icon name="plus" size={16} />ส่ง Referral</Button>
          </div>
        )}
      </Card>
    </div>
  );
};

const TrackReferrals = ({ data, user }) => {
  const my = data.referrals.filter((r) => r.submittedBy === user.id);
  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">ติดตามสถานะ (Track)</h2>
      {my.length === 0 ? <EmptyState icon="eye" text="ยังไม่มี Referral" /> : (
        <div className="space-y-3">
          {my.map((r) => (
            <Card key={r.id}>
              <div className="flex items-center justify-between">
                <div><p className="font-medium">{r.refName}</p><p className="text-sm text-gray-500">{r.refPhone}</p><p className="text-xs text-gray-400">ส่งเมื่อ: {formatDate(r.createdAt)}</p></div>
                <StatusBadge status={r.status} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

// ============================================================
// INSPECTOR PAGES
// ============================================================
const InspectorDashboard = ({ data }) => {
  const todayTickets = data.tickets.filter((t) => {
    const md = data.marketDays.find((m) => m.id === t.marketDayId);
    return md?.date === today();
  });
  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Inspector Dashboard</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard icon="ticket" label="Ticket วันนี้" value={todayTickets.length} color="indigo" />
        <StatCard icon="check" label="สแกนแล้ว" value={todayTickets.filter((t) => t.scanned).length} color="emerald" />
        <StatCard icon="clock" label="ยังไม่สแกน" value={todayTickets.filter((t) => !t.scanned).length} color="amber" />
      </div>
    </div>
  );
};

const ScanPage = ({ data, setData }) => {
  const [code, setCode] = useState("");
  const [result, setResult] = useState(null);

  const handleScan = () => {
    const ticket = data.tickets.find((t) => t.qrCode === code);
    if (!ticket) { setResult({ valid: false, msg: "ไม่พบ Ticket นี้ในระบบ" }); return; }
    const md = data.marketDays.find((m) => m.id === ticket.marketDayId);
    if (md?.date !== today()) { setResult({ valid: false, msg: `Ticket นี้ใช้สำหรับวันที่ ${formatDate(md?.date)} ไม่ใช่วันนี้` }); return; }
    if (ticket.scanned) { setResult({ valid: false, msg: `Ticket นี้ถูกสแกนไปแล้วเมื่อ ${new Date(ticket.scannedAt).toLocaleTimeString("th-TH")}` }); return; }
    // Mark as scanned
    setData({
      ...data,
      tickets: data.tickets.map((t) => t.id === ticket.id ? { ...t, scanned: true, scannedAt: new Date().toISOString() } : t),
    });
    setResult({ valid: true, msg: `ผ่าน! แผง ${ticket.stallId} — ${md?.name}`, ticket });
  };

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">สแกน QR (Scan Ticket)</h2>
      <Card>
        <div className="max-w-md mx-auto">
          <div className="w-full aspect-square bg-gray-100 rounded-xl flex flex-col items-center justify-center mb-4 border-2 border-dashed border-gray-300">
            <Icon name="qr" size={64} />
            <p className="text-sm text-gray-400 mt-2">กล้องสแกน QR (Demo)</p>
          </div>
          <div className="flex gap-2 mb-4">
            <input value={code} onChange={(e) => setCode(e.target.value)} className="flex-1 border rounded-lg px-3 py-2 text-sm font-mono" placeholder="กรอกรหัส QR..." onKeyDown={(e) => e.key === "Enter" && handleScan()} />
            <Button onClick={handleScan}><Icon name="search" size={16} />ตรวจ</Button>
          </div>
          <p className="text-xs text-gray-400 mb-2">Demo: ลองกรอก "{data.tickets[0]?.qrCode || "TKT-..."}"</p>
          {result && (
            <div className={`p-4 rounded-xl text-center ${result.valid ? "bg-emerald-50 border border-emerald-200" : "bg-red-50 border border-red-200"}`}>
              <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-2 ${result.valid ? "bg-emerald-100 text-emerald-600" : "bg-red-100 text-red-600"}`}>
                <Icon name={result.valid ? "check" : "x"} size={32} />
              </div>
              <p className={`font-bold ${result.valid ? "text-emerald-700" : "text-red-700"}`}>{result.valid ? "ผ่าน ✓" : "ไม่ผ่าน ✗"}</p>
              <p className="text-sm mt-1">{result.msg}</p>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};

const TodayTickets = ({ data }) => {
  const todayTickets = data.tickets.filter((t) => {
    const md = data.marketDays.find((m) => m.id === t.marketDayId);
    return md?.date === today();
  });

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">รายการ Ticket วันนี้</h2>
      <p className="text-sm text-gray-500 mb-4">Fallback: ใช้กรณีสแกน QR ไม่ได้</p>
      {todayTickets.length === 0 ? <EmptyState icon="ticket" text="ไม่มี Ticket สำหรับวันนี้" /> : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50"><tr>{["QR Code","แผง","Tenant","สถานะ"].map((h) => <th key={h} className="text-left p-3 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {todayTickets.map((t) => {
                  const tenant = data.users.find((u) => u.id === t.tenantId);
                  return (
                    <tr key={t.id} className="border-t hover:bg-gray-50">
                      <td className="p-3 font-mono text-xs">{t.qrCode}</td>
                      <td className="p-3 font-medium">{t.stallId}</td>
                      <td className="p-3">{tenant?.name || "Walk-in"}</td>
                      <td className="p-3">{t.scanned ? <Badge color="gray">สแกนแล้ว</Badge> : <Badge color="green">ยังไม่สแกน</Badge>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};

// ============================================================
// MAIN APP
// ============================================================
export default function App() {
  const [data, setDataRaw] = useState(loadData);
  const [currentUser, setCurrentUser] = useState(null);
  const [page, setPage] = useState("dashboard");
  const [authPage, setAuthPage] = useState("login"); // login | signup

  const setData = useCallback((newData) => {
    setDataRaw(newData);
    try { localStorage.setItem("marketAppData", JSON.stringify(newData)); } catch {}
  }, []);

  // Sync user data from main data
  const user = useMemo(() => {
    if (!currentUser) return null;
    return data.users.find((u) => u.id === currentUser.id) || currentUser;
  }, [currentUser, data]);

  const handleLogin = (u) => { setCurrentUser(u); setPage("dashboard"); };
  const handleLogout = () => { setCurrentUser(null); setPage("dashboard"); setAuthPage("login"); };
  const handleSignup = (u) => { setData({ ...data, users: [...data.users, u] }); };

  // Not logged in
  if (!currentUser) {
    if (authPage === "signup") return <SignupPage onSignup={handleSignup} onBack={() => setAuthPage("login")} />;
    return <LoginPage data={data} onLogin={handleLogin} onGoSignup={() => setAuthPage("signup")} />;
  }

  // Page router
  const renderPage = () => {
    const role = user.role;
    const props = { data, setData, user };

    // Tenant
    if (role === "tenant") {
      switch (page) {
        case "dashboard": return <TenantDashboard {...props} />;
        case "book": return <BookStalls {...props} />;
        case "payment": return <PaymentPage {...props} />;
        case "tickets": return <MyTickets {...props} />;
        case "invoices": return <MyInvoices {...props} />;
        case "profile": return <ProfilePage {...props} />;
      }
    }
    // Manager & Admin share pages
    if (role === "manager" || role === "admin") {
      switch (page) {
        case "dashboard": return <StaffDashboard {...props} />;
        case "approve": return <ApproveMembers {...props} />;
        case "entitlements": return <EntitlementsPage {...props} />;
        case "marketdays": return <MarketDaysPage {...props} />;
        case "verify": return <VerifySlips {...props} />;
        case "walkin": return <WalkInPage {...props} />;
      }
    }
    // Admin-only
    if (role === "admin") {
      switch (page) {
        case "markets": return <MarketsPage {...props} />;
        case "stallmgmt": return <StallMgmt {...props} />;
        case "usermgmt": return <UserMgmt {...props} />;
        case "company": return <CompanyPage {...props} />;
        case "audit": return <AuditLogPage {...props} />;
      }
    }
    // Accountor
    if (role === "accountor") {
      switch (page) {
        case "dashboard": return <AccountorDashboard {...props} />;
        case "reports": return <ReportsPage {...props} />;
        case "export": return <ExportPage {...props} />;
        case "taxinvoices": return <TaxInvoicesPage {...props} />;
      }
    }
    // P2P
    if (role === "p2p") {
      switch (page) {
        case "dashboard": return <P2PDashboard {...props} />;
        case "submit": return <SubmitReferral {...props} />;
        case "track": return <TrackReferrals {...props} />;
      }
    }
    // Inspector
    if (role === "inspector") {
      switch (page) {
        case "dashboard": return <InspectorDashboard {...props} />;
        case "scan": return <ScanPage {...props} />;
        case "todaylist": return <TodayTickets {...props} />;
      }
    }
    return <div className="text-gray-400">หน้านี้ยังไม่พร้อมใช้งาน</div>;
  };

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar role={user.role} page={page} setPage={setPage} user={user} onLogout={handleLogout} />
      <main className="flex-1 p-6 lg:p-8 overflow-y-auto">
        <div className="max-w-5xl mx-auto">
          {renderPage()}
        </div>
        {/* Reset data button */}
        <div className="fixed bottom-4 right-4">
          <button onClick={() => { localStorage.removeItem("marketAppData"); setDataRaw(INITIAL_DATA); }} className="px-3 py-1.5 bg-gray-200 text-gray-600 text-xs rounded-lg hover:bg-gray-300 transition">🔄 Reset Demo Data</button>
        </div>
      </main>
    </div>
  );
}
