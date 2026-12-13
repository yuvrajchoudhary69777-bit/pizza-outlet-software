import { dayTotals, getDayRow, localToday } from "./dayClose";
import { r2 } from "../lib/tax";
import { db, getMeta, getOutlet, Outlet, setMeta } from "../db";
import { supabase, isCloudConfigured } from "../lib/supabase";
import { logger } from "../lib/logger";
import { createOrder } from "./orderService";

const POLL_MS = Number(process.env.SYNC_INTERVAL_MS || 10000);
let timer: NodeJS.Timeout | null = null;
let running = false;
let lastOnline = false;
let lastCycleAt: string | null = null;

// Website orders that could not be brought to the counter (shown to staff so nothing is lost silently).
const websiteProblems = new Map<string, string>();
// Set when the cloud tables are older than this POS (owner has not run the newer mirror.sql yet).
let cloudNeedsUpgrade = false;

const EXTRA_CLOUD_COLUMNS: Record<string, string[]> = {
  orders_mirror: ["staff_name"],
  stock_summary_daily: ["card", "other_paid", "bills_cancelled", "zomato", "swiggy", "opening_cash", "closing_cash", "cash_difference", "closed_by", "closed_at"]
};

// Newer fields are sent when the cloud has room for them. If the cloud table is older and says
// "column not found", send again without those fields so billing data still reaches Head Office.
async function upsertCompat(table: string, payload: Record<string, any>, onConflict: string) {
  if (!supabase) return;
  const first = await supabase.from(table).upsert(payload, { onConflict });
  if (!first.error) return;

  const extras = (EXTRA_CLOUD_COLUMNS[table] || []).filter(c => c in payload);
  const msg = String(first.error.message || "");
  const columnProblem = /column|schema cache/i.test(msg) && extras.some(c => msg.includes(c));
  if (!columnProblem) throw first.error;

  const trimmed = { ...payload };
  for (const c of extras) delete trimmed[c];
  const second = await supabase.from(table).upsert(trimmed, { onConflict });
  if (second.error) throw second.error;
  cloudNeedsUpgrade = true;
  logger.error("Cloud table " + table + " is old: run the newer server/supabase/mirror.sql in Supabase. Sent without new fields.");
}

export function startSyncWorker(): void {
  if (!isCloudConfigured) return;
  if (timer) clearInterval(timer);
  timer = setInterval(() => void runCycle(false), POLL_MS);
  void runCycle(false);
}

export async function runCycle(manual = false): Promise<void> {
  if (!isCloudConfigured || running) return;
  running = true;

  try {
    await pullWebsiteOrders();
    enqueueDailySummary(manual);
    enqueueLowStock();
    await pushQueue();
    lastOnline = true;
    lastCycleAt = new Date().toISOString();
  } catch (err: any) {
    lastOnline = false;
    logger.error("Sync failed", err?.message || err);
  } finally {
    running = false;
  }
}

