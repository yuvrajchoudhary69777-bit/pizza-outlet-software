import { Router } from "express";
import { db } from "../db";
import { audit } from "../lib/auth";
import { stockIn, wastage } from "../services/inventoryService";

const r = Router();

const rawName = (id: string) => (db.prepare("SELECT name FROM raw_materials WHERE id=?").get(id) as { name: string } | undefined)?.name || id;

r.get("/", (_req, res) => {
  res.json(db.prepare(`
    SELECT *,
           CASE WHEN current_stock <= min_alert_level THEN 1 ELSE 0 END AS low_stock
    FROM raw_materials
    ORDER BY name
  `).all());
});

r.post("/stock-in", (req, res, next) => {
  try {
    const { raw_material_id, quantity, cost_per_unit, note } = req.body;
    if (!raw_material_id || !(Number(quantity) > 0)) {
      return res.status(400).json({ error: "raw_material_id and positive quantity are required" });
    }
    stockIn(raw_material_id, Number(quantity), cost_per_unit != null ? Number(cost_per_unit) : undefined, note);
    audit(req.staff, "stock_in", rawName(raw_material_id) + " +" + Number(quantity));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

r.post("/wastage", (req, res, next) => {
  try {
    const { raw_material_id, quantity, note } = req.body;
    if (!raw_material_id || !(Number(quantity) > 0)) {
      return res.status(400).json({ error: "raw_material_id and positive quantity are required" });
    }
    wastage(raw_material_id, Number(quantity), note);
    audit(req.staff, "wastage", rawName(raw_material_id) + " -" + Number(quantity) + (note ? " (" + note + ")" : ""));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

r.get("/logs/:materialId", (req, res) => {
  res.json(db.prepare(`
    SELECT * FROM stock_logs
    WHERE raw_material_id=?
    ORDER BY created_at DESC, rowid DESC
    LIMIT 200
  `).all(req.params.materialId));
});

export default r;
