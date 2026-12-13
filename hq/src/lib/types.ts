export type Outlet = { code: string; name: string; address?: string | null };

export type OrderItem = { name: string; size: string; category: string; qty: number; amount: number };

export type Order = {
  id: string;
  outlet_code: string;
  bill_no: string | null;
  order_number: number;
  source: string;
  order_type: string;
  grand_total: number;
  discount: number;
  payment_mode: string;
  phone_skipped?: boolean;
  status: string;
  staff_name?: string | null;
  items: OrderItem[];
  created_at: string;
};

export type LowStock = {
  outlet_code: string;
  material: string;
  unit: string | null;
  current_stock: number;
  min_alert_level: number;
};

export type DayCloseRow = {
  outlet_code: string;
  day: string;
  cash: number;
  opening_cash: number | null;
  closing_cash: number | null;
  cash_difference: number | null;
  closed_by: string | null;
  closed_at: string | null;
};

export type Snapshot = {
  outlets: Outlet[];
  orders: Order[];
  lowStock: LowStock[];
  dayCloses: DayCloseRow[];
  loadedAt: Date;
};

export type RangeKey = "today" | "yesterday" | "7d" | "30d";