async function pullWebsiteOrders(): Promise<void> {
  if (!supabase) return;

  // Every outlet shares one cloud project, so each POS must only take the website orders meant for it.
  const outlet = getOutlet();
  if (!outlet) return;

  const { data, error } = await supabase
    .from("website_orders")
    .select("*, website_order_items(*)")
    .eq("counter_status", "ready_for_counter")
    .eq("outlet_code", outlet.code)
    .order("created_at", { ascending: true })
    .limit(50);

  if (error) throw error;
  if (!data?.length) { websiteProblems.clear(); return; }

  const exists = db.prepare("SELECT 1 FROM orders WHERE cloud_id=?");

  // "auto" (default): a website order cuts stock straight away, nobody has to press Accept.
  // "accept": the order waits in the Online drawer until staff press Accept & Print KOT.
  const autoDeduct = (process.env.WEBSITE_ORDERS_MODE || "auto").trim().toLowerCase() !== "accept";
  const findItem = db.prepare("SELECT id FROM menu_items WHERE id=? OR cloud_id=?");

  for (const webOrder of data as any[]) {
    try {
      if (!exists.get(webOrder.id)) {
        const rawItems = (webOrder.website_order_items || []) as any[];

        // The website saves the order first and its items a moment later. If we look in between,
        // wait for the next cycle instead of marking an empty order as received (it would be lost).
        if (!rawItems.length) continue;

        // Every item must be one the POS knows. An order is never imported half (the customer has
        // already paid for all of it) and never marked "received" without a bill. It stays waiting
        // in the cloud and is shown to staff until the menu is fixed.
        const items: { menu_item_id: string; quantity: number }[] = [];
        const unknown: string[] = [];
        for (const item of rawItems) {
          const hit = findItem.get(item.local_menu_item_id, item.local_menu_item_id) as { id: string } | undefined;
          if (hit) items.push({ menu_item_id: hit.id, quantity: Number(item.quantity) });
          else unknown.push(item.item_name || item.local_menu_item_id);
        }
        if (unknown.length) {
          const text = "Website order (" + (webOrder.customer_name || "customer") + ") mein ye item POS menu mein nahi mila: " + unknown.join(", ") + ". Menu theek karein.";
          if (!websiteProblems.has(webOrder.id)) logger.error(text);
          websiteProblems.set(webOrder.id, text);
          continue;
        }

        createOrder({
          source: "website",
          order_type: webOrder.order_type || "delivery",
          customer_name: webOrder.customer_name,
          customer_phone: webOrder.customer_phone,
          customer_address: webOrder.customer_address ?? webOrder.address ?? null,
          discount: Number(webOrder.discount || 0),
          tax: Number(webOrder.tax || 0),
          payment_mode: webOrder.payment_mode || "online_paid",
          cloud_id: webOrder.id,
          items,
          confirm: autoDeduct
        });
      }

      const done = await supabase
        .from("website_orders")
        .update({ counter_status: "received_at_counter" })
        .eq("id", webOrder.id);
      if (done.error) throw done.error;
      websiteProblems.delete(webOrder.id);
    } catch (err: any) {
      logger.error("Could not import website order", err?.message || err);
    }
  }
}

async function pushQueue(): Promise<void> {
  if (!supabase) return;

  const rows = db.prepare(`
    SELECT * FROM sync_queue
    WHERE processed_at IS NULL AND attempts < 10
    ORDER BY id ASC
    LIMIT 50
  `).all() as any[];

  for (const row of rows) {
    try {
      const payload = JSON.parse(row.payload);

      if (row.entity === "order") {
        await upsertCompat("orders_mirror", payload, "id");
        db.prepare("UPDATE orders SET synced_to_cloud=1 WHERE id=?").run(row.entity_id);
      }

      if (row.entity === "menu_item") {
        const targetId = payload.cloud_id || payload.id;
        const upd = await supabase
          .from("menu_items")
          .update({ is_available: Boolean(payload.is_available) })
          .eq("id", targetId)
          .select("id");
        if (upd.error) throw upd.error;
        if (!upd.data?.length) {
          // The cloud has no row for this item yet (new or renamed item): create it so the website can see it.
          const m = db.prepare("SELECT name, size, price, is_available FROM menu_items WHERE id=?").get(payload.id) as any;
          if (m) {
            const ins = await supabase.from("menu_items").upsert(
              { id: targetId, name: m.name, size: m.size, price: m.price, is_available: Boolean(m.is_available) },
              { onConflict: "id" }
            );
            if (ins.error) throw ins.error;
          }
        }
      }

      if (row.entity === "stock_summary") {
        await upsertCompat("stock_summary_daily", payload, "outlet_code,day");
      }

      if (row.entity === "low_stock") {
        const del = await supabase.from("outlet_low_stock").delete().eq("outlet_code", payload.outlet_code);
        if (del.error) throw del.error;
        if (payload.rows.length) {
          const ins = await supabase.from("outlet_low_stock").insert(payload.rows);
          if (ins.error) throw ins.error;
        }
      }

      if (row.entity === "outlet") {
        // The cloud table only has these columns; extra local settings (FSSAI, GST type...) stay on the outlet PC.
        const cloudRow = { code: payload.code, name: payload.name, address: payload.address, phone: payload.phone, gstin: payload.gstin };
        const { error } = await supabase.from("outlets").upsert(cloudRow, { onConflict: "code" });
        if (error) throw error;
      }

      db.prepare("UPDATE sync_queue SET processed_at=datetime('now'), last_error=NULL WHERE id=?").run(row.id);
    } catch (err: any) {
      db.prepare("UPDATE sync_queue SET attempts=attempts+1, last_error=? WHERE id=?")
        .run(String(err?.message || err).slice(0, 500), row.id);
    }
  }
}

