import { Router } from "express";
import { db } from "../db";
import { slugId } from "../lib/ids";
import { audit } from "../lib/auth";
import { loadCardMenu, menuItemId } from "../services/menuService";

const r = Router();

function bad(message: string, status = 400): never {
  const err: any = new Error(message);
  err.status = status;
  throw err;
}

function clean(body: any) {
  const name = String(body?.name || "").trim();
  const category = String(body?.category || "").trim();
  const size = String(body?.size || "Standard").trim() || "Standard";
  const price = Number(body?.price);
  if (name.length < 2) bad("Item ka naam likhein.");
  if (!category) bad("Category likhein.");
  if (!Number.isFinite(price) || price < 0 || price > 100000) bad("Price sahi likhein.");
  return { name, category, size, price: Math.round(price * 100) / 100 };
}

const photoKey = (category: string, name: string) => slugId("ph", category, name);

r.get("/", (_req, res) => {
  const photos = new Map(
    (db.prepare("SELECT photo_key, updated_at FROM menu_photos").all() as { photo_key: string; updated_at: string }[])
      .map(p => [p.photo_key, p.updated_at])
  );
  const rows = db.prepare(`
    SELECT m.*, (SELECT COUNT(*) FROM recipes r WHERE r.menu_item_id = m.id) AS recipe_count
    FROM menu_items m
    ORDER BY m.sort_order, m.category, m.name, m.id
  `).all() as any[];
  res.json(rows.map(m => {
    const key = photoKey(m.category, m.name);
    return { ...m, photo_key: key, photo_v: photos.get(key) || null };
  }));
});

// Photo bytes for one dish (all sizes share it).
r.get("/photo/:key", (req, res) => {
  const row = db.prepare("SELECT mime, data, updated_at FROM menu_photos WHERE photo_key=?").get(req.params.key) as
    { mime: string; data: Buffer; updated_at: string } | undefined;
  if (!row) return res.status(404).end();
  res.setHeader("Content-Type", row.mime);
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.send(row.data);
});

// Body: { data: "data:image/jpeg;base64,..." } (the screen shrinks the picture first).
r.put("/:id/photo", (req, res, next) => {
  try {
    const item = db.prepare("SELECT category, name FROM menu_items WHERE id=?").get(req.params.id) as { category: string; name: string } | undefined;
    if (!item) bad("Item nahi mila.", 404);
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.data || ""));
    if (!m) bad("Sirf JPG, PNG ya WEBP photo chalegi.");
    const buf = Buffer.from(m![2], "base64");
    if (buf.length > 700 * 1024) bad("Photo bahut badi hai (700 KB se chhoti chahiye).");
    db.prepare(`
      INSERT INTO menu_photos(photo_key, mime, data, updated_at) VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(photo_key) DO UPDATE SET mime=excluded.mime, data=excluded.data, updated_at=datetime('now')
    `).run(photoKey(item!.category, item!.name), m![1], buf);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

r.delete("/:id/photo", (req, res, next) => {
  try {
    const item = db.prepare("SELECT category, name FROM menu_items WHERE id=?").get(req.params.id) as { category: string; name: string } | undefined;
    if (!item) bad("Item nahi mila.", 404);
    db.prepare("DELETE FROM menu_photos WHERE photo_key=?").run(photoKey(item!.category, item!.name));
    res.json({ ok: true });
  } catch (e) { next(e); }
});

r.post("/", (req, res, next) => {
  try {
    const v = clean(req.body);
    audit(req.staff, "menu_item_added", v.name + " (" + v.size + ") ₹" + v.price);
    const id = menuItemId(v.category, v.name, v.size);
    if (db.prepare("SELECT 1 FROM menu_items WHERE id=?").get(id)) bad("Yeh item (naam, category, size) pehle se hai.", 409);
    const max = (db.prepare("SELECT IFNULL(MAX(sort_order),0) AS m FROM menu_items").get() as { m: number }).m;
    db.prepare("INSERT INTO menu_items(id, name, category, size, price, is_available, sort_order) VALUES (?,?,?,?,?,1,?)")
      .run(id, v.name, v.category, v.size, v.price, max + 1);
    res.status(201).json({ ok: true, id });
  } catch (e) { next(e); }
});

r.put("/:id", (req, res, next) => {
  try {
    const v = clean(req.body);
    const row = db.prepare("SELECT id, name, size, price FROM menu_items WHERE id=?").get(req.params.id) as { id: string; name: string; size: string; price: number } | undefined;
    if (!row) bad("Item nahi mila.", 404);
    db.prepare("UPDATE menu_items SET name=?, category=?, size=?, price=?, updated_at=datetime('now') WHERE id=?")
      .run(v.name, v.category, v.size, v.price, req.params.id);
    if (row && Number(row.price) !== v.price) audit(req.staff, "price_changed", row.name + " (" + row.size + ") ₹" + row.price + " -> ₹" + v.price);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

r.delete("/:id", (req, res, next) => {
  try {
    if (db.prepare("SELECT 1 FROM order_items WHERE menu_item_id=? LIMIT 1").get(req.params.id)) {
      bad("Yeh item bik chuka hai, delete nahi ho sakta. Iski jagah 'Hide' karein.", 409);
    }
    const gone = db.prepare("SELECT name, size FROM menu_items WHERE id=?").get(req.params.id) as { name: string; size: string } | undefined;
    db.prepare("DELETE FROM menu_items WHERE id=?").run(req.params.id);
    if (gone) audit(req.staff, "menu_item_deleted", gone.name + " (" + gone.size + ")");
    res.json({ ok: true });
  } catch (e) { next(e); }
});

r.post("/load-card", (req, res, next) => {
  try {
    const out = loadCardMenu();
    audit(req.staff, "menu_card_loaded", out.items + " items");
    res.json({ ok: true, ...out });
  } catch (e) { next(e); }
});

r.post("/:id/availability", (req, res) => {
  const available = req.body.is_available ? 1 : 0;

  // Hide/Show pressed by a person = a manual choice that stock changes must not undo.
  db.prepare("UPDATE menu_items SET is_available=?, manual_hidden=?, updated_at=datetime('now') WHERE id=?")
    .run(available, available ? 0 : 1, req.params.id);

  db.prepare(`
    INSERT INTO sync_queue(entity, entity_id, op, payload)
    VALUES (
      'menu_item',
      ?,
      'upsert',
      (SELECT json_object('id', id, 'cloud_id', cloud_id, 'is_available', ?) FROM menu_items WHERE id=?)
    )
  `).run(req.params.id, available, req.params.id);

  res.json({ ok: true });
});

export default r;
