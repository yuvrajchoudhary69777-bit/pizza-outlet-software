import { supabase } from "./supabase";
import { rangeBounds } from "./stats";
import type { LowStock, DayCloseRow, Order, Outlet, RangeKey, Snapshot } from "./types";

const PAGE = 1000;

const BASE_COLUMNS = "id,outlet_code,bill_no,order_number,source,order_type,grand_total,discount,payment_mode,phone_skipped,status,items,created_at";

async function fetchOrders(startIso: string, endIso: string): Promise<Order[]> {
  if (!supabase) return [];
  const rows: Order[] = [];
  // The newer "staff_name" column may not exist yet if the owner has not run the latest mirror.sql.
  let columns = BASE_COLUMNS + ",staff_name";
  // Supabase returns at most 1000 rows per request, so read page by page.
  for (let page = 0; page < 20; page++) {
    let { data, error } = await supabase
      .from("orders_mirror")
      .select(columns)
      .gte("created_at", startIso)
      .lt("created_at", endIso)
      .order("created_at", { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error && columns.includes("staff_name") && /staff_name/.test(error.message || "")) {
      columns = BASE_COLUMNS;
      ({ data, error } = await supabase
        .from("orders_mirror")
        .select(columns)
        .gte("created_at", startIso)
        .lt("created_at", endIso)
        .order("created_at", { ascending: false })
        .range(page * PAGE, page * PAGE + PAGE - 1));
    }
    if (error) throw error;
    rows.push(...((data || []) as unknown as Order[]));
    if (!data || data.length < PAGE) break;
  }
  return rows.map(o => ({ ...o, outlet_code: o.outlet_code || "?", items: Array.isArray(o.items) ? o.items : [] }));
}

export async function loadSnapshot(range: RangeKey): Promise<Snapshot> {
  const { start, end } = rangeBounds(range);

  if (!supabase) return demoSnapshot(range);

  const [outlets, orders, low] = await Promise.all([
    supabase.from("outlets").select("code,name,address").order("code"),
    fetchOrders(start.toISOString(), end.toISOString()),
    supabase.from("outlet_low_stock").select("outlet_code,material,unit,current_stock,min_alert_level").order("current_stock")
  ]);
  if (outlets.error) throw outlets.error;
  if (low.error) throw low.error;

  // Day close (cash counted morning and night). If the cloud tables are not upgraded yet this is simply empty.
  const fromDay = start.toLocaleDateString("en-CA");
  const toDay = new Date(end.getTime() - 1).toLocaleDateString("en-CA");
  const dc = await supabase
    .from("stock_summary_daily")
    .select("outlet_code,day,cash,opening_cash,closing_cash,cash_difference,closed_by,closed_at")
    .gte("day", fromDay)
    .lte("day", toDay)
    .not("closed_at", "is", null)
    .order("day", { ascending: false });

  return {
    outlets: (outlets.data || []) as Outlet[],
    orders,
    lowStock: (low.data || []) as LowStock[],
    dayCloses: dc.error ? [] : ((dc.data || []) as unknown as DayCloseRow[]),
    loadedAt: new Date()
  };
}

// ---------------------------------------------------------------------------------------
// Demo data (shown only when no Supabase keys are filled in). Numbers are made up.
// ---------------------------------------------------------------------------------------
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const MENU: Array<[string, string, string, number]> = [
  ["Margherita", "Regular", "Pizza", 149], ["Margherita", "Medium", "Pizza", 249], ["Margherita", "Large", "Pizza", 399],
  ["Farmhouse", "Medium", "Pizza", 329], ["Farmhouse", "Large", "Pizza", 499], ["Peppy Paneer", "Medium", "Pizza", 349],
  ["Cheese Burst", "Medium", "Pizza", 379], ["Garlic Bread", "Standard", "Sides", 99], ["French Fries", "Standard", "Sides", 89],
  ["Choco Lava Cake", "Standard", "Sides", 79], ["Pepsi 500ml", "Standard", "Beverages", 50]
];

const DEMO_OUTLETS: Outlet[] = [
  { code: "MNG", name: "Pizza Peddler - Mango" },
  { code: "DHK", name: "Pizza Peddler - Dhatkidih" },
  { code: "BST", name: "Pizza Peddler - Bistupur (demo)" }
];

let demoCache: Order[] | null = null;

function demoOrders(): Order[] {
  if (demoCache) return demoCache;
  const rand = rng(42);
  const out: Order[] = [];
  const now = new Date();
  const modes = ["cash", "cash", "upi", "upi", "upi", "card", "online_paid", "split"];
  let n = 1000;

  for (let d = 0; d < 31; d++) {
    DEMO_OUTLETS.forEach((outlet, oi) => {
      const base = [48, 36, 28][oi];
      const count = Math.round(base * (0.75 + rand() * 0.5) * (d === 0 ? 0.55 : 1));
      for (let i = 0; i < count; i++) {
        n++;
        const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, 11 + Math.floor(rand() * 12), Math.floor(rand() * 60));
        if (at > now) continue;
        const items = Array.from({ length: 1 + Math.floor(rand() * 3) }, () => {
          const m = MENU[Math.floor(rand() * rand() * MENU.length)];
          const qty = 1 + Math.floor(rand() * 2);
          return { name: m[0], size: m[1], category: m[2], qty, amount: m[3] * qty };
        });
        const subtotal = items.reduce((s, it) => s + it.amount, 0);
        const discount = rand() < 0.15 ? 20 : 0;
        out.push({
          id: "demo" + n,
          outlet_code: outlet.code,
          bill_no: outlet.code + "-" + n,
          order_number: n,
          source: rand() < 0.2 ? "website" : "walk_in",
          order_type: ["takeaway", "dine_in", "delivery"][Math.floor(rand() * 3)],
          grand_total: subtotal - discount,
          discount,
          payment_mode: modes[Math.floor(rand() * modes.length)],
          phone_skipped: rand() < 0.07,
          status: rand() < 0.03 ? "cancelled" : "completed",
          items,
          created_at: at.toISOString()
        });
      }
    });
  }
  demoCache = out.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return demoCache;
}

function demoSnapshot(range: RangeKey): Snapshot {
  const { start, end } = rangeBounds(range);
  return {
    outlets: DEMO_OUTLETS,
    orders: demoOrders().filter(o => new Date(o.created_at) >= start && new Date(o.created_at) < end),
    lowStock: [
      { outlet_code: "MNG", material: "Paneer", unit: "grams", current_stock: 280, min_alert_level: 300 },
      { outlet_code: "MNG", material: "Oregano Sachet", unit: "pcs", current_stock: 55, min_alert_level: 60 },
      { outlet_code: "DHK", material: "Mozzarella Cheese", unit: "grams", current_stock: 640, min_alert_level: 1000 },
      { outlet_code: "DHK", material: "Medium Box", unit: "pcs", current_stock: 0, min_alert_level: 30 }
    ],
    dayCloses: [],
    loadedAt: new Date()
  };
}
