import type { Perm, Role } from "../types";

// Same rules as the server (server/src/lib/auth.ts). The server is the one that really enforces them;
// this copy only hides buttons and menu items a person cannot use anyway.
const ALL: Perm[] = ["menu_edit", "stock_edit", "recipes", "reports", "cancel_order", "discount_any", "settings", "staff"];
export const ROLE_PERMS: Record<Role, Perm[]> = {
  cashier: [],
  manager: ["menu_edit", "stock_edit", "recipes", "reports", "cancel_order", "discount_any"],
  owner: ALL
};

export const roleName: Record<Role, string> = { cashier: "Cashier", manager: "Manager", owner: "Malik" };

export const roleHelp: Record<Role, string> = {
  cashier: "Bill banana aur dobara print karna. Bill cancel ya bada discount sirf Manager/Malik ki PIN se.",
  manager: "Cashier ka sab kuch, aur bill cancel, discount, menu aur daam, stock, recipe, reports.",
  owner: "Sab kuch. Settings (GST, FSSAI), staff aur PIN badalna, activity log bhi."
};

export const roleColor: Record<Role, string> = {
  owner: "bg-brand-red text-brand-cream",
  manager: "bg-brand-olive text-brand-cream",
  cashier: "bg-brand-gold text-brand-charcoal"
};

const WEAK = new Set(["0000", "1111", "2222", "3333", "4444", "5555", "6666", "7777", "8888", "9999", "1234", "4321", "1212", "2580", "0123"]);
export const weakPin = (pin: string) => WEAK.has(pin);
export const WEAK_PIN_MESSAGE = "Ye PIN bahut aasaan hai (jaise 1234 ya 1111). Koi aur 4 ank rakhein.";
