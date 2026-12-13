import { useEffect, useState } from "react";
import { api } from "../api";

export default function Reports() {
  const [report, setReport] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      setReport(await api.get("/reports/today"));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load reports");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  if (error) {
    return <div className="grid h-full place-items-center text-red-400">{error}</div>;
  }

  if (!report) {
    return <div className="grid h-full place-items-center text-neutral-500">Loading reports...</div>;
  }

  const s = report.summary;

  return (
    <div className="pos-scrollbar h-full overflow-y-auto p-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-black">Daily Reports</h1>
          <p className="mt-1 text-sm text-neutral-500">Today's sales, top items and material consumption.</p>
        </div>
        <button onClick={() => void load()} className="rounded bg-neutral-800 px-4 py-2 font-bold">Refresh</button>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card label="Revenue" value={"₹" + Number(s.revenue).toFixed(0)} />
        <Card label="Orders" value={String(s.orders_count)} />
        <Card label="Cash" value={"₹" + Number(s.cash).toFixed(0)} />
        <Card label="UPI" value={"₹" + Number(s.upi).toFixed(0)} />
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-5">
        <Card label="Card" value={"₹" + Number(s.card).toFixed(0)} />
        <Card label="Zomato" value={"₹" + Number(s.zomato).toFixed(0)} />
        <Card label="Swiggy" value={"₹" + Number(s.swiggy).toFixed(0)} />
        <Card label="Website (online paid)" value={"₹" + Number(s.online).toFixed(0)} />
        <Card label="Split" value={"₹" + Number(s.split).toFixed(0)} />
        <Card label="Bina number ke bill" value={String(s.no_phone_count ?? 0)} />
        <Card label="GST (aaj ka)" value={"₹" + Number(s.tax ?? 0).toFixed(2)} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-neutral-800 bg-neutral-900">
          <div className="border-b border-neutral-800 p-4 font-black">Top selling items</div>
          {report.top.length === 0 ? (
            <div className="p-4 text-sm text-neutral-500">No sales yet today.</div>
          ) : (
            <table className="w-full text-left text-sm">
              <tbody>
                {report.top.map((item: any) => (
                  <tr key={item.name + item.size} className="border-b border-neutral-800">
                    <td className="p-3 font-bold">{item.name} · {item.size}</td>
                    <td className="p-3 text-right text-neutral-400">{item.qty}</td>
                    <td className="p-3 text-right text-amber-400">₹{Number(item.amount).toFixed(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="rounded-2xl border border-neutral-800 bg-neutral-900">
          <div className="border-b border-neutral-800 p-4 font-black">Raw material consumed</div>
          {report.consumption.length === 0 ? (
            <div className="p-4 text-sm text-neutral-500">No stock consumed yet today.</div>
          ) : (
            <table className="w-full text-left text-sm">
              <tbody>
                {report.consumption.map((item: any) => (
                  <tr key={item.name} className="border-b border-neutral-800">
                    <td className="p-3 font-bold">{item.name}</td>
                    <td className="p-3 text-right text-neutral-400">{item.consumed} {item.unit}</td>
                    <td className="p-3 text-right text-amber-400">₹{Number(item.cost).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section className="mt-5 rounded-2xl border border-neutral-800 bg-neutral-900">
        <div className="border-b border-neutral-800 p-4 font-black">Low stock alerts</div>
        {report.lowStock.length === 0 ? (
          <div className="p-4 text-sm text-emerald-400">All stock levels are above alert levels.</div>
        ) : (
          <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {report.lowStock.map((item: any) => (
              <div key={item.name} className="rounded-xl bg-red-950 p-3 text-red-300">
                <div className="font-bold">{item.name}</div>
                <div className="text-xs">{item.current_stock} {item.unit} left · alert at {item.min_alert_level}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
      <div className="text-xs uppercase text-neutral-500">{label}</div>
      <div className="mt-2 text-3xl font-black text-amber-400">{value}</div>
    </div>
  );
}
