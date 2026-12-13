import { Router } from "express";
import { db } from "../db";

const r = Router();

r.get("/today", (_req, res) => {
  const summary = db.prepare(`
    SELECT COUNT(*) AS orders_count,
           IFNULL(SUM(CASE WHEN phone_skipped=1 THEN 1 END),0) AS no_phone_count,
           IFNULL(SUM(grand_total),0) AS revenue,
           IFNULL(SUM(tax),0) AS tax,
           IFNULL(SUM(CASE WHEN payment_mode='cash' THEN grand_total END),0) AS cash,
           IFNULL(SUM(CASE WHEN payment_mode='upi' THEN grand_total END),0) AS upi,
           IFNULL(SUM(CASE WHEN payment_mode='card' THEN grand_total END),0) AS card,
           IFNULL(SUM(CASE WHEN payment_mode='online_paid' AND aggregator IS NULL THEN grand_total END),0) AS online,
           IFNULL(SUM(CASE WHEN aggregator='zomato' THEN grand_total END),0) AS zomato,
           IFNULL(SUM(CASE WHEN aggregator='swiggy' THEN grand_total END),0) AS swiggy,
           IFNULL(SUM(CASE WHEN payment_mode='split' THEN grand_total END),0) AS split
    FROM orders
    WHERE status!='cancelled'
      AND date(created_at,'localtime')=date('now','localtime')
  `).get();

  const top = db.prepare(`
    SELECT m.name, m.size, SUM(oi.quantity) AS qty, SUM(oi.total_price) AS amount
    FROM order_items oi
    JOIN orders o ON o.id=oi.order_id
    JOIN menu_items m ON m.id=oi.menu_item_id
    WHERE o.status!='cancelled'
      AND date(o.created_at,'localtime')=date('now','localtime')
    GROUP BY m.id
    ORDER BY qty DESC
    LIMIT 10
  `).all();

  const consumption = db.prepare(`
    SELECT m.name, m.unit,
           ROUND(SUM(ABS(l.quantity_change)),2) AS consumed,
           ROUND(SUM(ABS(l.quantity_change) * m.cost_per_unit),2) AS cost
    FROM stock_logs l
    JOIN raw_materials m ON m.id=l.raw_material_id
    WHERE l.change_type='order_deduction'
      AND date(l.created_at,'localtime')=date('now','localtime')
    GROUP BY m.id
    ORDER BY consumed DESC
  `).all();

  const lowStock = db.prepare(`
    SELECT name, unit, current_stock, min_alert_level
    FROM raw_materials
    WHERE current_stock <= min_alert_level
    ORDER BY current_stock ASC
  `).all();

  res.json({ summary, top, consumption, lowStock });
});

export default r;
