// Builds the billing screen + the API and copies them next to the Electron code,
// so electron-builder can pack everything into one installer.
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const desktop = path.resolve(here, "..");
const root = path.resolve(desktop, "..");
const server = path.join(root, "server");
const client = path.join(root, "client");

function run(cmd, cwd) {
  console.log("\n> " + cmd + "   (" + path.basename(cwd) + ")");
  execSync(cmd, { cwd, stdio: "inherit" });
}

run("npm install", server);
run("npm install", client);

// The API: tsc may report type warnings, but it still writes the JavaScript.
try {
  run("npx tsc -p tsconfig.json", server);
} catch {
  console.warn("\n[!] tsc reported type problems (shown above). Continuing if dist/index.js was written.");
}
if (!fs.existsSync(path.join(server, "dist", "index.js"))) {
  console.error("[X] server/dist/index.js was not created. Fix the errors above and run again.");
  process.exit(1);
}

// The billing screen
run("npm run build:app", client);
if (!fs.existsSync(path.join(client, "dist", "index.html"))) {
  console.error("[X] client/dist/index.html was not created.");
  process.exit(1);
}

function copyFresh(from, to) {
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true });
}
copyFresh(path.join(server, "dist"), path.join(desktop, "server-dist"));
copyFresh(path.join(client, "dist"), path.join(desktop, "client-dist"));
console.log("\n[OK] server-dist and client-dist are ready.");
