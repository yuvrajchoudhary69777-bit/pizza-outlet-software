import { db, getMeta, setMeta } from "../db";
import { r2 } from "../lib/tax";

export const DEFAULT_CLOSE_TIME = "22:00";

export type DayTotals = {
  day: string;
  revenue: number;
  orders_count: number;
  bills_cancelled: number;
  cash: number;
  upi: number;
  card: number;
  zomato: number;
  swiggy: number;
  online: number; // website / other already-paid online orders
  split: number;
};

export const localToday = (): string =>
  (db.prepare("SELECT date('now','localtime') AS d").get() as { d: string }).d;

// Real sales of one day, split by how the customer paid. Cancelled bills and online orders
// still waiting for Accept are not sales.
export function dayTotals(day: string): DayTotals {
  const row = db.prepare(`
    SELECT
      IFNULL(SUM(CASE WHEN status NOT IN ('cancelled','pending') THEN grand_total END),0) AS revenue,
      IFNULL(SUM(CASE WHEN status NOT IN ('cancelled','pending') THEN 1 END),0) AS orders_count,
      IFNULL(SUM(CASE WHEN status='cancelled' THEN 1 END),0) AS bills_cancelled,
      IFNULL(SUM(CASE WHEN status NOT IN ('cancelled','pending') AND aggregator IS NULL AND payment_mode='cash' THEN grand_total END),0) AS cash,
      IFNULL(SUM(CASE WHEN status NOT IN ('cancelled','pending') AND aggregator IS NULL AND payment_mode='upi' THEN grand_total END),0) AS upi,
      IFNULL(SUM(CASE WHEN status NOT IN ('cancelled','pending') AND aggregator IS NULL AND payment_mode='card' THEN grand_total END),0) AS card,
      IFNULL(SUM(CASE WHEN status NOT IN ('cancelled','pending') AND aggregator='zomato' THEN grand_total END),0) AS zomato,
      IFNULL(SUM(CASE WHEN status NOT IN ('cancelled','pending') AND aggregator='swiggy' THEN grand_total END),0) AS swiggy,
      IFNULL(SUM(CASE WHEN status NOT IN ('cancelled','pending') AND aggregator IS NULL AND payment_mode='online_paid' THEN grand_total END),0) AS online,
      IFNULL(SUM(CASE WHEN status NOT IN ('cancelled','pending') AND aggregator IS NULL AND payment_mode='split' THEN grand_total END),0) AS split
    FROM orders
    WHERE date(created_at,'localtime')=?
  `).get(day) as Omit<DayTotals, "day">;
  const out: any = { day };
  for (const [k, v] of Object.entries(row)) out[k] = r2(Number(v));
  return out as DayTotals;
}

export type DayCloseRow = {
  day: string;
  opening_cash: number | null;
  opened_by: string | null;
  opened_at: string | null;
  closing_cash: number | null;
  expected_cash: number | null;
  difference: number | null;
  closed_by: string | null;
  closed_at: string | null;
  note: string | null;
};

export const getDayRow = (day: string): DayCloseRow | null =>
  (db.prepare("SELECT day, opening_cash, opened_by, opened_at, closing_cash, expected_cash, difference, closed_by, closed_at, note FROM day_close WHERE day=?")
    .get(day) as DayCloseRow | undefined) ?? null;

export function closeTime(): string {
  const v = getMeta("day_close_time");
  return v && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : DEFAULT_CLOSE_TIME;
}
export function setCloseTime(value: string): void {
  setMeta("day_close_time", value);
}

// Cash that should be in the drawer: what the staff counted in the morning + today's cash sales.
// (Money paid part-cash part-UPI is "split"; its cash part is not known, so it is shown separately.)
export function expectedCash(opening: number | null, totals: DayTotals): number {
  return r2((opening ?? 0) + totals.cash);
}

// Has closing time passed today, and is the day still not closed?
export function closeDue(day: string): boolean {
  const row = getDayRow(day);
  if (row?.closed_at) return false;
  const now = db.prepare("SELECT strftime('%H:%M','now','localtime') AS t").get() as { t: string };
  return now.t >= closeTime();
}
