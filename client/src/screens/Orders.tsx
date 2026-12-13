import { Ban, CheckCircle2, Printer, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { useFeedback } from "../components/Feedback";
import KOTPreview from "../components/KOTPreview";
import ReceiptPreview from "../components/ReceiptPreview";
import { billLabel, fmtTime, rupee, todayLocal } from "../lib/format";
import type { Order } from "../types";

type Filter = "all" | "open" | "completed" | "cancelled" | "website";

const statusStyle: Record<string, string> = {
  completed: "bg-emerald-950 text-emerald-300",
  accepted: "bg-sky-950 text-sky-300",
  pending: "bg-amber-950 text-amber-300",
  preparing: "bg-sky-950 text-sky-300",
  cancelled: "bg-red-950 text-red-300"
};

const statusLabel: Record<string, string> = {
  completed: "Complete",
  accepted: "Accepted",
  pending: "Accept baaki",
  preparing: "Chalu",
  cancelled: "Cancelled"
};

export default function Orders() {
  const [date, setDate] = useState(todayLocal());
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, Order>>({});
  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [printMode, setPrintMode] = useState<"bill" | "kot">("bill");
  const { toast, confirm } = useFeedback();

  async function load() {
    setLoading(true);
    try {
      setOrders(await api.get<Order[]>("/orders?date=" + date));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Orders load nahi hue", { kind: "error" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    setOpen(null);
  }, [date]);

  async function details_(id: string): Promise<Order | null> {
    if (details[id]) return details[id];
    try {
      const full = await api.get<Order>("/orders/" + id);
      setDetails(current => ({ ...current, [id]: full }));
      return full;
    } catch (err) {
      toast(err instanceof Error ? err.message : "Order detail load nahi hui", { kind: "error" });
      return null;
    }
  }

  async function toggle(id: string) {
    if (open === id) return setOpen(null);
    setOpen(id);
    await details_(id);
  }

  async function reprint(id: string, mode: "bill" | "kot") {
    const full = await details_(id);
    if (!full) return;
    setPrintMode(mode);
    setPrintOrder(full);
    window.setTimeout(() => window.print(), 150);
  }

  async function complete(order: Order) {
    try {
      await api.post("/orders/" + order.id + "/complete");
      setDetails(current => { const next = { ...current }; delete next[order.id]; return next; });
      toast("Bill " + billLabel(order) + " complete ho gaya.");
      await load();
      if (open === order.id) await details_(order.id);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Complete nahi ho paya", { kind: "error" });
    }
  }

  async function cancel(order: Order) {
    const ok = await confirm({
      title: "Bill " + billLabel(order) + " cancel karein?",
      message: "Is bill ka " + rupee(order.grand_total) + " sale se hat jayega aur kacha maal (stock) wapas jud jayega. Ye undo nahi hota.",
      confirmLabel: "Haan, cancel karo",
      danger: true
    });
    if (!ok) return;

    try {
      await api.post("/orders/" + order.id + "/cancel");
      setDetails(current => { const next = { ...current }; delete next[order.id]; return next; });
      toast("Bill " + billLabel(order) + " cancel ho gaya, stock wapas add ho gaya.");
      await load();
      if (open === order.id) await details_(order.id);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Cancel nahi ho paya", { kind: "error" });
    }
  }

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return orders.filter(o => {
      if (filter === "open" && !["preparing", "accepted", "pending"].includes(o.status)) return false;
      if (filter === "completed" && o.status !== "completed") return false;
      if (filter === "cancelled" && o.status !== "cancelled") return false;
      if (filter === "website" && o.source !== "website") return false;
      if (!term) return true;
      return billLabel(o).toLowerCase().includes(term) ||
        (o.customer_name || "").toLowerCase().includes(term) ||
        (o.customer_phone || "").includes(term) ||
        (o.customer_address || "").toLowerCase().includes(term);
    });
  }, [orders, filter, search]);

  const live = orders.filter(o => o.status !== "cancelled" && o.status !== "pending");
  const total = live.reduce((sum, o) => sum + Number(o.grand_total), 0);
  const filters: Array<[Filter, string]> = [["all", "Sab"], ["open", "Chalu"], ["completed", "Complete"], ["website", "Website"], ["cancelled", "Cancelled"]];

  return (
    <>
      <div className="pos-scrollbar h-full overflow-y-auto p-6">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-black">Orders</h1>
              <p className="mt-1 text-sm text-neutral-500">Bill dobara print karein ya galat bill cancel karein.</p>
            </div>
            <input type="date" value={date} max={todayLocal()} onChange={e => e.target.value && setDate(e.target.value)} className="h-11 rounded-xl border border-neutral-800 bg-neutral-900 px-3 font-bold" />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
              <div className="text-xs uppercase text-neutral-500">Bills</div>
              <div className="text-2xl font-black">{live.length}</div>
            </div>
            <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
              <div className="text-xs uppercase text-neutral-500">Sale (cancelled chhodkar)</div>
              <div className="text-2xl font-black text-amber-400">{rupee(total)}</div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <label className="relative block min-w-56 flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Bill number, naam ya phone" className="h-11 w-full rounded-xl border border-neutral-800 bg-neutral-900 pl-9 pr-3 outline-none focus:border-amber-500" />
            </label>
            {filters.map(([key, label]) => (
              <button key={key} onClick={() => setFilter(key)} className={["rounded-full px-4 py-2.5 text-sm font-bold", filter === key ? "bg-amber-500 text-white" : "bg-neutral-900 text-neutral-300"].join(" ")}>{label}</button>
            ))}
          </div>

          <div className="mt-4 space-y-2">
            {loading && <div className="rounded-xl border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">Load ho raha hai...</div>}
            {!loading && shown.length === 0 && (
              <div className="rounded-xl border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">Is din koi bill nahi mila.</div>
            )}

            {shown.map(order => {
              const full = details[order.id];
              const isOpen = open === order.id;
              return (
                <article key={order.id} className={["rounded-2xl border bg-neutral-900", isOpen ? "border-amber-500/60" : "border-neutral-800"].join(" ")}>
                  <button className="flex w-full items-center gap-3 p-4 text-left" onClick={() => void toggle(order.id)}>
                    <div className="w-28 text-lg font-black">{billLabel(order)}</div>
                    <div className="flex-1">
                      <div className="text-sm font-bold">{order.customer_name || (order.source === "website" ? "Website customer" : "Walk-in")}</div>
                      <div className="text-xs text-neutral-500">
                        {fmtTime(order.created_at)} · {order.order_type.replace("_", " ")} · {(order.aggregator || order.payment_mode).replace("_", " ")}{order.source === "website" ? " · website" : ""}{order.phone_skipped ? " · no number" : ""}{order.staff_name ? " · " + order.staff_name : ""}
                      </div>
                    </div>
                    <span className={"rounded-full px-2.5 py-1 text-xs font-bold " + (statusStyle[order.status] || "bg-neutral-800")}>{statusLabel[order.status] || order.status}</span>
                    <div className={["w-20 text-right font-black", order.status === "cancelled" ? "text-neutral-600 line-through" : "text-amber-400"].join(" ")}>{rupee(order.grand_total)}</div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-neutral-800 p-4">
                      {!full ? <div className="text-sm text-neutral-500">Load ho raha hai...</div> : (
                        <>
                          {(full.cancelled_by || full.approved_by) && (
                            <div className="mb-3 rounded-lg bg-neutral-950 p-3 text-sm text-neutral-400">
                              {full.cancelled_by && <div>Cancel approve kiya: <b>{full.cancelled_by}</b></div>}
                              {full.approved_by && <div>Discount approve kiya: <b>{full.approved_by}</b></div>}
                            </div>
                          )}
                          {(full.customer_phone || full.customer_address) && (
                            <div className="mb-3 rounded-lg bg-neutral-950 p-3 text-sm">
                              {full.customer_phone && <div><span className="text-neutral-500">Phone:</span> {full.customer_phone}</div>}
                              {full.customer_address && <div className="mt-1"><span className="text-neutral-500">Address:</span> {full.customer_address}</div>}
                            </div>
                          )}
                          <div className="space-y-1 text-sm">
                            {full.items.map(item => (
                              <div key={item.id} className="flex justify-between">
                                <span>{item.quantity} × {item.name} {item.size !== "Standard" ? "(" + item.size + ")" : ""}</span>
                                <span>{rupee(item.total_price)}</span>
                              </div>
                            ))}
                            {Number(full.discount) > 0 && <div className="flex justify-between text-neutral-400"><span>Discount</span><span>-{rupee(full.discount)}</span></div>}
                            {Number(full.tax) > 0 && (
                              <div className="flex justify-between text-neutral-400">
                                <span>GST {full.tax_mode === "inclusive" ? "(bill ke andar)" : ""}</span><span>{rupee(full.tax)}</span>
                              </div>
                            )}
                          </div>
                          <div className="mt-4 flex flex-wrap gap-2">
                            <button onClick={() => void reprint(order.id, "bill")} className="flex h-11 items-center gap-2 rounded-xl bg-amber-500 px-4 font-black text-white"><Printer size={16} /> Reprint bill</button>
                            <button onClick={() => void reprint(order.id, "kot")} className="flex h-11 items-center gap-2 rounded-xl bg-neutral-800 px-4 font-bold"><Printer size={16} /> Reprint KOT</button>
                            {(order.status === "preparing" || order.status === "accepted") && (
                              <button onClick={() => void complete(order)} className="flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 font-black text-white"><CheckCircle2 size={16} /> Complete karo</button>
                            )}
                            {order.status !== "cancelled" && order.status !== "pending" && (
                              <button onClick={() => void cancel(order)} className="ml-auto flex h-11 items-center gap-2 rounded-xl bg-red-950 px-4 font-bold text-red-300"><Ban size={16} /> Cancel bill</button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </div>

      {printOrder && (
        <div className="print-root">
          {printMode === "bill" ? <ReceiptPreview order={printOrder} /> : <KOTPreview order={printOrder} />}
        </div>
      )}
    </>
  );
}
