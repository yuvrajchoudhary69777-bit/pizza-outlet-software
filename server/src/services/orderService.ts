import { db, getOutlet, nextOrderNumber } from "../db";
import { newId } from "../lib/ids";
import { r2, computeTotals, taxSetup } from "../lib/tax";
import { audit, getPolicy, requireApproval, StaffInfo } from "../lib/auth";
import { CartLine, deductForOrder, restoreForOrder } from "./inventoryService";

export type OrderInput = {
  source: "walk_in" | "phone" | "website";
  order_type: "dine_in" | "takeaway" | "delivery";
  customer_name?: string | null;
  customer_phone?: string | null;
  phone_skipped?: boolean;
  customer_address?: string | null;
  discount?: number;
  tax?: number;
  payment_mode: "cash" | "upi" | "card" | "online_paid" | "split" | "zomato" | "swiggy";
  items: CartLine[];
  cloud_id?: string | null;
  confirm?: boolean;
};

function queueOrderSync(orderId: string): void {
  db.prepare(`
    INSERT INTO sync_queue(entity, entity_id, op, payload)
    SELECT 'order', id, 'upsert',
      json_object(
        'id', id,
        'outlet_code', outlet_code,
        'bill_no', bill_no,
        'order_number', order_number,
        'source', source,
        'order_type', order_type,
        'customer_name', customer_name,
        'customer_phone', customer_phone,
        'customer_address', customer_address,
        'phone_skipped', json(CASE WHEN phone_skipped=1 THEN 'true' ELSE 'false' END),
        'subtotal', subtotal,
        'discount', discount,
        'tax', tax,
        'grand_total', grand_total,
        'payment_mode', COALESCE(aggregator, payment_mode),
        'status', status,
        'staff_name', staff_name,
        'cloud_id', cloud_id,
        'items', json((
          SELECT json_group_array(json_object(
            'name', m.name, 'size', m.size, 'category', m.category,
            'qty', oi.quantity, 'amount', oi.total_price))
          FROM order_items oi
          JOIN menu_items m ON m.id = oi.menu_item_id
          WHERE oi.order_id = orders.id
        )),
        'created_at', created_at
      )
    FROM orders
    WHERE id=?
  `).run(orderId);
}

// Who is doing this (counter staff) and, if a cashier needs one, a manager's PIN.
export type Actor = { actor?: StaffInfo; approvalPin?: string };

