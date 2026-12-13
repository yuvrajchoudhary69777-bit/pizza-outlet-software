const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require("electron");
const fs = require("node:fs");
const net = require("node:net");
const http = require("node:http");
const path = require("node:path");
const { spawn } = require("node:child_process");

const PORT = 4001;
const URL = "http://localhost:" + PORT;

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const dataDir = path.join(app.getPath("userData"), "data");
const backupDir = path.join(app.getPath("userData"), "backups");
const dbPath = path.join(dataDir, "pos.db");
const envFile = path.join(app.getPath("userData"), ".env");
const settingsFile = path.join(app.getPath("userData"), "settings.json");
const logFile = path.join(app.getPath("userData"), "pos-error.log");

const serverDir = path.join(__dirname, "..", "server-dist");
const clientDist = app.isPackaged
  ? path.join(process.resourcesPath, "client-dist")
  : path.join(__dirname, "..", "client-dist");
const iconPath = path.join(__dirname, "..", "build", "icon.png");

let win = null;
let splash = null;
let quitting = false;

function log(message) {
  try {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    fs.appendFileSync(logFile, new Date().toISOString() + "  " + message + "\n");
  } catch {
    // logging must never crash the app
  }
}

process.on("uncaughtException", err => log("uncaughtException: " + (err && err.stack || err)));
process.on("unhandledRejection", err => log("unhandledRejection: " + (err && err.stack || err)));

function readSettings() {
  try {
    return JSON.parse(fs.readFileSync(settingsFile, "utf8"));
  } catch {
    return {};
  }
}

function saveSettings(patch) {
  const next = { ...readSettings(), ...patch };
  fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
  fs.writeFileSync(settingsFile, JSON.stringify(next, null, 2));
  return next;
}

const ENV_TEMPLATE = [
  "# Pizza Peddler POS settings. Save the file and restart the app after changing anything.",
  "",
  "# Cloud sync with head office (optional). Leave blank to run fully offline.",
  "SUPABASE_URL=",
  "SUPABASE_SERVICE_KEY=",
  "",
  "# auto   = website orders cut stock by themselves",
  "# accept = staff must press Accept on the Online button first",
  "WEBSITE_ORDERS_MODE=auto",
  ""
].join("\r\n");

function prepareEnvironment() {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(backupDir, { recursive: true });
  if (!fs.existsSync(envFile)) fs.writeFileSync(envFile, ENV_TEMPLATE);

  require("dotenv").config({ path: envFile });

  process.env.PORT = String(PORT);
  process.env.HOST = "127.0.0.1";
  process.env.DB_PATH = dbPath;
  process.env.BACKUP_DIR = backupDir;
  process.env.CLIENT_DIST = clientDist;
}

// seed.js and backup.js close the database when they finish, so they run as their own small process.
function runScript(name) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, [path.join(serverDir, name)], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
      windowsHide: true
    });
    let out = "";
    child.stdout.on("data", d => { out += d; });
    child.stderr.on("data", d => { out += d; });
    child.on("error", err => { log(name + " failed to start: " + err.message); resolve({ code: 1, out: String(err.message) }); });
    child.on("close", code => { if (code !== 0) log(name + " exited " + code + ": " + out); resolve({ code, out }); });
  });
}

function isPortFree(port) {
  return new Promise(resolve => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.once("listening", () => probe.close(() => resolve(true)));
    probe.listen(port, "127.0.0.1");
  });
}

function waitForServer(timeoutMs = 25000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const req = http.get(URL + "/health", res => {
        res.resume();
        if (res.statusCode === 200) return resolve();
        retry();
      });
      req.on("error", retry);
      req.setTimeout(1500, () => req.destroy());
    };
    const retry = () => {
      if (Date.now() - started > timeoutMs) return reject(new Error("POS server start nahi hua"));
      setTimeout(tick, 400);
    };
    tick();
  });
}

function showSplash() {
  splash = new BrowserWindow({ width: 420, height: 240, frame: false, resizable: false, alwaysOnTop: true, show: true, backgroundColor: "#EEDFC5", icon: iconPath });
  const html = `<body style="margin:0;background:#EEDFC5;color:#242424;font-family:Segoe UI,Arial,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh">
    <div style="width:64px;height:64px;border-radius:16px;background:#556B2F;display:grid;place-items:center;font-size:34px">🍕</div>
    <div style="margin-top:16px;font-size:22px;font-weight:800">Pizza Peddler POS</div>
    <div style="margin-top:6px;color:#6B5D42;font-size:14px">Start ho raha hai, ek second...</div></body>`;
  splash.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
}

