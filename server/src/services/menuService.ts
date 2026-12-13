import { db, hasOrders } from "../db";
import { newId, slugId } from "../lib/ids";
import { CARD_MENU } from "../menuData";

export const menuItemId = (category: string, name: string, size: string) => slugId("mi", category, name, size);

// Rough starting recipe for every pizza (dough, cheese, sauce, box). Toppings are NOT included,
// so the owner should refine these on the Recipes screen. Other items start with no recipe.
const PIZZA_BASE: Record<string, Array<[string, number]>> = {
  Pan: [["Pizza Dough", 120], ["Mozzarella Cheese", 60], ["Pizza Sauce", 35], ["Regular Box", 1]],
  Regular: [["Pizza Dough", 180], ["Mozzarella Cheese", 90], ["Pizza Sauce", 50], ["Medium Box", 1]],
  Large: [["Pizza Dough", 260], ["Mozzarella Cheese", 130], ["Pizza Sauce", 70], ["Large Box", 1]]
};

const BASE_MATERIALS: Array<[string, string, number, number, number]> = [
  ["Pizza Dough", "grams", 20000, 2000, 0.08],
  ["Mozzarella Cheese", "grams", 8000, 1000, 0.55],
  ["Pizza Sauce", "grams", 5000, 500, 0.12],
  ["Regular Box", "pcs", 200, 30, 6],
  ["Medium Box", "pcs", 200, 30, 9],
  ["Large Box", "pcs", 150, 25, 13]
];

export function loadCardMenu(): { items: number; removed: number } {
  if (hasOrders()) {
    const err: any = new Error("Bill ban chuke hain, isliye menu card dobara load nahi ho sakta. Items ko Menu screen se badlein.");
    err.status = 409;
    throw err;
  }

  let removed = 0;

  db.transaction(() => {
    const upsert = db.prepare(`
      INSERT INTO menu_items(id, name, category, size, price, is_available, sort_order)
      VALUES (?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET
        name=excluded.name, category=excluded.category, size=excluded.size,
        price=excluded.price, sort_order=excluded.sort_order, updated_at=datetime('now')
    `);
    const keep = new Set<string>();
    CARD_MENU.forEach(([category, name, size, price], i) => {
      const id = menuItemId(category, name, size);
      keep.add(id);
      upsert.run(id, name, category, size, price, i + 1);
    });

    // Old sample items (no bills exist, so they can be removed safely).
    const old = db.prepare("SELECT id FROM menu_items").all() as { id: string }[];
    const del = db.prepare("DELETE FROM menu_items WHERE id=?");
    for (const o of old) {
      if (!keep.has(o.id)) { del.run(o.id); removed++; }
    }

    const mat = db.prepare(`
      INSERT OR IGNORE INTO raw_materials(id, name, unit, current_stock, min_alert_level, cost_per_unit)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const m of BASE_MATERIALS) mat.run(slugId("rm", m[0]), m[0], m[1], m[2], m[3], m[4]);

    const rec = db.prepare(`
      INSERT OR IGNORE INTO recipes(id, menu_item_id, raw_material_id, quantity_required)
      VALUES (?, ?, ?, ?)
    `);
    for (const [category, name, size] of CARD_MENU) {
      if (!category.endsWith("Pizza")) continue;
      for (const [material, qty] of PIZZA_BASE[size] || []) {
        rec.run(newId("rcp"), menuItemId(category, name, size), slugId("rm", material), qty);
      }
    }
  })();

  return { items: CARD_MENU.length, removed };
}
