import { Router } from "express";
import { db } from "../db";
import { audit, createStaff, getPolicy, hashSecret, httpError, pinProblem, Role, setPolicy } from "../lib/auth";

// Owner only (the gate in lib/auth.ts already checks the role).
const r = Router();

const ROLES: Role[] = ["cashier", "manager", "owner"];

function activeOwners(exceptId?: string): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM staff WHERE active=1 AND role='owner' AND id != ?").get(exceptId || "") as { n: number }).n;
}

r.get("/", (_req, res) => {
  res.json({
    staff: db.prepare("SELECT id, name, role, active, created_at FROM staff ORDER BY active DESC, CASE role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END, name COLLATE NOCASE").all(),
    policy: getPolicy()
  });
});

r.post("/", (req, res, next) => {
  try {
    const s = createStaff(String(req.body?.name || ""), req.body?.role, String(req.body?.pin || ""));
    audit(req.staff, "staff_added", s.name + " (" + s.role + ")");
    res.status(201).json(s);
  } catch (err) { next(err); }
});

r.put("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT id, name, role, active FROM staff WHERE id=?").get(req.params.id) as { id: string; name: string; role: Role; active: number } | undefined;
    if (!row) throw httpError(404, "Staff nahi mila.");

    const name = req.body?.name === undefined ? row.name : String(req.body.name).replace(/\s+/g, " ").trim();
    const role = (req.body?.role === undefined ? row.role : req.body.role) as Role;
    const active = req.body?.active === undefined ? row.active : req.body.active ? 1 : 0;

    if (name.length < 2 || name.length > 30) throw httpError(400, "Naam 2 se 30 akshar ka likhein.");
    if (!ROLES.includes(role)) throw httpError(400, "Role sahi chunein.");
    if (db.prepare("SELECT 1 FROM staff WHERE active=1 AND lower(name)=lower(?) AND id != ?").get(name, row.id)) {
      throw httpError(409, "Is naam ka staff pehle se hai.");
    }
    // The shop must always keep at least one active owner, or nobody could open Settings.
    if (row.role === "owner" && row.active === 1 && (role !== "owner" || active === 0) && activeOwners(row.id) === 0) {
      throw httpError(409, "Kam se kam ek malik chalu rehna chahiye. Pehle kisi aur ko malik banayein.");
    }

    db.prepare("UPDATE staff SET name=?, role=?, active=? WHERE id=?").run(name, role, active, row.id);
    if (active === 0 || role !== row.role) db.prepare("DELETE FROM sessions WHERE staff_id=?").run(row.id); // must log in again
    const changes: string[] = [];
    if (name !== row.name) changes.push("naam " + row.name + " -> " + name);
    if (role !== row.role) changes.push("role " + row.role + " -> " + role);
    if (active !== row.active) changes.push(active ? "dobara chalu" : "band");
    if (changes.length) audit(req.staff, "staff_changed", name + ": " + changes.join(", "));
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// Owner sets a new PIN for someone (for example a cashier who forgot it).
r.post("/:id/pin", (req, res, next) => {
  try {
    const row = db.prepare("SELECT id, name FROM staff WHERE id=?").get(req.params.id) as { id: string; name: string } | undefined;
    if (!row) throw httpError(404, "Staff nahi mila.");
    const bad = pinProblem(req.body?.pin);
    if (bad) throw httpError(400, bad);
    db.prepare("UPDATE staff SET pin_hash=? WHERE id=?").run(hashSecret(String(req.body.pin)), row.id);
    db.prepare("DELETE FROM sessions WHERE staff_id=?").run(row.id);
    audit(req.staff, "pin_reset", row.name + " ka PIN badla gaya");
    res.json({ ok: true });
  } catch (err) { next(err); }
});

r.put("/policy/discount", (req, res, next) => {
  try {
    const n = Number(req.body?.cashier_max_discount_pct);
    if (!Number.isFinite(n) || n < 0 || n > 100) throw httpError(400, "Discount 0 se 100 ke beech likhein.");
    const before = getPolicy().cashier_max_discount_pct;
    setPolicy({ cashier_max_discount_pct: Math.round(n * 10) / 10 });
    audit(req.staff, "policy_changed", "Cashier discount limit " + before + "% -> " + n + "%");
    res.json(getPolicy());
  } catch (err) { next(err); }
});

r.get("/audit", (req, res) => {
  const limit = Math.min(300, Math.max(10, Number(req.query.limit) || 100));
  res.json(db.prepare("SELECT id, at, staff_name, role, action, detail FROM audit_log ORDER BY id DESC LIMIT ?").all(limit));
});

export default r;
