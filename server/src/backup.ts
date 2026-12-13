import fs from "node:fs";
import path from "node:path";
import { db, DB_PATH, PROJECT_ROOT } from "./db";

// Safe online backup (works even while the POS server is running, unlike copying pos.db by hand).
// Keeps the newest KEEP backups in <project>/backups.
const KEEP = 60;

async function main() {
  const dir = process.env.BACKUP_DIR || path.join(PROJECT_ROOT, "backups");
  fs.mkdirSync(dir, { recursive: true });

  const stamp = new Date().toLocaleString("sv-SE").replace(" ", "_").replace(/:/g, "-").slice(0, 16);
  const dest = path.join(dir, "pos-" + stamp + ".db");

  await db.backup(dest);

  const old = fs.readdirSync(dir).filter(f => /^pos-.*\.db$/.test(f)).sort().reverse().slice(KEEP);
  for (const f of old) fs.unlinkSync(path.join(dir, f));

  console.log("Backup ho gaya: " + dest);
  console.log("(Original database: " + DB_PATH + ")");
  db.close();
}

main().catch(err => {
  console.error("Backup fail hua:", err?.message || err);
  process.exit(1);
});
