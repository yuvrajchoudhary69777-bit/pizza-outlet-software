import { db } from "../db";
import { newId } from "../lib/ids";

export type CartLine = {
  menu_item_id: string;
  quantity: number;
};

export function deductForOrder(orderId: string, lines: CartLine[]): void {
  db.transaction(() => {
    const getRecipe = db.prepare(`
      SELECT raw_material_id, quantity_required
      FROM recipes
      WHERE menu_item_id=?
    `);

    const updateStock = db.prepare(`
      UPDATE raw_materials
      SET current_stock=current_stock-?, updated_at=datetime('now')
      WHERE id=?
    `);

    const insertLog = db.prepare(`
      INSERT INTO stock_logs(id, raw_material_id, change_type, quantity_change, reference_id, note)
      VALUES (?, ?, 'order_deduction', ?, ?, ?)
    `);

    const touched = new Set<string>();

    for (const line of lines) {
      const recipe = getRecipe.all(line.menu_item_id) as { raw_material_id: string; quantity_required: number }[];
      for (const r of recipe) {
        const qty = r.quantity_required * line.quantity;
        updateStock.run(qty, r.raw_material_id);
        insertLog.run(newId("log"), r.raw_material_id, -qty, orderId, "Order deduction");
        touched.add(r.raw_material_id);
      }
    }

    for (const materialId of touched) {
      const row = db.prepare("SELECT current_stock FROM raw_materials WHERE id=?").get(materialId) as { current_stock: number };
      if (row.current_stock <= 0) {
        db.prepare(`
          UPDATE menu_items
          SET is_available=0, updated_at=datetime('now')
          WHERE id IN (SELECT menu_item_id FROM recipes WHERE raw_material_id=?)
        `).run(materialId);

        db.prepare(`
          INSERT INTO sync_queue(entity, entity_id, op, payload)
          SELECT 'menu_item', id, 'upsert',
                 json_object('id', id, 'cloud_id', cloud_id, 'is_available', 0)
          FROM menu_items
          WHERE id IN (SELECT menu_item_id FROM recipes WHERE raw_material_id=?)
        `).run(materialId);
      }
    }

    db.prepare("UPDATE orders SET stock_deducted=1, updated_at=datetime('now') WHERE id=?").run(orderId);
  })();
}

// Items that were switched off only because an ingredient ran out come back when stock is back.
// Items the owner hid by hand (manual_hidden=1) are never touched here.
// The website is told too, otherwise it would keep showing the item as "not available".
export function refreshAvailability(): void {
  const back = db.prepare(`
    SELECT id, cloud_id FROM menu_items
    WHERE is_available=0 AND manual_hidden=0
      AND NOT EXISTS (
        SELECT 1
        FROM recipes r
        JOIN raw_materials m ON m.id=r.raw_material_id
        WHERE r.menu_item_id=menu_items.id AND m.current_stock<=0
      )
  `).all() as { id: string; cloud_id: string | null }[];

  const turnOn = db.prepare("UPDATE menu_items SET is_available=1, updated_at=datetime('now') WHERE id=?");
  const queue = db.prepare(`
    INSERT INTO sync_queue(entity, entity_id, op, payload)
    VALUES ('menu_item', ?, 'upsert', ?)
  `);
  for (const item of back) {
    turnOn.run(item.id);
    queue.run(item.id, JSON.stringify({ id: item.id, cloud_id: item.cloud_id, is_available: 1 }));
  }
}

export function restoreForOrder(orderId: string): void {
  db.transaction(() => {
    const rows = db.prepare(`
      SELECT raw_material_id, SUM(ABS(quantity_change)) AS qty
      FROM stock_logs
      WHERE reference_id=? AND change_type='order_deduction'
      GROUP BY raw_material_id
    `).all(orderId) as { raw_material_id: string; qty: number }[];

    for (const r of rows) {
      db.prepare(`
        UPDATE raw_materials
        SET current_stock=current_stock+?, updated_at=datetime('now')
        WHERE id=?
      `).run(r.qty, r.raw_material_id);

      db.prepare(`
        INSERT INTO stock_logs(id, raw_material_id, change_type, quantity_change, reference_id, note)
        VALUES (?, ?, 'order_cancel_restore', ?, ?, ?)
      `).run(newId("log"), r.raw_material_id, r.qty, orderId, "Cancelled order restore");
    }

    refreshAvailability();

    db.prepare("UPDATE orders SET stock_deducted=0, updated_at=datetime('now') WHERE id=?").run(orderId);
  })();
}

export function stockIn(rawMaterialId: string, quantity: number, costPerUnit?: number, note?: string): void {
  db.transaction(() => {
    db.prepare(`
      UPDATE raw_materials
      SET current_stock=current_stock+?,
          cost_per_unit=COALESCE(?, cost_per_unit),
          updated_at=datetime('now')
      WHERE id=?
    `).run(quantity, costPerUnit ?? null, rawMaterialId);

    db.prepare(`
      INSERT INTO stock_logs(id, raw_material_id, change_type, quantity_change, note)
      VALUES (?, ?, 'purchase_in', ?, ?)
    `).run(newId("log"), rawMaterialId, quantity, note || "Purchase");

    refreshAvailability();
  })();
}

export function wastage(rawMaterialId: string, quantity: number, note?: string): void {
  db.transaction(() => {
    db.prepare(`
      UPDATE raw_materials
      SET current_stock=current_stock-?, updated_at=datetime('now')
      WHERE id=?
    `).run(quantity, rawMaterialId);

    db.prepare(`
      INSERT INTO stock_logs(id, raw_material_id, change_type, quantity_change, note)
      VALUES (?, ?, 'wastage', ?, ?)
    `).run(newId("log"), rawMaterialId, -quantity, note || "Wastage");
  })();
}