export function createOrder(input: OrderInput, who: Actor = {}) {
  if (!input.items?.length) {
    const err: any = new Error("Order must contain at least one item");
    err.status = 400;
    throw err;
  }

  // Zomato / Swiggy bills are kept as "online paid" plus the app name, so the day close can total them separately.
  let aggregator: string | null = null;
  if (input.payment_mode === "zomato" || input.payment_mode === "swiggy") {
    aggregator = input.payment_mode;
    input.payment_mode = "online_paid";
  }
  if (!["cash", "upi", "card", "online_paid", "split"].includes(input.payment_mode)) {
    const err: any = new Error("Payment ka tareeka galat hai.");
    err.status = 400;
    throw err;
  }

  // Counter orders (walk-in / phone) must carry the customer's name and a valid mobile number.
  // Website orders arrive with their own customer details, so they are exempt.
  let phoneSkipped = 0;
  if (input.source !== "website") {
    // Zomato / Swiggy hide the customer's details from the restaurant, so name and number are optional there.
    const name = String(input.customer_name || "").trim() || (aggregator ? (aggregator === "zomato" ? "Zomato order" : "Swiggy order") : "");
    const phone = String(input.customer_phone || "").replace(/\D/g, "");
    if (name.length < 2) {
      const err: any = new Error("Customer ka naam zaroori hai.");
      err.status = 400;
      throw err;
    }
    if (aggregator && !phone) {
      input.customer_phone = null; // not counted as "number refused"
    } else if (input.phone_skipped) {
      // Customer refused to share a number: allowed, but counted so the owner can see it.
      phoneSkipped = 1;
      input.customer_phone = null;
    } else {
      if (!/^[6-9]\d{9}$/.test(phone)) {
        const err: any = new Error("Customer ka sahi 10 digit mobile number zaroori hai.");
        err.status = 400;
        throw err;
      }
      input.customer_phone = phone;
    }
    input.customer_name = name;

    // Delivery needs an address for the rider; for other order types it is optional.
    const address = String(input.customer_address || "").replace(/\s+/g, " ").trim().slice(0, 300);
    // (Zomato / Swiggy: their rider has the address, so it is not asked here.)
    if (input.order_type === "delivery" && !aggregator && address.length < 8) {
      const err: any = new Error("Delivery ke liye customer ka poora address likhein (ghar/flat, area).");
      err.status = 400;
      throw err;
    }
    input.customer_address = address || null;
  } else {
    input.customer_address = String(input.customer_address || "").trim().slice(0, 300) || null;
  }

  // Never trust the numbers sent from outside: quantity must be a sensible whole number.
  for (const line of input.items) {
    const q = Number(line.quantity);
    if (!Number.isInteger(q) || q < 1 || q > 99) {
      const err: any = new Error("Quantity 1 se 99 ke beech ek poora number honi chahiye.");
      err.status = 400;
      throw err;
    }
    line.quantity = q;
  }

  const id = newId("ord");
  const confirm = input.confirm ?? input.source !== "website";

  db.transaction(() => {
    const orderNumber = nextOrderNumber();
    const outletCode = getOutlet()?.code || "POS";
    const billNo = outletCode + "-" + orderNumber;
    const getItem = db.prepare("SELECT id, price FROM menu_items WHERE id=?");

    let subtotal = 0;
    const lines = input.items.map(line => {
      const item = getItem.get(line.menu_item_id) as { id: string; price: number } | undefined;
      if (!item) throw new Error("Menu item not found: " + line.menu_item_id);
      const total = item.price * line.quantity;
      subtotal += total;
      return { ...line, unit_price: item.price, total_price: total };
    });

    // Discount can never be negative or more than the bill.
    const askedDiscount = Number(input.discount || 0);
    const discount = r2(Math.min(Math.max(0, Number.isFinite(askedDiscount) ? askedDiscount : 0), subtotal));

    // GST is worked out here from the outlet's Settings. Counter screens cannot choose their own tax.
    // Website orders arrive with their own tax (already paid online), so that one is kept (never negative).
    // A cashier may give a small discount alone; a bigger one needs a manager or owner PIN.
    let approvedBy: string | null = null;
    if (who.actor && who.actor.role === "cashier" && input.source !== "website" && discount > 0) {
      const limitPct = getPolicy().cashier_max_discount_pct;
      if (discount > (subtotal * limitPct) / 100 + 0.005) {
        approvedBy = requireApproval(who.actor, who.approvalPin, "Itne discount ke liye Manager ya Malik ki PIN chahiye (cashier " + limitPct + "% tak de sakta hai).");
        audit(who.actor, "discount_approved", "Discount ₹" + discount + " (bill ₹" + subtotal + "), approve: " + approvedBy);
      }
    }

    const setup = taxSetup(getOutlet());
    let tax: number;
    let grandTotal: number;
    let taxMode: string;
    let taxRate: number;
    if (input.source === "website") {
      const askedTax = Number(input.tax || 0);
      tax = r2(Math.max(0, Number.isFinite(askedTax) ? askedTax : 0));
      grandTotal = r2(Math.max(0, subtotal - discount) + tax);
      taxMode = tax > 0 ? "exclusive" : "none";
      taxRate = tax > 0 ? setup.rate : 0;
    } else {
      const t = computeTotals(subtotal, discount, setup);
      tax = t.tax;
      grandTotal = t.grand;
      taxMode = setup.mode;
      taxRate = setup.rate;
    }
    const status = confirm ? "preparing" : "pending";

    db.prepare(`
      INSERT INTO orders(
        id, order_number, outlet_code, bill_no, source, order_type, customer_name, customer_phone,
        subtotal, discount, tax, grand_total, payment_mode, status, cloud_id, phone_skipped, customer_address,
        tax_mode, tax_rate, staff_name, approved_by, aggregator
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      orderNumber,
      outletCode,
      billNo,
      input.source,
      input.order_type,
      input.customer_name || null,
      input.customer_phone || null,
      subtotal,
      discount,
      tax,
      grandTotal,
      input.payment_mode,
      status,
      input.cloud_id || null,
      phoneSkipped,
      input.customer_address || null,
      taxMode,
      taxRate,
      who.actor?.name || (input.source === "website" ? "Website" : null),
      approvedBy,
      aggregator
    );

    const insertItem = db.prepare(`
      INSERT INTO order_items(id, order_id, menu_item_id, quantity, unit_price, total_price)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const line of lines) {
      insertItem.run(newId("oi"), id, line.menu_item_id, line.quantity, line.unit_price, line.total_price);
    }

    if (confirm) deductForOrder(id, input.items);
    queueOrderSync(id);
  })();

  return getOrder(id);
}

