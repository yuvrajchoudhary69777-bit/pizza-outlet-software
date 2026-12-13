import { useCallback, useEffect, useMemo, useState } from "react";
import { loadSnapshot } from "../lib/data";
import { byDay, byOutlet, byPayment, byStaff, isSale, paymentColors, paymentLabels, rangeBounds, rupee, summarize, topItems } from "../lib/stats";
import type { RangeKey, Snapshot } from "../lib/types";

type Props = { email: string; demo?: boolean; onLogout: () => void };

const ranges: Array<[RangeKey, string]> = [["today", "Aaj"], ["yesterday", "Kal"], ["7d", "7 din"], ["30d", "30 din"]];

const card = "rounded-2xl border border-neutral-800 bg-neutral-900";

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "red" }) {
  return (
    <div className={card + " p-4"}>
      <div className="text-xs uppercase text-neutral-500">{label}</div>
      <div className={["mt-1 text-2xl font-black sm:text-3xl", tone === "red" ? "text-red-400" : "text-amber-400"].join(" ")}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-neutral-500">{sub}</div>}
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className={card}>
      <div className="flex items-baseline justify-between border-b border-neutral-800 px-4 py-3">
        <h2 className="font-black">{title}</h2>
        {hint && <span className="text-xs text-neutral-500">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

const Empty = ({ text }: { text: string }) => <div className="p-8 text-center text-sm text-neutral-500">{text}</div>;

export default function Dashboard({ email, demo, onLogout }: Props) {
  const [range, setRange] = useState<RangeKey>("today");
  const [outletCode, setOutletCode] = useState<string | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setSnap(await loadSnapshot(range));
      setError(null);
    } catch (err: any) {
      setError(err?.message || "Data load nahi hua");
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void load();
    const id = window.setInterval(load, 60000);
    return () => window.clearInterval(id);
  }, [load]);

  const { start, end } = rangeBounds(range);
  const allOrders = snap?.orders ?? [];
  const orders = useMemo(() => (outletCode ? allOrders.filter(o => o.outlet_code === outletCode) : allOrders), [allOrders, outletCode]);

  const total = useMemo(() => summarize(orders), [orders]);
  const outlets = useMemo(() => byOutlet(allOrders, snap?.outlets ?? []), [allOrders, snap]);
  const payments = useMemo(() => byPayment(orders), [orders]);
  const items = useMemo(() => topItems(orders), [orders]);
  const staff = useMemo(() => byStaff(orders), [orders]);
  const days = useMemo(() => byDay(orders, start, end), [orders, range]); // eslint-disable-line react-hooks/exhaustive-deps
  const cancelled = useMemo(() => orders.filter(o => o.status === "cancelled").slice(0, 8), [orders]);
  const low = (snap?.lowStock ?? []).filter(l => !outletCode || l.outlet_code === outletCode);
  const closes = (snap?.dayCloses ?? []).filter(c => !outletCode || c.outlet_code === outletCode).slice(0, 12);

  const maxOutlet = Math.max(1, ...outlets.map(o => o.revenue));
  const payTotal = payments.reduce((n, p) => n + p.amount, 0);
  const maxItem = Math.max(1, ...items.map(i => i.qty));
  const maxDay = Math.max(1, ...days.map(d => d.revenue));
  const nameOf = (code: string) => snap?.outlets.find(o => o.code === code)?.name.replace(/^Pizza Peddler\s*-\s*/i, "") || code;
  const noOutlets = !loading && !error && !demo && (snap?.outlets.length ?? 0) === 0;

  return (
    <div className="mx-auto max-w-6xl p-4 text-neutral-100 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img src="/logo-badge.png" alt="Pizza Peddler" className="h-14 w-14 shrink-0 object-contain" />
          <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-400">Pizza Peddler</span>
            {demo && <span className="rounded-full bg-sky-950 px-2 py-0.5 text-[11px] font-bold text-sky-300">DEMO DATA</span>}
          </div>
          <h1 className="text-2xl font-black sm:text-3xl">Head Office</h1>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="hidden text-neutral-500 sm:inline">{snap ? "Updated " + snap.loadedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }) : ""}</span>
          <button onClick={() => void load()} className="rounded-lg bg-neutral-800 px-3 py-2 font-bold">{loading ? "..." : "Refresh"}</button>
          {!demo && <button onClick={onLogout} className="rounded-lg bg-neutral-900 px-3 py-2 font-bold text-neutral-400" title={email}>Logout</button>}
        </div>
      </header>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl bg-neutral-900 p-1">
          {ranges.map(([key, label]) => (
            <button key={key} onClick={() => setRange(key)} className={["rounded-lg px-4 py-2 text-sm font-bold", range === key ? "bg-amber-500 text-white" : "text-neutral-400"].join(" ")}>{label}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button onClick={() => setOutletCode(null)} className={["rounded-full px-3 py-2 text-xs font-bold", !outletCode ? "bg-brand-gold text-black" : "bg-neutral-900 text-neutral-400"].join(" ")}>Sab outlets</button>
          {(snap?.outlets ?? []).map(o => (
            <button key={o.code} onClick={() => setOutletCode(outletCode === o.code ? null : o.code)} className={["rounded-full px-3 py-2 text-xs font-bold", outletCode === o.code ? "bg-brand-gold text-black" : "bg-neutral-900 text-neutral-400"].join(" ")}>{nameOf(o.code)}</button>
          ))}
        </div>
      </div>

      {error && <div className="mt-4 rounded-xl bg-red-950 p-3 text-sm font-bold text-red-300">Data nahi aa paya: {error}</div>}
      {noOutlets && (
        <div className="mt-4 rounded-xl border border-amber-900 bg-amber-950/50 p-4 text-sm text-amber-200">
          <b>Abhi koi outlet cloud se juda nahi hai.</b> Check karein: (1) outlet ke POS ki <code>server/.env</code> mein SUPABASE_URL aur SUPABASE_SERVICE_KEY hain, (2) POS restart kiya, (3) <code>hq.sql</code> chalakar aapka email <code>hq_admins</code> mein dala hai.
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Total sale" value={rupee(total.revenue)} sub={total.discount ? "Discount diya: " + rupee(total.discount) : undefined} />
        <Kpi label="Bills" value={String(total.bills)} />
        <Kpi label="Average bill" value={rupee(total.avg)} />
        <Kpi label="Cancelled" value={String(total.cancelledCount)} sub={total.cancelledCount ? rupee(total.cancelledValue) + " ke bill" : "Koi nahi"} tone={total.cancelledCount > 3 ? "red" : undefined} />
      </div>

      <div className="mt-4 space-y-4">
        <Section title="Outlet-wise sale" hint="tap karke filter karein">
          {outlets.length === 0 ? <Empty text="Is period mein koi bill nahi." /> : (
            <div className="divide-y divide-neutral-800">
              {outlets.map((o, i) => (
                <button key={o.code} onClick={() => setOutletCode(outletCode === o.code ? null : o.code)} className={["block w-full px-4 py-3 text-left", outletCode === o.code ? "bg-neutral-800/60" : "hover:bg-neutral-800/30"].join(" ")}>
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="font-bold">{i === 0 && o.revenue > 0 && "🏆 "}{nameOf(o.code)} <span className="text-xs font-medium text-neutral-500">{o.code}</span></div>
                    <div className="text-lg font-black text-amber-400">{rupee(o.revenue)}</div>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-800"><div className="h-full rounded-full bg-amber-500" style={{ width: (o.revenue / maxOutlet) * 100 + "%" }} /></div>
                  <div className="mt-1.5 flex gap-4 text-xs text-neutral-500">
                    <span>{o.bills} bills</span><span>avg {rupee(o.avg)}</span>
                    {o.noPhone > 0 && <span className="text-amber-400">{o.noPhone} bina number ({Math.round((o.noPhone / Math.max(1, o.bills)) * 100)}%)</span>}
                    {o.cancelledCount > 0 && <span className="text-red-400">{o.cancelledCount} cancelled</span>}
                  </div>
                </button>
              ))}
            </div>
          )}
        </Section>

        {(range === "7d" || range === "30d") && (
          <Section title="Din-ba-din sale" hint={outletCode ? nameOf(outletCode) : "sab outlets"}>
            <div className="flex h-44 items-end gap-1 px-4 pb-2 pt-6">
              {days.map((d, i) => (
                <div key={d.key} className="group relative flex h-full flex-1 flex-col justify-end" title={d.label + ": " + rupee(d.revenue)}>
                  <div className="rounded-t bg-amber-500/90 group-hover:bg-amber-400" style={{ height: Math.max(2, (d.revenue / maxDay) * 100) + "%" }} />
                  {(days.length <= 7 || i % 5 === 0) && <div className="absolute -bottom-0 translate-y-full whitespace-nowrap pt-1 text-[10px] text-neutral-500">{d.label}</div>}
                </div>
              ))}
            </div>
            <div className="h-6" />
          </Section>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <Section title="Payment kaise aaya">
            {payTotal === 0 ? <Empty text="Abhi koi sale nahi." /> : (
              <div className="p-4">
                <div className="flex h-4 overflow-hidden rounded-full bg-neutral-800">
                  {payments.map(p => <div key={p.mode} style={{ width: (p.amount / payTotal) * 100 + "%", background: paymentColors[p.mode] || "#737373" }} title={paymentLabels[p.mode]} />)}
                </div>
                <div className="mt-4 space-y-2">
                  {payments.map(p => (
                    <div key={p.mode} className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: paymentColors[p.mode] || "#737373" }} />{paymentLabels[p.mode] || p.mode}</span>
                      <span><b>{rupee(p.amount)}</b> <span className="text-xs text-neutral-500">{Math.round((p.amount / payTotal) * 100)}%</span></span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Section>

          <Section title="Sabse zyada bikne wale" hint="quantity">
            {items.length === 0 ? <Empty text="Abhi koi item nahi bika." /> : (
              <div className="space-y-3 p-4">
                {items.map(it => (
                  <div key={it.name}>
                    <div className="flex justify-between text-sm"><span className="font-bold">{it.name}</span><span>{it.qty} <span className="text-xs text-neutral-500">· {rupee(it.amount)}</span></span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-neutral-800"><div className="h-full rounded-full bg-sky-400" style={{ width: (it.qty / maxItem) * 100 + "%" }} /></div>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Section title="Kam stock" hint="abhi ki sthiti">
            {low.length === 0 ? <Empty text="Sab theek hai, kuch kam nahi." /> : (
              <div className="divide-y divide-neutral-800">
                {low.map(l => (
                  <div key={l.outlet_code + l.material} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div><span className="font-bold">{l.material}</span> <span className="text-xs text-neutral-500">{nameOf(l.outlet_code)}</span></div>
                    <span className={["rounded-full px-2.5 py-1 text-xs font-bold", Number(l.current_stock) <= 0 ? "bg-red-950 text-red-300" : "bg-amber-950 text-amber-300"].join(" ")}>
                      {Number(l.current_stock) <= 0 ? "Khatam" : Number(l.current_stock) + " " + (l.unit || "")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title="Kisne kitna bill banaya" hint="staff ke hisaab se">
            {staff.length === 0 ? <Empty text="Abhi staff ke naam ka data nahi (naye bill se dikhna shuru hoga)." /> : (
              <div className="divide-y divide-neutral-800">
                {staff.map(st => (
                  <div key={st.name} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div><span className="font-bold">{st.name}</span> <span className="text-xs text-neutral-500">{st.bills} bill{st.cancelled ? " · " + st.cancelled + " cancel" : ""}</span></div>
                    <span className="font-bold">{rupee(st.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title="Din ka cash hisaab" hint="raat ko band kiya hua">
            {closes.length === 0 ? <Empty text="Abhi kisi outlet ne din band (Day Close) nahi kiya." /> : (
              <div className="divide-y divide-neutral-800">
                {closes.map(c => {
                  const diff = Number(c.cash_difference ?? 0);
                  return (
                    <div key={c.outlet_code + c.day} className="flex items-center justify-between px-4 py-2.5 text-sm">
                      <div>
                        <span className="font-bold">{nameOf(c.outlet_code)}</span>{" "}
                        <span className="text-xs text-neutral-500">{new Date(c.day + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })}{c.closed_by ? " · " + c.closed_by : ""}</span>
                      </div>
                      <div className="text-right">
                        <div className="font-bold">{rupee(Number(c.closing_cash ?? 0))}</div>
                        <div className={["text-xs font-bold", Math.abs(diff) < 1 ? "text-emerald-400" : diff < 0 ? "text-red-400" : "text-amber-300"].join(" ")}>
                          {Math.abs(diff) < 1 ? "hisaab mila" : diff < 0 ? rupee(Math.abs(diff)) + " kam" : rupee(diff) + " zyada"}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Section>

          <Section title="Cancel hue bill" hint="naye pehle">
            {cancelled.length === 0 ? <Empty text="Koi bill cancel nahi hua." /> : (
              <div className="divide-y divide-neutral-800">
                {cancelled.map(o => (
                  <div key={o.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div><span className="font-bold">{o.bill_no || "#" + o.order_number}</span> <span className="text-xs text-neutral-500">{new Date(o.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: true })}{o.staff_name ? " · " + o.staff_name : ""}</span></div>
                    <span className="font-bold text-red-400">{rupee(o.grand_total)}</span>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>
      </div>

      <footer className="mt-6 pb-4 text-center text-xs text-neutral-600">
        Sale = cancel aur pending online orders chhodkar. Data har outlet ke POS se internet aate hi aata hai. {orders.filter(isSale).length} bills dikh rahe hain.
      </footer>
    </div>
  );
}
