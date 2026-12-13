import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { db, getMeta, setMeta } from "../db";
import { newId } from "./ids";

// ---------------------------------------------------------------------------------------------
// Roles (plain words for the shop: cashier, manager, malik = owner)
// ---------------------------------------------------------------------------------------------
export type Role = "cashier" | "manager" | "owner";
export type Perm = "menu_edit" | "stock_edit" | "recipes" | "reports" | "cancel_order" | "discount_any" | "settings" | "staff";
export type StaffInfo = { id: string; name: string; role: Role };

const ALL: Perm[] = ["menu_edit", "stock_edit", "recipes", "reports", "cancel_order", "discount_any", "settings", "staff"];
export const ROLE_PERMS: Record<Role, Perm[]> = {
  cashier: [],
  manager: ["menu_edit", "stock_edit", "recipes", "reports", "cancel_order", "discount_any"],
  owner: ALL
};
export const can = (role: Role, perm: Perm) => ROLE_PERMS[role]?.includes(perm) ?? false;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      staff?: StaffInfo;
    }
  }
}

export function httpError(status: number, message: string, code?: string): Error {
  const err: any = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
}

// ---------------------------------------------------------------------------------------------
// PIN / recovery code scrambling (scrypt + random salt). A PIN is never stored as typed.
// ---------------------------------------------------------------------------------------------
export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(secret, salt, 32);
  return salt.toString("hex") + ":" + hash.toString("hex");
}

