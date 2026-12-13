// SQLite stores datetime('now') as UTC text like "2026-12-06 14:17:09" (no timezone).
// new Date("2026-12-06 14:17:09") would be read as LOCAL time, so receipts showed the wrong
// time (5h30 off in India). This helper reads it as UTC and shows it in the PC's local time.
export function parseDbDate(value: string): Date {
  if (!value) return new Date(NaN);
  const text = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(value) ? value.replace(" ", "T") + "Z" : value;
  return new Date(text);
}

export function fmtDateTime(value: string): string {
  const d = parseDbDate(value);
  if (isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });
}

export function fmtTime(value: string): string {
  const d = parseDbDate(value);
  if (isNaN(d.getTime())) return value;
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
}

export function todayLocal(): string {
  return new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time
}

export function rupee(value: number | string): string {
  const n = Number(value) || 0;
  return "₹" + (Number.isInteger(n) ? n.toString() : n.toFixed(2));
}

export function num(value: number | string): string {
  const n = Number(value) || 0;
  return Number.isInteger(n) ? n.toString() : n.toFixed(2).replace(/\.?0+$/, "");
}

// Bill label shown everywhere: "MNG-1042" (falls back to the plain number for very old bills).
export function billLabel(order: { bill_no?: string | null; order_number: number }): string {
  return order.bill_no || String(order.order_number);
}