export function acceptOrder(id: string) {
  const row = db.prepare("SELECT id, status, stock_deducted FROM orders WHERE id=?")
    .get(id) as { id: string; status: string; stock_deducted: number } | undefined;

  if (!row) {
    const err: any = new Error("Order not found");
    err.status = 404;
    throw err;
  }

  if (row.status === "cancelled") {
    const err: any = new Error("Cancelled order cannot be accepted");
    err.status = 409;
    throw err;
  }

  if (row.status === "accepted" || row.status === "completed") {
    return getOrder(id);
  }

  const lines = db.prepare("SELECT menu_item_id, quantity FROM order_items WHERE order_id=?")
    .all(id) as CartLine[];

  db.transaction(() => {
    if (!row.stock_deducted) deductForOrder(id, lines);
    db.prepare("UPDATE orders SET status='accepted', updated_at=datetime('now') WHERE id=?").run(id);
    queueOrderSync(id);
  })();

  return getOrder(id);
}

// Counter staff press "Complete" once the food has gone out / been handed over.
export function completeOrder(id: string) {
  const row = db.prepare("SELECT status FROM orders WHERE id=?").get(id) as { status: string } | undefined;
  if (!row) {
    const err: any = new Error("Order not found");
    err.status = 404;
    throw err;
  }
  if (row.status === "cancelled") {
    const err: any = new Error("Cancel hue bill ko complete nahi kar sakte.");
    err.status = 409;
    throw err;
  }
  if (row.status === "pending") {
    const err: any = new Error("Ye online order abhi accept nahi hua. Pehle Online se Accept karein.");
    err.status = 409;
    throw err;
  }
  if (row.status !== "completed") {
    db.transaction(() => {
      db.prepare("UPDATE orders SET status='completed', updated_at=datetime('now') WHERE id=?").run(id);
      queueOrderSync(id);
    })();
  }
  return getOrder(id);
}

export function cancelOrder(id: string, who: Actor = {}) {
  const row = db.prepare("SELECT status, bill_no, grand_total FROM orders WHERE id=?").get(id) as { status: string; bill_no: string | null; grand_total: number } | undefined;
  if (!row) {
    const err: any = new Error("Order not found");
    err.status = 404;
    throw err;
  }

  if (row.status !== "cancelled") {
    // Cancelling a bill removes money from the day's sale, so a cashier needs a manager/owner PIN.
    const by = requireApproval(who.actor, who.approvalPin, "Bill cancel karne ke liye Manager ya Malik ki PIN chahiye.");
    db.transaction(() => {
      restoreForOrder(id);
      db.prepare("UPDATE orders SET status='cancelled', cancelled_by=?, updated_at=datetime('now') WHERE id=?").run(by, id);
      queueOrderSync(id);
    })();
    audit(who.actor, "bill_cancelled", (row.bill_no || id) + " ₹" + row.grand_total + (who.actor?.name !== by ? ", approve: " + by : ""));
  }

  return getOrder(id);
}

export function getOrder(id: string) {
  const order = db.prepare("SELECT * FROM orders WHERE id=?").get(id) as any;
  if (!order) return null;

  order.items = db.prepare(`
    SELECT oi.*, m.name, m.size, m.category
    FROM order_items oi
    JOIN menu_items m ON m.id=oi.menu_item_id
    WHERE oi.order_id=?
    ORDER BY oi.rowid ASC
  `).all(id);

  return order;
}

export function listOrders(filter: { status?: string; source?: string; date?: string }) {
  const where: string[] = [];
  const params: any[] = [];

  if (filter.status) {
    where.push("status=?");
    params.push(filter.status);
  }
  if (filter.source) {
    where.push("source=?");
    params.push(filter.source);
  }
  if (filter.date) {
    where.push("date(created_at,'localtime')=?");
    params.push(filter.date);
  }

  const sql = `
    SELECT * FROM orders
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY created_at DESC
    LIMIT 200
  `;

  return db.prepare(sql).all(...params);
}

export function websiteQueue() {
  const orders = db.prepare(`
    SELECT * FROM orders
    WHERE source='website' AND status='pending'
    ORDER BY created_at ASC
    LIMIT 25
  `).all() as any[];

  const itemStmt = db.prepare(`
    SELECT oi.*, m.name, m.size, m.category
    FROM order_items oi
    JOIN menu_items m ON m.id=oi.menu_item_id
    WHERE oi.order_id=?
  `);

  return orders.map(order => ({
    ...order,
    items: itemStmt.all(order.id)
  }));
}
