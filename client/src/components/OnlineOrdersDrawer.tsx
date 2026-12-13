import { Bell, Printer, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { billLabel } from "../lib/format";
import { useFeedback } from "./Feedback";
import type { Order } from "../types";

type Props = {
  onAccepted: (order: Order) => void;
};

export default function OnlineOrdersDrawer({ onAccepted }: Props) {
  const [open, setOpen] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [accepting, setAccepting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useFeedback();
  const known = useRef<Set<string> | null>(null);

  function beep() {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      osc.frequency.value = 880;
      osc.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {
      // sound is optional
    }
  }

  async function load() {
    try {
      const list = await api.get<Order[]>("/orders/queue/website");
      if (known.current) {
        const fresh = list.filter(o => !known.current!.has(o.id));
        if (fresh.length) {
          beep();
          toast("Naya online order aaya! (" + fresh.map(billLabel).join(", ") + ")", {
            kind: "info",
            duration: 8000,
            action: { label: "Dekhein", onClick: () => setOpen(true) }
          });
        }
      }
      known.current = new Set(list.map(o => o.id));
      setOrders(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load online orders");
    }
  }

  useEffect(() => {
    void load();
    const id = window.setInterval(load, 5000);
    return () => window.clearInterval(id);
  }, []);

  async function accept(id: string) {
    setAccepting(id);
    try {
      const order = await api.post<Order>("/orders/" + id + "/accept");
      setOrders(current => current.filter(x => x.id !== id));
      known.current?.add(id);
      setOpen(false);
      toast("Order " + billLabel(order) + " accept ho gaya. KOT print ho raha hai.");
      onAccepted(order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not accept order");
    } finally {
      setAccepting(null);
    }
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className={["relative rounded-xl border bg-neutral-900 px-4 py-2.5 text-sm font-bold", orders.length > 0 ? "animate-pulse border-amber-500" : "border-neutral-800"].join(" ")}>
        <span className="flex items-center gap-2"><Bell size={16} /> Online</span>
        {orders.length > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-red-500 px-1.5 text-xs">{orders.length}</span>}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
          <section className="relative flex h-full w-full max-w-md flex-col border-l border-neutral-800 bg-neutral-950">
            <div className="flex items-center justify-between border-b border-neutral-800 p-4">
              <div className="font-black">Website orders</div>
              <button onClick={() => setOpen(false)}><X size={18} /></button>
            </div>

            <div className="pos-scrollbar flex-1 space-y-3 overflow-y-auto p-4">
              {error && <div className="rounded bg-red-950 p-2 text-sm text-red-300">{error}</div>}
              {orders.length === 0 && <div className="rounded-xl border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">Abhi koi online order pending nahi hai.</div>}

              {orders.map(order => (
                <article key={order.id} className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
                  <div className="flex justify-between">
                    <div className="font-black">{billLabel(order)}</div>
                    <div className="font-black text-amber-400">₹{order.grand_total}</div>
                  </div>
                  <div className="mt-1 text-xs text-neutral-500">{order.customer_name || "Website customer"} · {order.customer_phone || ""}</div>

                  <div className="my-3 space-y-1 border-y border-neutral-800 py-2 text-sm">
                    {order.items.map(item => (
                      <div key={item.id} className="flex justify-between">
                        <span>{item.quantity} × {item.name} {item.size !== "Standard" ? "(" + item.size + ")" : ""}</span>
                        <span>₹{item.total_price}</span>
                      </div>
                    ))}
                  </div>

                  <button
                    disabled={accepting === order.id}
                    onClick={() => void accept(order.id)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-3 py-3 font-black text-white disabled:opacity-50"
                  >
                    <Printer size={17} />
                    {accepting === order.id ? "Accepting..." : "Accept & Print KOT"}
                  </button>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
