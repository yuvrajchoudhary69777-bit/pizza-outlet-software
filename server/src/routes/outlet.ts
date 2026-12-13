import { Router } from "express";
import { db, getOutlet, hasOrders, saveOutlet, Outlet, GstMode } from "../db";
import { gstinProblem } from "../lib/tax";
import { audit } from "../lib/auth";
import { queueOutletSync } from "../services/syncService";

const r = Router();

// Quick-pick presets for the first-run screen. Address and FSSAI come from the shops' FSSAI certificates,
// so the owner does not have to type them. Everything stays editable in Settings.
const PRESETS = [
  {
    code: "MNG",
    name: "Pizza Peddler - Mango",
    city: "Jamshedpur",
    address: "Shop No. 1, Road No. 16, Pardih, Mango, Jamshedpur - 831020",
    fssai: "21122254000540"
  },
  {
    code: "DHK",
    name: "Pizza Peddler - Dhatkidih",
    city: "Jamshedpur",
    address: "Shop No. 21, Dhatkidih Market, Dhatkidih, Bistupur, Jamshedpur - 831001",
    fssai: "21124060000024"
  }
];

function view() {
  const outlet = getOutlet();
  return {
    configured: !!outlet,
    outlet,
    code_locked: !!outlet && hasOrders(),
    presets: PRESETS
  };
}

const fail = (message: string, status = 400) => {
  const err: any = new Error(message);
  err.status = status;
  return err;
};

r.get("/", (_req, res) => {
  res.json(view());
});

r.put("/", (req, res, next) => {
  try {
    const body = req.body || {};
    const current = getOutlet();

    const next_: Outlet = {
      code: String(body.code || "").trim().toUpperCase(),
      name: String(body.name || "").trim(),
      address: String(body.address || "").replace(/\s+/g, " ").trim().slice(0, 200),
      phone: String(body.phone || "").replace(/[^\d+ -]/g, "").trim(),
      gstin: String(body.gstin || "").trim().toUpperCase(),
      legal_name: String(body.legal_name || "").replace(/\s+/g, " ").trim().slice(0, 80),
      fssai: String(body.fssai || "").replace(/\D/g, ""),
      // Not sent (older screen) = keep what is saved; nothing saved yet = owner has not chosen.
      gst_mode: body.gst_mode === undefined ? current?.gst_mode : (body.gst_mode as GstMode),
      gst_rate: body.gst_rate === undefined ? current?.gst_rate : Number(body.gst_rate),
      prices_include_gst: body.prices_include_gst === undefined ? current?.prices_include_gst : body.prices_include_gst !== false
    };

    if (!/^[A-Z0-9]{2,6}$/.test(next_.code)) throw fail("Outlet code 2 se 6 letter/number ka hona chahiye (jaise MNG).");
    if (next_.name.length < 2) throw fail("Outlet ka naam likhna zaroori hai.");

    if (next_.fssai && next_.fssai.length !== 14) {
      throw fail("FSSAI number 14 ank ka hota hai (abhi " + next_.fssai.length + " hain). Certificate se dekhkar likhein, ya khali chhod dein.");
    }

    if (next_.gst_mode !== undefined && !["none", "regular", "composition"].includes(next_.gst_mode)) {
      throw fail("GST ka type sahi chunein.");
    }
    if (next_.gst_mode === "regular") {
      const rate = Number(next_.gst_rate);
      if (!Number.isFinite(rate) || rate <= 0 || rate > 28) throw fail("GST ka rate 0 se bada aur 28 se chhota likhein (jaise 5).");
      next_.gst_rate = Math.round(rate * 100) / 100;
    }

    const gstinError = gstinProblem(next_.gstin);
    if (gstinError) throw fail(gstinError);

    if (current && current.code !== next_.code && hasOrders()) {
      throw fail("Bill ban chuke hain, isliye outlet code nahi badal sakte. Naam, address, phone badal sakte hain.", 409);
    }

    // First-time setup on a POS that already has bills (upgrade): stamp the old bills too.
    if (!current) {
      db.prepare(`
        UPDATE orders
        SET outlet_code=?, bill_no=? || '-' || order_number
        WHERE outlet_code IS NULL
      `).run(next_.code, next_.code);
    }

    saveOutlet(next_);
    queueOutletSync(next_);
    audit(req.staff, "settings_saved", "GST: " + (next_.gst_mode ?? "chuna nahi") + (next_.gst_mode === "regular" ? " " + next_.gst_rate + "%" : "") + ", FSSAI " + (next_.fssai ? "bhara" : "khali"));
    res.json(view());
  } catch (err) {
    next(err);
  }
});

export default r;
