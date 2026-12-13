import type { Outlet } from "../types";

// Same rules as the server (server/src/lib/tax.ts). The server is the one that decides the final bill;
// this copy only lets the screen show the customer's total before the bill is saved.
export type TaxMode = "none" | "composition" | "inclusive" | "exclusive";
export type TaxSetup = { mode: TaxMode; rate: number };

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function taxSetup(outlet: Outlet | null): TaxSetup {
  const gst = outlet?.gst_mode;
  if (gst === "composition") return { mode: "composition", rate: 0 };
  if (gst === "regular") {
    const rate = Number(outlet?.gst_rate);
    const safe = Number.isFinite(rate) && rate > 0 && rate <= 28 ? rate : 5;
    return { mode: outlet?.prices_include_gst === false ? "exclusive" : "inclusive", rate: safe };
  }
  return { mode: "none", rate: 0 };
}

export function computeTotals(subtotal: number, discount: number, setup: TaxSetup) {
  const net = Math.max(0, r2(subtotal - discount));
  let tax = 0;
  let grand = net;
  if (setup.mode === "inclusive") tax = r2((net * setup.rate) / (100 + setup.rate));
  if (setup.mode === "exclusive") {
    tax = r2((net * setup.rate) / 100);
    grand = r2(net + tax);
  }
  return { net, tax, grand };
}

// Tax is split half CGST, half SGST (shop and customer in the same state).
export function splitTax(tax: number) {
  const cgst = r2(tax / 2);
  return { cgst, sgst: r2(tax - cgst) };
}

export const rateText = (rate: number) => String(Number(rate.toFixed(2)));
export const halfRateText = (rate: number) => String(Number((rate / 2).toFixed(2)));
