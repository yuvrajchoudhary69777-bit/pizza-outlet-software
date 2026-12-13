import type { Order, OrderItem, Outlet, RangeKey } from "./types";

// "Sale" = bills that really happened. Cancelled bills and website orders nobody accepted yet are not sales.
export const isSale = (o: Order) => o.status !== "cancelled" && o.status !== "pending";

export const rupee = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

export const paymentLabels: Record<string, string> = {
  cash: "Cash",
  upi: "UPI",
  card: "Card",
  online_paid: "Online paid",
  zomato: "Zomato",
  swiggy: "Swiggy",
  split: "Split"
};

export const paymentColors: Record<string, string> = {
  cash: "#f59e0b",
  upi: "#38bdf8",
  card: "#a78bfa",
  online_paid: "#34d399",
  zomato: "#ef4444",
  swiggy: "#fb923c",
  split: "#a3a3a3"
};

export function rangeBounds(key: RangeKey, now = new Date()): { start: Date; end: Date } {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = 86400000;
  if (key === "today") return { start: midnight, end: new Date(midnight.getTime() + day) };
  if (key === "yesterday") return { start: new Date(midnight.getTime() - day), end: midnight };
  const days = key === "7d" ? 7 : 30;
  return { start: new Date(midnight.getTime() - (days - 1) * day), end: new Date(midnight.getTime() + day) };
}

export function summarize(orders: Order[]) {
  const sales = orders.filter(isSale);
  const cancelled = orders.filter(o => o.status === "cancelled");
  const revenue = sales.reduce((n, o) => n + Number(o.grand_total), 0);
  return {
    revenue,
    bills: sales.length,
    avg: sales.length ? revenue / sales.length : 0,
    discount: sales.reduce((n, o) => n + Number(o.discount), 0),
    noPhone: sales.filter(o => o.phone_skipped && o.source !== "website").length,
    cancelledCount: cancelled.length,
    cancelledValue: cancelled.reduce((n, o) => n + Number(o.grand_total), 0)
  };
}

export function byOutlet(orders: Order[], outlets: Outlet[]) {
  const codes = Array.from(new Set([...outlets.map(o => o.code), ...orders.map(o => o.outlet_code)]));
  return codes
    .map(code => {
      const mine = orders.filter(o => o.outlet_code === code);
      return { code, name: outlets.find(o => o.code === code)?.name || code, ...summarize(mine) };
    })
    .sort((a, b) => b.revenue - a.revenue);
}

export function byPayment(orders: Order[]) {
  const totals: Record<string, number> = {};
  for (const o of orders.filter(isSale)) totals[o.payment_mode] = (totals[o.payment_mode] || 0) + Number(o.grand_total);
  return Object.entries(totals)
    .map(([mode, amount]) => ({ mode, amount }))
    .sort((a, b) => b.amount - a.amount);
}

export function topItems(orders: Order[], limit = 8) {
  const map = new Map<string, { name: string; qty: number; amount: number }>();
  for (const o of orders.filter(isSale)) {
    for (const it of (o.items || []) as OrderItem[]) {
      const key = it.name + (it.size && it.size !== "Standard" ? " (" + it.size + ")" : "");
      const row = map.get(key) || { name: key, qty: 0, amount: 0 };
      row.qty += Number(it.qty);
      row.amount += Number(it.amount);
      map.set(key, row);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.qty - a.qty).slice(0, limit);
}

export function byDay(orders: Order[], start: Date, end: Date) {
  const days: { key: string; label: string; revenue: number }[] = [];
  for (let t = start.getTime(); t < end.getTime(); t += 86400000) {
    const d = new Date(t);
    days.push({
      key: d.toLocaleDateString("en-CA"),
      label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      revenue: 0
    });
  }
  for (const o of orders.filter(isSale)) {
    const row = days.find(d => d.key === new Date(o.created_at).toLocaleDateString("en-CA"));
    if (row) row.revenue += Number(o.grand_total);
  }
  return days;
}

// Who made the bills. Website orders and old bills (before staff login) have no name and are left out.
export function byStaff(orders: Order[]) {
  const map = new Map<string, { name: string; bills: number; amount: number; cancelled: number }>();
  for (const o of orders) {
    const name = (o.staff_name || "").trim();
    if (!name || o.status === "pending") continue;
    const row = map.get(name) || { name, bills: 0, amount: 0, cancelled: 0 };
    if (o.status === "cancelled") row.cancelled += 1;
    else { row.bills += 1; row.amount += Number(o.grand_total); }
    map.set(name, row);
  }
  return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
}
