export type Category = string;
export type MenuSize = string;
export type PaymentMode = "cash" | "upi" | "card" | "split" | "online_paid" | "zomato" | "swiggy";
export type OrderType = "dine_in" | "takeaway" | "delivery";

export type MenuItem = {
  id: string;
  name: string;
  category: Category;
  size: MenuSize;
  price: number;
  is_available: number;
  sort_order?: number;
  recipe_count?: number;
  photo_key?: string;
  photo_v?: string | null;
};

export type CartLine = {
  menu_item_id: string;
  name: string;
  size: MenuSize;
  unit_price: number;
  quantity: number;
};

export type OrderItem = {
  id: string;
  menu_item_id: string;
  name: string;
  size: MenuSize;
  category: Category;
  quantity: number;
  unit_price: number;
  total_price: number;
};

export type GstMode = "none" | "regular" | "composition";

export type Outlet = {
  code: string;
  name: string;
  address: string;
  phone: string;
  gstin: string;
  legal_name?: string;
  fssai?: string;
  gst_mode?: GstMode; // undefined = owner has not chosen yet
  gst_rate?: number;
  prices_include_gst?: boolean;
};

export type OutletPreset = { code: string; name: string; city: string; address?: string; fssai?: string };

export type OutletState = {
  configured: boolean;
  outlet: Outlet | null;
  code_locked: boolean;
  presets: OutletPreset[];
};

export type Order = {
  id: string;
  order_number: number;
  bill_no?: string | null;
  outlet_code?: string | null;
  source: "walk_in" | "phone" | "website";
  order_type: OrderType;
  customer_name?: string | null;
  customer_phone?: string | null;
  phone_skipped?: number;
  customer_address?: string | null;
  staff_name?: string | null;
  approved_by?: string | null;
  cancelled_by?: string | null;
  subtotal: number;
  discount: number;
  tax: number;
  tax_mode?: "none" | "composition" | "inclusive" | "exclusive" | null;
  tax_rate?: number;
  grand_total: number;
  payment_mode: PaymentMode;
  aggregator?: "zomato" | "swiggy" | null;
  status: "pending" | "accepted" | "preparing" | "completed" | "cancelled";
  created_at: string;
  items: OrderItem[];
};

export type RawMaterial = {
  id: string;
  name: string;
  unit: "grams" | "ml" | "pcs";
  current_stock: number;
  min_alert_level: number;
  cost_per_unit: number;
  low_stock: number;
};

export type StockLog = {
  id: string;
  raw_material_id: string;
  change_type: string;
  quantity_change: number;
  reference_id?: string | null;
  note?: string | null;
  created_at: string;
};

export type SyncStatus = {
  cloud_configured: boolean;
  online: boolean;
  pending: number;
  failed: number;
  last_cycle_at: string | null;
  interval_ms: number;
  website_problems?: string[];
  cloud_needs_upgrade?: boolean;
};

export type Role = "cashier" | "manager" | "owner";
export type Perm = "menu_edit" | "stock_edit" | "recipes" | "reports" | "cancel_order" | "discount_any" | "settings" | "staff";
export type StaffTile = { id: string; name: string; role: Role };
export type StaffRow = StaffTile & { active: number; created_at: string };
export type Policy = { cashier_max_discount_pct: number };
export type AuditRow = { id: number; at: string; staff_name: string | null; role: string | null; action: string; detail: string | null };

export type DayTotals = {
  day: string; revenue: number; orders_count: number; bills_cancelled: number;
  cash: number; upi: number; card: number; zomato: number; swiggy: number; online: number; split: number;
};

export type DayClose = {
  day: string;
  close_time: string;
  opened: boolean;
  closed: boolean;
  due: boolean;
  opening_cash: number | null;
  opened_by: string | null;
  closing_cash: number | null;
  closed_by: string | null;
  closed_at: string | null;
  note: string | null;
  difference: number | null;
  expected_cash: number | null;
  totals: DayTotals;
};