export function queueOutletSync(outlet: Outlet): void {
  db.transaction(() => {
    db.prepare("DELETE FROM sync_queue WHERE entity='outlet' AND processed_at IS NULL").run();
    db.prepare("INSERT INTO sync_queue(entity, entity_id, op, payload) VALUES ('outlet', ?, 'upsert', ?)")
      .run(outlet.code, JSON.stringify(outlet));
  })();
}

// Tells head office which raw materials are at or below their alert level at this outlet.
export function enqueueLowStock(): void {
  const outlet = getOutlet();
  if (!outlet) return;

  const rows = db.prepare(`
    SELECT name, unit, current_stock, min_alert_level
    FROM raw_materials
    WHERE current_stock <= min_alert_level
    ORDER BY current_stock ASC
  `).all() as any[];

  const payload = {
    outlet_code: outlet.code,
    rows: rows.map(r => ({
      outlet_code: outlet.code,
      material: r.name,
      unit: r.unit,
      current_stock: Math.round(r.current_stock * 100) / 100,
      min_alert_level: r.min_alert_level
    }))
  };
  const json = JSON.stringify(payload);
  if (getMeta("low_stock_snapshot") === json) return;

  db.transaction(() => {
    db.prepare("DELETE FROM sync_queue WHERE entity='low_stock' AND processed_at IS NULL").run();
    db.prepare("INSERT INTO sync_queue(entity, entity_id, op, payload) VALUES ('low_stock', ?, 'upsert', ?)")
      .run(outlet.code, json);
    setMeta("low_stock_snapshot", json);
  })();
}

export function enqueueDailySummary(force = false): boolean {
  if (!getOutlet()) return false; // do not push anonymous numbers to a shared cloud
  const day = localToday();
  const t = dayTotals(day);
  const dc = getDayRow(day);
  const row: any = {
    day,
    revenue: t.revenue,
    cash: t.cash,
    upi: t.upi,
    card: t.card,
    zomato: t.zomato,
    swiggy: t.swiggy,
    other_paid: r2(t.online + t.split),
    orders_count: t.orders_count,
    bills_cancelled: t.bills_cancelled,
    opening_cash: dc?.opening_cash ?? null,
    closing_cash: dc?.closing_cash ?? null,
    cash_difference: dc?.difference ?? null,
    closed_by: dc?.closed_by ?? null,
    // stored as UTC by SQLite; make it a proper timestamp for the cloud
    closed_at: dc?.closed_at ? dc.closed_at.replace(" ", "T") + "Z" : null
  };

  row.outlet_code = getOutlet()!.code;
  const json = JSON.stringify(row);
  if (!force && getMeta("daily_summary") === json) return false;

  db.transaction(() => {
    db.prepare(`
      DELETE FROM sync_queue
      WHERE entity='stock_summary' AND entity_id=? AND processed_at IS NULL
    `).run(row.day);

    db.prepare(`
      INSERT INTO sync_queue(entity, entity_id, op, payload)
      VALUES ('stock_summary', ?, 'upsert', ?)
    `).run(row.day, json);

    setMeta("daily_summary", json);
  })();

  return true;
}

export function syncStatus() {
  const pending = db.prepare("SELECT COUNT(*) AS n FROM sync_queue WHERE processed_at IS NULL AND attempts < 10")
    .get() as { n: number };

  const failed = db.prepare("SELECT COUNT(*) AS n FROM sync_queue WHERE processed_at IS NULL AND attempts >= 10")
    .get() as { n: number };

  return {
    cloud_configured: isCloudConfigured,
    online: isCloudConfigured && lastOnline,
    pending: pending.n,
    failed: failed.n,
    last_cycle_at: lastCycleAt,
    interval_ms: POLL_MS,
    website_problems: Array.from(websiteProblems.values()),
    cloud_needs_upgrade: cloudNeedsUpgrade
  };
}
