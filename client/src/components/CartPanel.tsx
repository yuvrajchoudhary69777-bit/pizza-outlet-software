import { Minus, Plus, Printer, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { customerProblem } from "../lib/customer";
import { useAuth } from "../lib/auth";
import { useOutlet } from "../lib/outlet";
import { computeTotals, halfRateText, splitTax, taxSetup } from "../lib/tax";
import type { CartLine, OrderType, PaymentMode } from "../types";

type Props = {
  cart: CartLine[];
  customerName: string;
  customerPhone: string;
  phoneSkipped: boolean;
  customerAddress: string;
  onCustomerAddressChange: (value: string) => void;
  onPhoneSkippedChange: (value: boolean) => void;
  discount: number;
  paymentMode: Exclude<PaymentMode, "online_paid">;
  orderType: OrderType;
  submitting: boolean;
  error?: string | null;
  onCustomerNameChange: (value: string) => void;
  onCustomerPhoneChange: (value: string) => void;
  onDiscountChange: (value: number) => void;
  onPaymentModeChange: (value: Exclude<PaymentMode, "online_paid">) => void;
  onOrderTypeChange: (value: OrderType) => void;
  onQuantityChange: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onConfirm: () => void;
};

const typeLabels: Record<OrderType, string> = { takeaway: "Takeaway", dine_in: "Dine in", delivery: "Delivery" };

export default function CartPanel(props: Props) {
  const [received, setReceived] = useState("");

  useEffect(() => {
    if (props.cart.length === 0) setReceived("");
  }, [props.cart.length]);

  const { outlet } = useOutlet();
  const { me, policy } = useAuth();
  const setup = taxSetup(outlet);
  const subtotal = props.cart.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
  const discount = Math.min(props.discount, subtotal);
  const { tax, grand } = computeTotals(subtotal, discount, setup);
  const half = splitTax(tax);
  const payments: Array<Exclude<PaymentMode, "online_paid">> = ["cash", "upi", "card", "split", "zomato", "swiggy"];
  const types: OrderType[] = ["takeaway", "dine_in", "delivery"];
  const itemCount = props.cart.reduce((n, x) => n + x.quantity, 0);

  const aggregatorBill = props.paymentMode === "zomato" || props.paymentMode === "swiggy";
  const problem = customerProblem(props.customerName, props.customerPhone, props.phoneSkipped, props.orderType, props.customerAddress, aggregatorBill);
  const [showAddr, setShowAddr] = useState(false);
  const isDelivery = props.orderType === "delivery";
  const addrOpen = isDelivery || showAddr || !!props.customerAddress;
  const addrBad = isDelivery && !aggregatorBill && props.cart.length > 0 && props.customerAddress.trim().length < 8;
  const nameBad = !aggregatorBill && props.cart.length > 0 && props.customerName.trim().length < 2;
  const phoneBad = props.cart.length > 0 && !props.phoneSkipped && (aggregatorBill ? props.customerPhone.length > 0 : true) && !/^[6-9]\d{9}$/.test(props.customerPhone);
  const receivedNum = Number(received) || 0;
  const change = receivedNum - grand;
  const discountChips: Array<{ label: string; value: number }> = [
    { label: "₹10", value: 10 },
    { label: "₹20", value: 20 },
    { label: "₹50", value: 50 },
    { label: "10%", value: Math.round(subtotal * 0.1) }
  ];
  const cashNotes = [100, 200, 500, 2000];

  return (
    <aside className="flex min-h-0 w-full flex-col border-t border-neutral-800 bg-neutral-950 lg:w-96 lg:border-l lg:border-t-0">
      <div className="flex items-center justify-between border-b border-neutral-800 p-4">
        <div className="font-black">
          Current order {itemCount > 0 && <span className="ml-1 rounded-full bg-neutral-800 px-2 py-0.5 text-xs">{itemCount} {itemCount === 1 ? "item" : "items"}</span>}
        </div>
        {props.cart.length > 0 && (
          <button className="rounded-lg px-2 py-1 text-xs font-bold text-red-400 hover:bg-red-950" onClick={props.onClear}>Clear all</button>
        )}
      </div>

      <div className="pos-scrollbar min-h-32 flex-1 space-y-2 overflow-y-auto p-3">
        {props.cart.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
            Menu se item tap karein.
            <div className="mt-1 text-xs text-neutral-600">Dobara tap karne par quantity badhegi.</div>
          </div>
        ) : props.cart.map(line => (
          <div key={line.menu_item_id} className="rounded-xl bg-neutral-900 p-3">
            <div className="flex gap-2">
              <div className="flex-1">
                <div className="font-bold">{line.name}</div>
                <div className="text-xs text-neutral-500">{line.size} · ₹{line.unit_price}</div>
              </div>
              <button aria-label="Remove item" className="rounded-lg p-2 text-red-400 hover:bg-red-950" onClick={() => props.onRemove(line.menu_item_id)}>
                <Trash2 size={16} />
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between">
              <div className="flex items-center rounded-lg border border-neutral-700">
                <button aria-label="Less" className="p-3" onClick={() => props.onQuantityChange(line.menu_item_id, -1)}><Minus size={14} /></button>
                <span className="w-9 text-center text-base font-black">{line.quantity}</span>
                <button aria-label="More" className="p-3" onClick={() => props.onQuantityChange(line.menu_item_id, 1)}><Plus size={14} /></button>
              </div>
              <div className="font-black text-amber-400">₹{line.unit_price * line.quantity}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-2 border-t border-neutral-800 p-3">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-neutral-900 p-1">
          {types.map(t => (
            <button key={t} onClick={() => props.onOrderTypeChange(t)} className={["rounded-lg px-2 py-2.5 text-xs font-bold", props.orderType === t ? "bg-neutral-700" : "text-neutral-500"].join(" ")}>
              {typeLabels[t]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <input value={props.customerName} onChange={e => props.onCustomerNameChange(e.target.value)} placeholder={aggregatorBill ? "Customer name (zaroori nahi)" : "Customer name *"} aria-label="Customer name" className={["h-10 rounded-lg border bg-neutral-900 px-3 text-sm outline-none focus:border-amber-500", nameBad ? "border-red-500/70" : "border-neutral-800"].join(" ")} />
          <input value={props.customerPhone} disabled={props.phoneSkipped} onChange={e => props.onCustomerPhoneChange(e.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="numeric" placeholder={props.phoneSkipped ? "Number nahi diya" : aggregatorBill ? "Mobile (zaroori nahi)" : "Mobile (10 digit) *"} aria-label="Customer mobile" className={["h-10 rounded-lg border bg-neutral-900 px-3 text-sm outline-none focus:border-amber-500 disabled:text-neutral-600", phoneBad ? "border-red-500/70" : "border-neutral-800"].join(" ")} />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-neutral-400">
          <input type="checkbox" checked={props.phoneSkipped} onChange={e => props.onPhoneSkippedChange(e.target.checked)} className="h-4 w-4 accent-amber-500" />
          Customer ne number nahi diya
        </label>
        {addrOpen ? (
          <textarea value={props.customerAddress} onChange={e => props.onCustomerAddressChange(e.target.value)} rows={2} maxLength={300}
            placeholder={isDelivery ? "Delivery address * (ghar/flat, area, landmark)" : "Address (optional)"} aria-label="Customer address"
            className={["w-full resize-none rounded-lg border bg-neutral-900 px-3 py-2 text-sm outline-none focus:border-amber-500", addrBad ? "border-red-500/70" : "border-neutral-800"].join(" ")} />
        ) : (
          <button type="button" onClick={() => setShowAddr(true)} className="text-left text-xs font-bold text-neutral-500 underline">+ Address jodein (optional)</button>
        )}

        <div className="grid grid-cols-3 gap-1">
          {payments.map(p => (
            <button key={p} onClick={() => props.onPaymentModeChange(p)} className={["rounded-lg px-2 py-2.5 text-xs font-black uppercase", props.paymentMode === p ? "bg-amber-500 text-white" : "bg-neutral-900 text-neutral-400"].join(" ")}>
              {p}
            </button>
          ))}
        </div>

        <div className="space-y-1.5 text-sm">
          <div className="flex justify-between text-neutral-400"><span>Subtotal</span><span>₹{subtotal.toFixed(2)}</span></div>
          <div className="flex items-center justify-between gap-2 text-neutral-400">
            <span>Discount</span>
            <div className="flex items-center gap-1">
              {props.cart.length > 0 && discountChips.map(c => (
                <button key={c.label} onClick={() => props.onDiscountChange(c.value)} className={["rounded px-2 py-1 text-[11px] font-bold", props.discount === c.value ? "bg-amber-500 text-white" : "bg-neutral-900 text-neutral-300 hover:bg-neutral-800"].join(" ")}>{c.label}</button>
              ))}
              <input type="number" min="0" value={props.discount || ""} placeholder="0" onChange={e => props.onDiscountChange(Math.max(0, Number(e.target.value) || 0))} className="w-16 rounded bg-neutral-900 px-2 py-1 text-right text-neutral-100" />
            </div>
          </div>
          {me?.role === "cashier" && discount > (subtotal * policy.cashier_max_discount_pct) / 100 + 0.005 && (
            <div className="text-xs text-amber-400">Itne discount (aap {policy.cashier_max_discount_pct}% tak de sakte hain) par Confirm dabate hi Manager ki PIN poochhi jayegi.</div>
          )}
          {props.discount > subtotal && subtotal > 0 && <div className="text-xs text-amber-400">Discount bill se zyada hai, isliye ₹{subtotal} hi lagega.</div>}
          {setup.mode === "exclusive" && subtotal > 0 && (
            <>
              <div className="flex justify-between text-neutral-400"><span>CGST {halfRateText(setup.rate)}%</span><span>₹{half.cgst.toFixed(2)}</span></div>
              <div className="flex justify-between text-neutral-400"><span>SGST {halfRateText(setup.rate)}%</span><span>₹{half.sgst.toFixed(2)}</span></div>
            </>
          )}
          <div className="flex justify-between border-t border-neutral-800 pt-2 text-lg font-black">
            <span>Total</span><span className="text-amber-400">₹{grand.toFixed(2)}</span>
          </div>
          {setup.mode === "inclusive" && tax > 0 && (
            <div className="text-right text-[11px] text-neutral-500">Isme GST ₹{tax.toFixed(2)} shaamil hai</div>
          )}
        </div>

        {props.paymentMode === "cash" && grand > 0 && (
          <div className="rounded-xl bg-neutral-900 p-2">
            <div className="flex items-center gap-2">
              <span className="w-16 text-[11px] font-bold leading-tight text-neutral-400">Customer ne diye</span>
              <input type="number" inputMode="numeric" min="0" value={received} onChange={e => setReceived(e.target.value)} placeholder="₹" className="h-9 min-w-0 flex-1 rounded-lg bg-neutral-950 px-2 text-right font-bold outline-none focus:ring-1 focus:ring-amber-500" />
              <button className="rounded bg-neutral-800 px-2 py-2 text-[11px] font-bold" onClick={() => setReceived(String(grand))}>Exact</button>
              {cashNotes.filter(n => n >= grand).slice(0, 1).map(n => (
                <button key={n} className="rounded bg-neutral-800 px-2 py-2 text-[11px] font-bold" onClick={() => setReceived(String(n))}>₹{n}</button>
              ))}
            </div>
            {receivedNum > 0 && (
              <div className={["mt-2 rounded-lg px-3 py-1.5 text-center text-sm font-black", change >= 0 ? "bg-emerald-950 text-emerald-300" : "bg-red-950 text-red-300"].join(" ")}>
                {change >= 0 ? "Wapas dein: ₹" + change.toFixed(0) : "₹" + Math.abs(change).toFixed(0) + " kam hai"}
              </div>
            )}
          </div>
        )}

        {props.error && <div className="rounded-lg bg-red-950 p-2.5 text-xs font-bold text-red-300">{props.error}</div>}

        {props.cart.length > 0 && problem && <div className="text-center text-xs font-bold text-amber-400">{problem}</div>}

        <button
          disabled={!props.cart.length || props.submitting || !!problem}
          onClick={props.onConfirm}
          className="flex h-13 min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-lg font-black text-white disabled:opacity-40"
        >
          <Printer size={20} />
          {props.submitting ? "Saving..." : "Confirm & Print Bill"}
          {!props.submitting && <kbd className="ml-1 rounded bg-black/15 px-1.5 py-0.5 text-[10px]">F9</kbd>}
        </button>
      </div>
    </aside>
  );
}
