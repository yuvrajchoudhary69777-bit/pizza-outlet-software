import "dotenv/config";
import { db, DB_PATH } from "./db";
import { slugId } from "./lib/ids";
import { loadCardMenu } from "./services/menuService";

const materials = [
  ["Pizza Dough", "grams", 20000, 2000, 0.08],
  ["Mozzarella Cheese", "grams", 8000, 1000, 0.55],
  ["Pizza Sauce", "grams", 5000, 500, 0.12],
  ["Capsicum", "grams", 3000, 400, 0.09],
  ["Onion", "grams", 4000, 500, 0.04],
  ["Tomato", "grams", 3000, 400, 0.05],
  ["Paneer", "grams", 2000, 300, 0.35],
  ["Sweet Corn", "grams", 1500, 250, 0.14],
  ["Oregano Sachet", "pcs", 500, 60, 1.2],
  ["Potato Fries Pack", "grams", 6000, 800, 0.11],
  ["Regular Box", "pcs", 200, 30, 6],
  ["Medium Box", "pcs", 200, 30, 9],
  ["Large Box", "pcs", 150, 25, 13]
] as const;

const materialId = (name: string) => slugId("rm", name);

db.transaction(() => {
  const insertMaterial = db.prepare(`
    INSERT OR IGNORE INTO raw_materials(id, name, unit, current_stock, min_alert_level, cost_per_unit)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const m of materials) {
    insertMaterial.run(materialId(m[0]), m[0], m[1], m[2], m[3], m[4]);
  }

})();

// Real menu card (Pizza Peddler). Skipped automatically if bills already exist.
try {
  console.log("Menu:", loadCardMenu());
} catch (e) {
  console.log("Menu card not reloaded:", (e as Error).message);
}

const counts = {
  menu_items: (db.prepare("SELECT COUNT(*) AS n FROM menu_items").get() as { n: number }).n,
  raw_materials: (db.prepare("SELECT COUNT(*) AS n FROM raw_materials").get() as { n: number }).n,
  recipes: (db.prepare("SELECT COUNT(*) AS n FROM recipes").get() as { n: number }).n
};

console.log("Seed complete:", DB_PATH);
console.log(counts);
db.close();
