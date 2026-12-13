import { Router } from "express";
import { db, getOutlet } from "../db";
import { audit, httpError } from "../lib/auth";
import { r2 } from "../lib/tax";
import { closeDue, closeTime, dayTotals, expectedCash, getDayRow, localToday, setCloseTime } from "../services/dayClose";
import { enqueueDailySummary } from "../services/syncService";

const r = Router();

function cashAmount(value: unknown, label: string): number {
  if (value === "" || value === null || value === undefined) throw httpError(400, label + " likhein (0 bhi chalega).");
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 10000000) throw httpError(400, label + " sahi number mein likhein.");
  return r2(n);
}

function view(day: string) {
  const row = getDayRow(day);
  const totals = dayTotals(day);
  const expected = row?.opening_cash != null ? expectedCash(row.opening_cash, totals) : null;
  return {
    day,
    close_time: closeTime(),
    opened: row?.opening_cash != null,
    closed: Boolean(row?.closed_at),
    due: closeDue(day),
    opening_cash: row?.opening_cash ?? null,
    opened_by: row?.opened_by ?? null,
    closing_cash: row?.closing_cash ?? null,
    closed_by: row?.closed_by ?? null,
    closed_at: row?.closed_at ?? null,
    note: row?.note ?? null,
    difference: row?.difference ?? null,
    expected_cash: expected,
    totals
  };
}

r.get("/today", (_req, res) => {
  res.json(view(localToday()));
});

// Last few closed days (for the owner to look back).
r.get("/history", (_req, res) => {
  const rows = db.prepare(`
    SELECT day, opening_cash, closing_cash, expected_cash, difference, closed_by, closed_at, note, totals
    FROM day_close WHERE closed_at IS NOT NULL ORDER BY day DESC LIMIT 31
  `).all() as any[];
  res.json(rows.map(x => ({ ...x, totals: x.totals ? JSON.parse(x.totals) : null })));
});

// Morning: staff counts the cash in the drawer and enters it.
r.post("/open", (req, res, next) => {
  try {
    if (!getOutlet()) throw httpError(400, "Pehle outlet chunein.");
    const day = localToday();
    const existing = getDayRow(day);
    if (existing?.closed_at) throw httpError(409, "Aaj ka din band ho chuka hai.");
    const opening = cashAmount(req.body?.opening_cash, "Opening cash");
    db.prepare(`
      INSERT INTO day_close(day, opening_cash, opened_by, opened_at)
      VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(day) DO UPDATE SET opening_cash=excluded.opening_cash, opened_by=excluded.opened_by, opened_at=excluded.opened_at
    `).run(day, opening, req.staff?.name || null);
    audit(req.staff, "day_open", "Opening cash " + opening);
    enqueueDailySummary(true);
    res.json(view(day));
  } catch (err) {
    next(err);
  }
});

// Closing time: staff counts the cash again; the app compares it with what it expects.
r.post("/close", (req, res, next) => {
  try {
    if (!getOutlet()) throw httpError(400, "Pehle outlet chunein.");
    const day = localToday();
    const row = getDayRow(day);
    if (row?.opening_cash == null) throw httpError(409, "Pehle subah ka opening cash daalein, tab din band ho sakta hai.");
    const closing = cashAmount(req.body?.closing_cash, "Closing cash");
    const note = String(req.body?.note || "").trim().slice(0, 300) || null;
    const totals = dayTotals(day);
    const expected = expectedCash(row.opening_cash, totals);
    const diff = r2(closing - expected);
    // A difference needs a reason written down, so it is not silently forgotten.
    if (Math.abs(diff) >= 1 && !note) throw httpError(400, "Cash mein farak hai (" + diff + "). Karan ek line mein likhein.");
    db.prepare(`
      UPDATE day_close SET closing_cash=?, expected_cash=?, difference=?, closed_by=?, closed_at=datetime('now'), note=?, totals=?
      WHERE day=?
    `).run(closing, expected, diff, req.staff?.name || null, note, JSON.stringify(totals), day);
    audit(req.staff, "day_close", "Closing " + closing + ", expected " + expected + ", farak " + diff);
    enqueueDailySummary(true);
    res.json(view(day));
  } catch (err) {
    next(err);
  }
});

// Owner can change when the "close the day" reminder appears.
r.put("/settings", (req, res, next) => {
  try {
    const t = String(req.body?.close_time || "").trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw httpError(400, "Time 24 ghante ke format mein likhein, jaise 22:00.");
    setCloseTime(t);
    audit(req.staff, "settings_saved", "Day close time " + t);
    res.json({ close_time: t });
  } catch (err) {
    next(err);
  }
});

export default r;
