import { customerProblem } from "../lib/customer";
import { AlertTriangle, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import { api } from "../api";
import CartPanel from "../components/CartPanel";
import { useFeedback } from "../components/Feedback";
import KOTPreview from "../components/KOTPreview";
import MenuGrid from "../components/MenuGrid";
import OnlineOrdersDrawer from "../components/OnlineOrdersDrawer";
import ReceiptPreview from "../components/ReceiptPreview";
import { billLabel, rupee } from "../lib/format";
import { useAuth } from "../lib/auth";
import { useOutlet } from "../lib/outlet";
import type { CartLine, Category, MenuItem, MenuSize, Order, OrderType, PaymentMode, RawMaterial } from "../types";


function printSoon() {
  window.setTimeout(() => window.print(), 150);
}

export default function POSBilling() {
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [pickedCategory, setCategory] = useState<Category>("");
  const [pickedSize, setSize] = useState<MenuSize>("");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [phoneSkipped, setPhoneSkipped] = useState(false);
  const [customerAddress, setCustomerAddress] = useState("");
  const [discount, setDiscount] = useState(0);
  const [paymentMode, setPaymentMode] = useState<Exclude<PaymentMode, "online_paid">>("cash");
  const [orderType, setOrderType] = useState<OrderType>("takeaway");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [printMode, setPrintMode] = useState<"bill" | "kot">("bill");
  const [lowStock, setLowStock] = useState<RawMaterial[]>([]);
  const [hideLow, setHideLow] = useState(false);
  const { toast, confirm } = useFeedback();
  const { outlet } = useOutlet();
  const { can } = useAuth();
  const [hideSetup, setHideSetup] = useState(false);
  const setupMissing: string[] = [];
  if (outlet && can("settings")) {
    if (!outlet.fssai) setupMissing.push("FSSAI number");
    if (outlet.gst_mode === undefined) setupMissing.push("GST type");
    else if (outlet.gst_mode !== "none" && !outlet.gstin) setupMissing.push("GSTIN");
    if (!outlet.address) setupMissing.push("address");
  }

  async function loadMenu() {
    try {
      setMenu(await api.get<MenuItem[]>("/menu"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load menu");
    }
  }

  async function loadLowStock() {
    try {
      const all = await api.get<RawMaterial[]>("/inventory");
      setLowStock(all.filter(m => m.current_stock <= m.min_alert_level));
    } catch {
      // the status bar already tells the user when the server is down
    }
  }

  useEffect(() => {
    void loadMenu();
    void loadLowStock();
  }, []);

  const cartQty = useMemo(() => Object.fromEntries(cart.map(x => [x.menu_item_id, x.quantity])), [cart]);

  const categories = useMemo(() => {
    const seen: Category[] = [];
    for (const item of menu) if (!seen.includes(item.category)) seen.push(item.category);
    return seen;
  }, [menu]);
  const category = categories.includes(pickedCategory) ? pickedCategory : categories[0] || "";

  const sizes = useMemo(() => {
    const seen: MenuSize[] = [];
    for (const item of menu) if (item.category === category && !seen.includes(item.size)) seen.push(item.size);
    return seen;
  }, [menu, category]);
  const size = sizes.includes(pickedSize) ? pickedSize : sizes.includes("Regular") ? "Regular" : sizes[0] || "";

  const visible = useMemo(() => {
    const term = search.toLowerCase().trim();
    // Searching looks through the whole menu, so staff never have to guess the category.
    if (term) return menu.filter(item => item.name.toLowerCase().includes(term) || item.category.toLowerCase().includes(term));
    return menu.filter(item => {
      if (item.category !== category) return false;
      if (sizes.length > 1 && item.size !== size) return false;
      return true;
    });
  }, [menu, category, size, sizes, search]);

  function addItem(item: MenuItem) {
    if (!item.is_available) return;
    setCart(current => {
      const found = current.find(x => x.menu_item_id === item.id);
      if (found) {
        return current.map(x => x.menu_item_id === item.id ? { ...x, quantity: x.quantity + 1 } : x);
      }
      return [...current, {
        menu_item_id: item.id,
        name: item.name,
        size: item.size,
        unit_price: Number(item.price),
        quantity: 1
      }];
    });
  }

  function changeQty(id: string, delta: number) {
    setCart(current => current.flatMap(line => {
      if (line.menu_item_id !== id) return [line];
      const qty = line.quantity + delta;
      return qty > 0 ? [{ ...line, quantity: qty }] : [];
    }));
  }

  async function confirmOrder() {
    if (!cart.length || submitting) return;

    const aggregatorBill = paymentMode === "zomato" || paymentMode === "swiggy";
    const missing = customerProblem(customerName, customerPhone, phoneSkipped, orderType, customerAddress, aggregatorBill);
    if (missing) {
      setError(missing);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const order = await api.post<Order>("/orders", {
        source: "walk_in",
        order_type: orderType,
        customer_name: customerName.trim() || (aggregatorBill ? (paymentMode === "zomato" ? "Zomato order" : "Swiggy order") : ""),
        customer_phone: phoneSkipped ? null : customerPhone,
        phone_skipped: phoneSkipped,
        customer_address: customerAddress.trim() || null,
        discount: Math.min(discount, cart.reduce((n, x) => n + x.unit_price * x.quantity, 0)),
        payment_mode: paymentMode,
        items: cart.map(x => ({ menu_item_id: x.menu_item_id, quantity: x.quantity }))
      });

      setPrintMode("bill");
      setPrintOrder(order);
      setCart([]);
      setCustomerName("");
      setCustomerPhone("");
      setPhoneSkipped(false);
      setCustomerAddress("");
      setDiscount(0);
      await loadMenu();
      void loadLowStock();
      printSoon();
      toast("Bill " + billLabel(order) + " save ho gaya · " + rupee(order.grand_total), {
        action: { label: "Print again", onClick: () => { setPrintMode("bill"); setPrintOrder(order); printSoon(); } }
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save order");
    } finally {
      setSubmitting(false);
    }
  }

  function acceptedOnline(order: Order) {
    setPrintMode("kot");
    setPrintOrder(order);
    void loadMenu();
    void loadLowStock();
    printSoon();
  }

  async function clearCart() {
    const ok = await confirm({
      title: "Poora order clear karein?",
      message: cart.length + " item(s) hata diye jayenge.",
      confirmLabel: "Haan, clear karo",
      danger: true
    });
    if (ok) setCart([]);
  }

  const confirmRef = useRef(confirmOrder);
  confirmRef.current = confirmOrder;

  const onKey = useCallback((e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT");
    if ((e.key === "/" || e.key === "F2") && !typing) {
      e.preventDefault();
      document.getElementById("menu-search")?.focus();
    }
    if (e.key === "F9" || (e.key === "Enter" && e.ctrlKey)) {
      e.preventDefault();
      void confirmRef.current();
    }
  }, []);

  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onKey]);

  return (
    <>
      <div className="flex h-full min-h-0 flex-col lg:flex-row">
        <section className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-neutral-800 p-4">
            <div>
              <h1 className="text-xl font-black">Fast Billing</h1>
              <p className="text-xs text-neutral-500">Offline billing and recipe stock deduction</p>
            </div>
            <OnlineOrdersDrawer onAccepted={acceptedOnline} />
          </div>

          {setupMissing.length > 0 && !hideSetup && (
            <div className="flex items-center gap-3 border-b border-brand-gold bg-brand-gold/30 px-4 py-2 text-xs text-brand-charcoal">
              <AlertTriangle size={16} className="shrink-0" />
              <span className="flex-1">
                <b>Bill par ye abhi nahi chhap raha:</b> {setupMissing.join(", ")}.{" "}
                <NavLink to="/settings" className="font-black underline">Settings mein bharein</NavLink>
              </span>
              <button aria-label="Hide" onClick={() => setHideSetup(true)}><X size={14} /></button>
            </div>
          )}

          {lowStock.length > 0 && !hideLow && (
            <div className="flex items-center gap-3 border-b border-amber-900/60 bg-amber-950/60 px-4 py-2 text-xs text-amber-200">
              <AlertTriangle size={16} className="shrink-0" />
              <span className="flex-1">
                <b>Stock kam hai:</b> {lowStock.slice(0, 4).map(m => m.name).join(", ")}{lowStock.length > 4 ? " +" + (lowStock.length - 4) + " aur" : ""}.{" "}
                {can("stock_edit") ? <NavLink to="/inventory" className="font-black underline">Inventory dekhein</NavLink> : <b>Manager ko batayein.</b>}
              </span>
              <button aria-label="Hide" onClick={() => setHideLow(true)}><X size={14} /></button>
            </div>
          )}

          <MenuGrid
            items={visible}
            categories={categories}
            category={category}
            size={size}
            sizes={sizes}
            search={search}
            onCategoryChange={setCategory}
            onSizeChange={setSize}
            onSearchChange={setSearch}
            onAdd={addItem}
            cartQty={cartQty}
          />
        </section>

        <CartPanel
          cart={cart}
          customerName={customerName}
          customerPhone={customerPhone}
          phoneSkipped={phoneSkipped}
          customerAddress={customerAddress}
          onCustomerAddressChange={v => { setCustomerAddress(v); setError(null); }}
          onPhoneSkippedChange={v => { setPhoneSkipped(v); if (v) setCustomerPhone(""); setError(null); }}
          discount={discount}
          paymentMode={paymentMode}
          orderType={orderType}
          submitting={submitting}
          error={error}
          onCustomerNameChange={setCustomerName}
          onCustomerPhoneChange={v => { setCustomerPhone(v); setError(null); }}
          onDiscountChange={setDiscount}
          onPaymentModeChange={setPaymentMode}
          onOrderTypeChange={setOrderType}
          onQuantityChange={changeQty}
          onRemove={id => setCart(current => current.filter(x => x.menu_item_id !== id))}
          onClear={() => void clearCart()}
          onConfirm={() => void confirmOrder()}
        />
      </div>

      {printOrder && (
        <div className="print-root">
          {printMode === "bill" && <ReceiptPreview order={printOrder} />}
          <KOTPreview order={printOrder} />
        </div>
      )}
    </>
  );
}
