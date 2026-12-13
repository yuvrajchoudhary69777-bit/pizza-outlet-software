import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { SCHEMA_SQL } from "./schema";

export const PROJECT_ROOT = path.resolve(__dirname, "../..");

function resolveDbPath(): string {
  const raw = (process.env.DB_PATH || "").trim();
  if (!raw) return path.resolve(__dirname, "../../data/pos.db");
  return path.isAbsolute(raw) ? raw : path.resolve(PROJECT_ROOT, raw);
}

export const DB_PATH = resolveDbPath();

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(SCHEMA_SQL);
migrate();

function migrateMenuTable(): void {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='menu_items'").get() as { sql: string } | undefined;
  if (!row) return;
  const hasChecks = /CHECK\s*\(/i.test(row.sql);
  const hasSort = /sort_order/i.test(row.sql);
  if (!hasChecks && hasSort) return;

  // Old menu table had fixed category/size lists. Rebuild it without them (keeps all rows and ids).
  db.pragma("foreign_keys = OFF");
  try {
    db.transaction(() => {
      db.exec(`
        CREATE TABLE menu_items_new (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          category TEXT NOT NULL,
          size TEXT NOT NULL,
          price REAL NOT NULL,
          is_available INTEGER NOT NULL DEFAULT 1,
          cloud_id TEXT,
          sort_order INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO menu_items_new (id, name, category, size, price, is_available, cloud_id, updated_at)
          SELECT id, name, category, size, price, is_available, cloud_id, updated_at FROM menu_items;
        DROP TABLE menu_items;
        ALTER TABLE menu_items_new RENAME TO menu_items;
      `);
    })();
  } finally {
    db.pragma("foreign_keys = ON");
  }
}

function migrate(): void {
  migrateMenuTable();
  const cols = db.prepare("PRAGMA table_info(orders)").all() as { name: string }[];
  if (!cols.some(c => c.name === "stock_deducted")) {
    db.exec("ALTER TABLE orders ADD COLUMN stock_deducted INTEGER NOT NULL DEFAULT 0");
  }

  if (!cols.some(c => c.name === "outlet_code")) {
    db.exec("ALTER TABLE orders ADD COLUMN outlet_code TEXT");
  }
  if (!cols.some(c => c.name === "bill_no")) {
    db.exec("ALTER TABLE orders ADD COLUMN bill_no TEXT");
  }
  if (!cols.some(c => c.name === "customer_address")) {
    db.exec("ALTER TABLE orders ADD COLUMN customer_address TEXT");
  }
  if (!cols.some(c => c.name === "phone_skipped")) {
    db.exec("ALTER TABLE orders ADD COLUMN phone_skipped INTEGER NOT NULL DEFAULT 0");
  }
  // GST: what tax rule was used on this bill (so a reprint always shows the same thing).
  if (!cols.some(c => c.name === "tax_mode")) {
    db.exec("ALTER TABLE orders ADD COLUMN tax_mode TEXT");
  }
  if (!cols.some(c => c.name === "tax_rate")) {
    db.exec("ALTER TABLE orders ADD COLUMN tax_rate REAL NOT NULL DEFAULT 0");
  }

  // v16: who made the bill, who approved a big discount, who cancelled it (local only, not sent to the cloud).
  // v18: Zomato / Swiggy bills (stored as online_paid + which app it came from).
  if (!cols.some(c => c.name === "aggregator")) {
    db.exec("ALTER TABLE orders ADD COLUMN aggregator TEXT");
  }
  for (const col of ["staff_name", "approved_by", "cancelled_by"]) {
    if (!cols.some(c => c.name === col)) db.exec("ALTER TABLE orders ADD COLUMN " + col + " TEXT");
  }

  // Items the owner hid by hand must stay hidden when stock comes back (only stock-out hides are undone).
  const menuCols = db.prepare("PRAGMA table_info(menu_items)").all() as { name: string }[];
  if (!menuCols.some(c => c.name === "manual_hidden")) {
    db.exec("ALTER TABLE menu_items ADD COLUMN manual_hidden INTEGER NOT NULL DEFAULT 0");
    // Anything already hidden that is NOT hidden because of an empty ingredient was hidden by hand.
    db.exec(`
      UPDATE menu_items SET manual_hidden=1
      WHERE is_available=0 AND NOT EXISTS (
        SELECT 1 FROM recipes r JOIN raw_materials m ON m.id=r.raw_material_id
        WHERE r.menu_item_id=menu_items.id AND m.current_stock<=0
      )
    `);
  }

  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='orders'")
    .get() as { sql: string } | undefined;

  if (row && !row.sql.includes("'accepted'")) {
    db.pragma("foreign_keys = OFF");
    db.exec("BEGIN");
    try {
      db.exec("ALTER TABLE orders RENAME TO orders_old");
      db.exec(SCHEMA_SQL);
      db.exec(`
        INSERT INTO orders (
          id, order_number, source, order_type, customer_name, customer_phone,
          subtotal, discount, tax, grand_total, payment_mode, status, cloud_id,
          synced_to_cloud, stock_deducted, created_at, updated_at
        )
        SELECT
          id, order_number, source, order_type, customer_name, customer_phone,
          subtotal, discount, tax, grand_total, payment_mode, status, cloud_id,
          synced_to_cloud, 0, created_at, COALESCE(updated_at, created_at)
        FROM orders_old
      `);
      db.exec("DROP TABLE orders_old");
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    } finally {
      db.pragma("foreign_keys = ON");
    }
  }
}

export function nextOrderNumber(): number {
  return db.transaction(() => {
    const row = db.prepare("SELECT value FROM counters WHERE name='order_number'").get() as { value: number };
    const next = row.value + 1;
    db.prepare("UPDATE counters SET value=? WHERE name='order_number'").run(next);
    return next;
  })();
}

export function getMeta(key: string): string | null {
  const row = db.prepare("SELECT value FROM sync_meta WHERE key=?").get(key) as { value: string } | undefined;
  return row?.value || null;
}

export function setMeta(key: string, value: string): void {
  db.prepare(`
    INSERT INTO sync_meta(key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value
  `).run(key, value);
}

// ---- Outlet identity (one POS install = one outlet) -------------------------------------
export type GstMode = "none" | "regular" | "composition";

export type Outlet = {
  code: string;
  name: string;
  address: string;
  phone: string;
  gstin: string;
  // Added in v15. Old saved outlets do not have them (gst_mode undefined = owner has not chosen yet).
  legal_name?: string;
  fssai?: string;
  gst_mode?: GstMode;
  gst_rate?: number;
  prices_include_gst?: boolean;
};

export function getOutlet(): Outlet | null {
  const raw = getMeta("outlet");
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Outlet;
  } catch {
    return null;
  }
}

export function saveOutlet(outlet: Outlet): void {
  setMeta("outlet", JSON.stringify(outlet));
}

export function hasOrders(): boolean {
  return !!db.prepare("SELECT 1 FROM orders LIMIT 1").get();
}
