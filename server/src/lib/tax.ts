import type { Outlet } from "../db";

// One place that decides how GST is worked out, so the bill, the cart and the reports always agree.
//   none        : no GST on the bill
//   composition : composition scheme, shop cannot charge GST, bill says "Bill of Supply"
//   inclusive   : menu price already contains GST (total stays the same, GST is shown inside it)
//   exclusive   : GST is added on top of the menu price
export type TaxMode = "none" | "composition" | "inclusive" | "exclusive";

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function taxSetup(outlet: Outlet | null): { mode: TaxMode; rate: number } {
  const gst = outlet?.gst_mode;
  if (gst === "composition") return { mode: "composition", rate: 0 };
  if (gst === "regular") {
    const rate = Number(outlet?.gst_rate);
    const safe = Number.isFinite(rate) && rate > 0 && rate <= 28 ? rate : 5;
    return { mode: outlet?.prices_include_gst === false ? "exclusive" : "inclusive", rate: safe };
  }
  return { mode: "none", rate: 0 };
}

export function computeTotals(subtotal: number, discount: number, setup: { mode: TaxMode; rate: number }) {
  const net = Math.max(0, r2(subtotal - discount));
  let tax = 0;
  let grand = net;
  if (setup.mode === "inclusive") {
    tax = r2((net * setup.rate) / (100 + setup.rate));
  } else if (setup.mode === "exclusive") {
    tax = r2((net * setup.rate) / 100);
    grand = r2(net + tax);
  }
  return { net, tax, grand };
}

// GSTIN: 15 characters. Besides the shape, the last character is a check digit, so a typo is caught here.
const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export function gstinProblem(raw: string): string | null {
  const g = raw.trim().toUpperCase();
  if (!g) return null;
  if (g.length !== 15) return "GSTIN 15 character ka hota hai (abhi " + g.length + " hain).";
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return "GSTIN ka format galat hai. Certificate se dekhkar dobara likhein.";
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = CHARS.indexOf(g[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  if (CHARS[(36 - (sum % 36)) % 36] !== g[14]) return "GSTIN mein koi akshar ya ank galat lag raha hai. Certificate se milakar dekhein.";
  return null;
}
