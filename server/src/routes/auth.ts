import { Router } from "express";
import { db } from "../db";
import {
  activeStaffList, audit, checkRecoveryCode, clearTries, createSession, createStaff, endSession, failTry, getPolicy,
  guardTries, hashSecret, hasStaff, httpError, lockedSeconds, newRecoveryCode, pinProblem, verifySecret, StaffInfo
} from "../lib/auth";

const r = Router();

const tokenOf = (req: any) => {
  const h = String(req.headers.authorization || "");
  return h.startsWith("Bearer ") ? h.slice(7) : "";
};

// Public: what the login screen needs (names only, never PINs).
r.get("/state", (_req, res) => {
  res.json({ has_staff: hasStaff(), staff: activeStaffList() });
});

// Only works while there is no staff at all: the very first account is always the owner (malik).
r.post("/setup-owner", (req, res, next) => {
  try {
    if (hasStaff()) throw httpError(409, "Malik ka account pehle se bana hua hai.");
    const owner = createStaff(String(req.body?.name || ""), "owner", String(req.body?.pin || ""));
    const recovery_code = newRecoveryCode();
    const token = createSession(owner.id);
    audit(owner, "owner_created", "Malik ka account bana");
    res.status(201).json({ token, me: owner, recovery_code, policy: getPolicy() });
  } catch (err) { next(err); }
});

r.post("/login", (req, res, next) => {
  try {
    const id = String(req.body?.staff_id || "");
    const pin = String(req.body?.pin || "");
    const key = "login:" + id;
    guardTries(key);

    const row = db.prepare("SELECT id, name, role, pin_hash FROM staff WHERE id=? AND active=1").get(id) as (StaffInfo & { pin_hash: string }) | undefined;
    if (!row || !/^\d{4}$/.test(pin) || !verifySecret(pin, row.pin_hash)) {
      const left = failTry(key);
      const wait = lockedSeconds(key);
      const err = httpError(401, wait > 0
        ? "Bahut baar galat PIN. " + wait + " second ruk kar dobara try karein."
        : "PIN galat hai. " + left + " koshish baaki.", wait > 0 ? "locked" : "bad_pin");
      throw err;
    }
    clearTries(key);
    const me: StaffInfo = { id: row.id, name: row.name, role: row.role };
    const token = createSession(me.id);
    audit(me, "login", "");
    res.json({ token, me, policy: getPolicy() });
  } catch (err) { next(err); }
});

r.post("/logout", (req, res) => {
  const t = tokenOf(req);
  if (t) endSession(t);
  res.json({ ok: true });
});

r.get("/me", (req, res, next) => {
  try {
    if (!req.staff) throw httpError(401, "Pehle login karein.", "login_required");
    res.json({ me: req.staff, policy: getPolicy() });
  } catch (err) { next(err); }
});

// Staff changes their own PIN.
r.post("/change-pin", (req, res, next) => {
  try {
    if (!req.staff) throw httpError(401, "Pehle login karein.", "login_required");
    const key = "login:" + req.staff.id;
    guardTries(key);
    const row = db.prepare("SELECT pin_hash FROM staff WHERE id=?").get(req.staff.id) as { pin_hash: string };
    if (!verifySecret(String(req.body?.old_pin || ""), row.pin_hash)) {
      failTry(key);
      throw httpError(400, "Purana PIN galat hai.", "bad_pin");
    }
    clearTries(key);
    const bad = pinProblem(req.body?.new_pin);
    if (bad) throw httpError(400, bad);
    db.prepare("UPDATE staff SET pin_hash=? WHERE id=?").run(hashSecret(String(req.body.new_pin)), req.staff.id);
    audit(req.staff, "pin_changed", "Apna PIN badla");
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// Owner forgot the PIN: the recovery code shown at setup sets a new one.
r.post("/recover", (req, res, next) => {
  try {
    guardTries("recover");
    if (!checkRecoveryCode(String(req.body?.code || ""))) {
      failTry("recover");
      throw httpError(400, "Recovery code galat hai. Kagaz par likha code dekhkar dobara likhein.", "bad_code");
    }
    clearTries("recover");
    const bad = pinProblem(req.body?.pin);
    if (bad) throw httpError(400, bad);
    const owner = db.prepare("SELECT id, name, role FROM staff WHERE role='owner' AND active=1 ORDER BY created_at LIMIT 1").get() as StaffInfo | undefined;
    if (!owner) throw httpError(404, "Koi malik account nahi mila.");
    db.prepare("UPDATE staff SET pin_hash=? WHERE id=?").run(hashSecret(String(req.body.pin)), owner.id);
    db.prepare("DELETE FROM sessions WHERE staff_id=?").run(owner.id);
    const recovery_code = newRecoveryCode(); // old code is used up
    audit(owner, "owner_pin_recovered", "Recovery code se naya PIN");
    res.json({ ok: true, owner_name: owner.name, recovery_code });
  } catch (err) { next(err); }
});

export default r;