function applyMenu() {
  const settings = readSettings();
  const template = [
    {
      label: "POS",
      submenu: [
        { label: "Reload", accelerator: "F5", click: () => win && win.reload() },
        { label: "Fullscreen", accelerator: "F11", click: () => win && win.setFullScreen(!win.isFullScreen()) },
        { type: "separator" },
        {
          label: "Bill seedha printer par chhape (print box ke bina)",
          type: "checkbox",
          checked: settings.silentPrint !== false,
          click: item => saveSettings({ silentPrint: item.checked })
        },
        {
          label: "Windows chalu hote hi POS khule",
          type: "checkbox",
          checked: app.getLoginItemSettings().openAtLogin,
          click: item => app.setLoginItemSettings({ openAtLogin: item.checked })
        },
        { type: "separator" },
        { label: "Abhi backup lo", click: () => void backupNow() },
        { label: "Backup folder kholein", click: () => shell.openPath(backupDir) },
        { label: "Data folder kholein", click: () => shell.openPath(dataDir) },
        { label: "Settings file kholein (cloud keys)", click: () => shell.openPath(envFile) },
        { type: "separator" },
        { label: "Band karein", accelerator: "Alt+F4", click: () => win && win.close() }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function backupNow() {
  const result = await runScript("backup.js");
  dialog.showMessageBox({
    type: result.code === 0 ? "info" : "error",
    message: result.code === 0 ? "Backup ho gaya." : "Backup nahi ho paya.",
    detail: result.code === 0 ? backupDir : result.out.slice(-500)
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1366,
    height: 768,
    show: false,
    backgroundColor: "#EEDFC5",
    autoHideMenuBar: true,
    title: "Pizza Peddler POS",
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });

  win.maximize();

  win.webContents.on("dom-ready", () => {
    // The screen's window.print() becomes a print to the default (thermal) printer.
    win.webContents.executeJavaScript("window.print = function () { return window.posDesktop && window.posDesktop.print(); };").catch(() => {});
  });

  // Links to outside websites open in the normal browser, not inside the POS.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  win.once("ready-to-show", () => {
    if (splash) { splash.close(); splash = null; }
    win.show();
  });

  win.on("close", event => {
    if (quitting) return;
    event.preventDefault();
    dialog.showMessageBox(win, {
      type: "question",
      buttons: ["Haan, band karo", "Nahi"],
      defaultId: 1,
      cancelId: 1,
      message: "POS band karna hai?",
      detail: "Band karne par billing ruk jayegi. Website orders ka stock tab tak nahi katega."
    }).then(({ response }) => {
      if (response === 0) { quitting = true; app.quit(); }
    });
  });

  win.loadURL(URL);
}

ipcMain.handle("pos-print", () => {
  if (!win) return false;
  const silent = readSettings().silentPrint !== false;
  return new Promise(resolve => {
    win.webContents.print({ silent, printBackground: false, margins: { marginType: "none" } }, (ok, reason) => {
      if (!ok && silent && reason !== "cancelled") {
        // no usable default printer: fall back to the normal print box so the bill is never lost
        win.webContents.print({ silent: false, printBackground: false, margins: { marginType: "none" } }, () => resolve(true));
        return;
      }
      resolve(ok);
    });
  });
});

app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.on("window-all-closed", () => app.quit());

app.whenReady().then(async () => {
  showSplash();

  try {
    prepareEnvironment();

    if (!(await isPortFree(PORT))) {
      throw new Error("Port " + PORT + " pehle se kisi aur program ne le rakha hai. Agar START-POS.bat ya doosra POS chal raha ho to use band karein.");
    }

    if (!fs.existsSync(dbPath)) {
      const seeded = await runScript("seed.js");
      if (seeded.code !== 0) throw new Error("Pehli baar ka menu bharne mein dikkat aayi:\n" + seeded.out.slice(-600));
    } else {
      await runScript("backup.js"); // a safe copy every time the app opens
    }

    require(path.join(serverDir, "index.js"));
    await waitForServer();

    applyMenu();
    createWindow();
  } catch (err) {
    log("startup failed: " + (err && err.stack || err));
    if (splash) { splash.close(); splash = null; }
    dialog.showErrorBox("POS shuru nahi ho paya", String(err && err.message || err) + "\n\nLog file: " + logFile);
    app.quit();
  }
});