export function verifySecret(secret: string, stored: string): boolean {
  const [saltHex, hashHex] = String(stored || "").split(":");
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(secret, Buffer.from(saltHex, "hex"), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

const WEAK = new Set(["0000", "1111", "2222", "3333", "4444", "5555", "6666", "7777", "8888", "9999", "1234", "4321", "1212", "2580", "0123"]);
export function pinProblem(pin: unknown): string | null {
  const p = String(pin ?? "");
  if (!/^\d{4}$/.test(p)) return "PIN theek 4 ank ka hona chahiye.";
  if (WEAK.has(p)) return "Ye PIN bahut aasaan hai (jaise 1234 ya 1111). Koi aur 4 ank rakhein.";
  return null;
}

// Too many wrong tries -> wait. Stops someone from guessing a 4 digit PIN at the counter.
const MAX_TRIES = 5;
const LOCK_MS = 30_000;
const tries = new Map<string, { n: number; until: number }>();

export function lockedSeconds(key: string): number {
  const t = tries.get(key);
  if (!t || t.until <= Date.now()) return 0;
  return Math.ceil((t.until - Date.now()) / 1000);
}

export function failTry(key: string): number {
  const t = tries.get(key) || { n: 0, until: 0 };
  t.n += 1;
  if (t.n >= MAX_TRIES) {
    t.n = 0;
    t.until = Date.now() + LOCK_MS;
  }
  tries.set(key, t);
  return MAX_TRIES - t.n; // tries left (when just locked this shows 5, but the lock message is used)
}

export function clearTries(key: string): void {
  tries.delete(key);
}

export function guardTries(key: string): void {
  const wait = lockedSeconds(key);
  if (wait > 0) throw httpError(429, "Bahut baar galat PIN. " + wait + " second ruk kar dobara try karein.", "locked");
}

// ---------------------------------------------------------------------------------------------
// Staff + sessions
// ---------------------------------------------------------------------------------------------
export const hasStaff = () => !!db.prepare("SELECT 1 FROM staff LIMIT 1").get();

export function activeStaffList(): StaffInfo[] {
  return db.prepare("SELECT id, name, role FROM staff WHERE active=1 ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END, name COLLATE NOCASE")
    .all() as StaffInfo[];
}

const sha = (text: string) => crypto.createHash("sha256").update(text).digest("hex");
const SESSION_HOURS = 12;

export function createSession(staffId: string): string {
  const token = crypto.randomBytes(32).toString("hex");
  db.prepare("DELETE FROM sessions WHERE last_seen < datetime('now', ?)").run("-" + SESSION_HOURS + " hours");
  db.prepare("INSERT INTO sessions(token_hash, staff_id) VALUES (?, ?)").run(sha(token), staffId);
  return token;
}

export function endSession(token: string): void {
  db.prepare("DELETE FROM sessions WHERE token_hash=?").run(sha(token));
}

export function sessionStaff(token: string): StaffInfo | null {
  const row = db.prepare(`
    SELECT s.id, s.name, s.role
    FROM sessions x JOIN staff s ON s.id = x.staff_id
    WHERE x.token_hash=? AND s.active=1 AND x.last_seen > datetime('now', ?)
  `).get(sha(token), "-" + SESSION_HOURS + " hours") as StaffInfo | undefined;
  if (!row) return null;
  db.prepare("UPDATE sessions SET last_seen=datetime('now') WHERE token_hash=?").run(sha(token));
  return row;
}

export function createStaff(name: string, role: Role, pin: string): StaffInfo {
  const clean = name.replace(/\s+/g, " ").trim();
  if (clean.length < 2 || clean.length > 30) throw httpError(400, "Naam 2 se 30 akshar ka likhein.");
  if (!["cashier", "manager", "owner"].includes(role)) throw httpError(400, "Role sahi chunein.");
  const bad = pinProblem(pin);
  if (bad) throw httpError(400, bad);
  const dup = db.prepare("SELECT 1 FROM staff WHERE active=1 AND lower(name)=lower(?)").get(clean);
  if (dup) throw httpError(409, "Is naam ka staff pehle se hai. Naam thoda alag likhein (jaise Ravi M).");
  const id = newId("stf");
  db.prepare("INSERT INTO staff(id, name, role, pin_hash) VALUES (?, ?, ?, ?)").run(id, clean, role, hashSecret(pin));
  return { id, name: clean, role };
}

// ---------------------------------------------------------------------------------------------
// Recovery code: shown once when the owner account is made. Lets the owner set a new PIN if forgotten.
// ---------------------------------------------------------------------------------------------
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I to avoid mix-ups
export function newRecoveryCode(): string {
  const bytes = crypto.randomBytes(12);
  let raw = "";
  for (let i = 0; i < 12; i++) raw += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  setMeta("recovery_hash", hashSecret(raw));
  return raw.replace(/(.{4})(?=.)/g, "$1-");
}

export function checkRecoveryCode(input: string): boolean {
  const raw = String(input || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const stored = getMeta("recovery_hash");
  return !!stored && raw.length === 12 && verifySecret(raw, stored);
}

// ---------------------------------------------------------------------------------------------
// Manager approval: a cashier needs a manager/owner PIN for some actions (cancel bill, big discount).
// ---------------------------------------------------------------------------------------------
export function requireApproval(actor: StaffInfo | undefined, pin: string | undefined, reason: string): string {
  if (actor && (actor.role === "manager" || actor.role === "owner")) return actor.name;
  if (!pin) throw httpError(403, reason, "approval_required");

  guardTries("approval");
  const approvers = db.prepare("SELECT name, pin_hash FROM staff WHERE active=1 AND role IN ('manager','owner')")
    .all() as { name: string; pin_hash: string }[];
  const hit = approvers.find(a => verifySecret(pin, a.pin_hash));
  if (!hit) {
    failTry("approval");
    throw httpError(403, "Manager ki PIN galat hai. " + reason, "approval_wrong");
  }
  clearTries("approval");
  return hit.name;
}

// ---------------------------------------------------------------------------------------------
// Staff policy (owner can change in the Staff screen)
// ---------------------------------------------------------------------------------------------
export type Policy = { cashier_max_discount_pct: number };
export function getPolicy(): Policy {
  try {
    const raw = JSON.parse(getMeta("staff_policy") || "{}");
    const n = Number(raw.cashier_max_discount_pct);
    return { cashier_max_discount_pct: Number.isFinite(n) && n >= 0 && n <= 100 ? n : 10 };
  } catch {
    return { cashier_max_discount_pct: 10 };
  }
}
export function setPolicy(p: Policy): void {
  setMeta("staff_policy", JSON.stringify(p));
}

// ---------------------------------------------------------------------------------------------
// Audit log
// ---------------------------------------------------------------------------------------------
export function audit(actor: { name?: string; role?: string } | undefined, action: string, detail = ""): void {
  try {
    db.prepare("INSERT INTO audit_log(staff_name, role, action, detail) VALUES (?, ?, ?, ?)")
      .run(actor?.name || null, actor?.role || null, action, detail.slice(0, 300));
    db.prepare("DELETE FROM audit_log WHERE id < (SELECT MAX(id) - 5000 FROM audit_log)").run();
  } catch {
    // the log must never stop a bill from being made
  }
}

// ---------------------------------------------------------------------------------------------
// Request gate for every /api call
// ---------------------------------------------------------------------------------------------
function neededPermission(method: string, path: string): Perm | null {
  const seg = path.split("/").filter(Boolean);
  const write = method !== "GET" && method !== "HEAD";
  switch (seg[0]) {
    case "menu":
      if (seg[2] === "availability") return null; // anyone may switch an item off when it is finished
      return write ? "menu_edit" : null;
    case "orders":
      return null; // cancel and discount rules are checked inside (they can use a manager PIN)
    case "inventory":
      if (write || seg[1] === "logs") return "stock_edit";
      return null;
    case "recipes":
      return "recipes";
    case "reports":
      return "reports";
    case "dayclose":
      // every staff member opens and closes the day; only the owner changes the closing time
      return seg[1] === "settings" && write ? "settings" : seg[1] === "history" ? "reports" : null;
    case "sync":
      return seg[1] === "now" ? "reports" : null;
    case "outlet":
      return write ? "settings" : null;
    case "staff":
      return "staff";
    case "auth":
      return null;
    default:
      return "staff"; // anything unknown: owner only
  }
}

const isPublic = (method: string, path: string) =>
  path.startsWith("/auth/") ||
  (method === "GET" && path === "/outlet") ||
  (method === "GET" && path.startsWith("/menu/photo/")); // <img> tags cannot send a login header

export function gate(req: Request, res: Response, next: NextFunction): void {
  const header = String(req.headers.authorization || "");
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const staff = token ? sessionStaff(token) : null;
  if (staff) req.staff = staff;

  if (isPublic(req.method, req.path)) return next();

  // Brand-new shop (no staff yet): only the first-run outlet screen may save.
  if (!hasStaff()) {
    if (req.method === "PUT" && req.path === "/outlet") return next();
    res.status(401).json({ error: "Pehle malik ka PIN banayein.", code: "setup_required" });
    return;
  }

  if (!staff) {
    res.status(401).json({ error: "Pehle login karein.", code: "login_required" });
    return;
  }

  const perm = neededPermission(req.method, req.path);
  if (perm && !can(staff.role, perm)) {
    res.status(403).json({ error: "Ye kaam aapke role (" + staff.role + ") ke liye nahi hai. Malik ya manager se karwayein.", code: "forbidden" });
    return;
  }
  next();
}
