import { Router } from "express";
import { db } from "../db";
import { newId } from "../lib/ids";
import { audit } from "../lib/auth";

const r = Router();

r.get("/:menuItemId", (req, res) => {
  res.json(db.prepare(`
    SELECT r.id, r.raw_material_id, r.quantity_required,
           m.name, m.unit, m.cost_per_unit
    FROM recipes r
    JOIN raw_materials m ON m.id=r.raw_material_id
    WHERE r.menu_item_id=?
    ORDER BY m.name
  `).all(req.params.menuItemId));
});

r.put("/:menuItemId", (req, res, next) => {
  try {
    const lines = (req.body.lines || [])
      .filter((x: any) => x.raw_material_id && Number(x.quantity_required) > 0);

    db.transaction(() => {
      db.prepare("DELETE FROM recipes WHERE menu_item_id=?").run(req.params.menuItemId);

      const insert = db.prepare(`
        INSERT INTO recipes(id, menu_item_id, raw_material_id, quantity_required)
        VALUES (?, ?, ?, ?)
      `);

      for (const line of lines) {
        insert.run(newId("rcp"), req.params.menuItemId, line.raw_material_id, Number(line.quantity_required));
      }
    })();

    const item = db.prepare("SELECT name, size FROM menu_items WHERE id=?").get(req.params.menuItemId) as { name: string; size: string } | undefined;
    audit(req.staff, "recipe_changed", (item ? item.name + " (" + item.size + ")" : req.params.menuItemId) + ", " + lines.length + " cheezein");
    res.json({ ok: true, lines: lines.length });
  } catch (err) {
    next(err);
  }
});

r.get("/:menuItemId/cost", (req, res) => {
  const row = db.prepare(`
    SELECT IFNULL(SUM(r.quantity_required * m.cost_per_unit), 0) AS food_cost
    FROM recipes r
    JOIN raw_materials m ON m.id=r.raw_material_id
    WHERE r.menu_item_id=?
  `).get(req.params.menuItemId) as { food_cost: number };

  const item = db.prepare("SELECT price FROM menu_items WHERE id=?")
    .get(req.params.menuItemId) as { price: number } | undefined;

  const price = item?.price || 0;
  const foodCost = row.food_cost || 0;

  res.json({
    food_cost: foodCost,
    price,
    margin: price - foodCost,
    food_cost_pct: price > 0 ? Number(((foodCost / price) * 100).toFixed(1)) : 0
  });
});

export default r;
