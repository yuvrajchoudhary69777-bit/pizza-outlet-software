import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { useFeedback } from "../components/Feedback";
import { fmtDateTime, num } from "../lib/format";
import type { RawMaterial, StockLog } from "../types";

const logLabels: Record<string, string> = {
  order_deduction: "Sale (stock kata)",
  purchase_in: "Stock in",
  wastage: "Wastage",
  order_cancel_restore: "Bill cancel (stock wapas)",
  manual_adjust: "Manual change"
};

function quickValues(unit: RawMaterial["unit"]): number[] {
  return unit === "pcs" ? [1, 5, 10, 50] : [100, 500, 1000, 5000];
}

export default function Inventory() {
  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [selected, setSelected] = useState<RawMaterial | null>(null);
  const [logs, setLogs] = useState<StockLog[]>([]);
  const [search, setSearch] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);
  const { toast, askNumber } = useFeedback();

  async function load() {
    try {
      setMaterials(await api.get<RawMaterial[]>("/inventory"));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Inventory load nahi hui", { kind: "error" });
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function showLogs(material: RawMaterial) {
    setSelected(material);
    try {
      setLogs(await api.get<StockLog[]>("/inventory/logs/" + material.id));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Log load nahi hua", { kind: "error" });
    }
  }

  async function stockIn(material: RawMaterial) {
    const qty = await askNumber({
      title: material.name + ": stock in",
      message: "Abhi stock: " + num(material.current_stock) + " " + material.unit + ". Kitna naya maal aaya?",
      unit: material.unit,
      quick: quickValues(material.unit),
      confirmLabel: "Stock add karo"
    });
    if (!qty) return;
    try {
      await api.post("/inventory/stock-in", { raw_material_id: material.id, quantity: qty, note: "Manual stock in" });
      toast(material.name + ": +" + num(qty) + " " + material.unit + " add ho gaya.");
      await load();
      await showLogs(material);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Stock in nahi hua", { kind: "error" });
    }
  }

  async function wastage(material: RawMaterial) {
    const qty = await askNumber({
      title: material.name + ": wastage",
      message: "Kharab / gira hua maal. Abhi stock: " + num(material.current_stock) + " " + material.unit + ".",
      unit: material.unit,
      quick: quickValues(material.unit),
      max: Number(material.current_stock),
      confirmLabel: "Wastage likho",
      danger: true
    });
    if (!qty) return;
    try {
      await api.post("/inventory/wastage", { raw_material_id: material.id, quantity: qty, note: "Manual wastage" });
      toast(material.name + ": " + num(qty) + " " + material.unit + " wastage likh diya.");
      await load();
      await showLogs(material);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Wastage save nahi hua", { kind: "error" });
    }
  }

  const outCount = materials.filter(m => m.current_stock <= 0).length;
  const lowCount = materials.filter(m => m.current_stock > 0 && m.current_stock <= m.min_alert_level).length;

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return materials.filter(m => {
      if (onlyLow && m.current_stock > m.min_alert_level) return false;
      return !term || m.name.toLowerCase().includes(term);
    });
  }, [materials, search, onlyLow]);

  return (
    <div className="pos-scrollbar h-full overflow-y-auto p-6">
      <h1 className="text-2xl font-black">Inventory</h1>
      <p className="mt-1 text-sm text-neutral-500">Kacha maal kitna bacha hai, kya khatam ho raha hai, aur kab kya hua.</p>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
          <div className="text-xs uppercase text-neutral-500">Total items</div>
          <div className="text-2xl font-black">{materials.length}</div>
        </div>
        <button onClick={() => setOnlyLow(v => !v)} className={["rounded-2xl border p-4 text-left", onlyLow ? "border-amber-500 bg-amber-950/40" : "border-neutral-800 bg-neutral-900"].join(" ")}>
          <div className="text-xs uppercase text-neutral-500">Kam stock {onlyLow && "(filter on)"}</div>
          <div className="text-2xl font-black text-amber-400">{lowCount}</div>
        </button>
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
          <div className="text-xs uppercase text-neutral-500">Khatam</div>
          <div className="text-2xl font-black text-red-400">{outCount}</div>
        </div>
      </div>

      <label className="relative mt-4 block">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Item dhundhein (jaise cheese, box)" className="h-11 w-full rounded-xl border border-neutral-800 bg-neutral-900 pl-9 pr-3 outline-none focus:border-amber-500" />
      </label>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-neutral-800 bg-neutral-900">
        <table className="w-full min-w-[800px] text-left text-sm">
          <thead className="border-b border-neutral-800 text-xs uppercase text-neutral-500">
            <tr>
              <th className="p-3">Material</th>
              <th className="p-3">Stock</th>
              <th className="p-3">Alert level</th>
              <th className="p-3">Cost/unit</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-neutral-500">Kuch nahi mila.</td></tr>}
            {shown.map(m => {
              const out = m.current_stock <= 0;
              const low = m.current_stock <= m.min_alert_level;
              const badge = out
                ? "bg-red-950 text-red-300"
                : low
                  ? "bg-amber-950 text-amber-300"
                  : "bg-emerald-950 text-emerald-300";
              return (
                <tr key={m.id} className={["border-b border-neutral-800", selected?.id === m.id ? "bg-neutral-800/40" : ""].join(" ")}>
                  <td className="p-3 font-bold">{m.name}</td>
                  <td className="p-3">
                    <span className={"rounded-full px-2.5 py-1 text-xs font-bold " + badge}>
                      {out ? "Khatam" : num(m.current_stock) + " " + m.unit}{!out && low ? " · kam" : ""}
                    </span>
                  </td>
                  <td className="p-3 text-neutral-400">{num(m.min_alert_level)} {m.unit}</td>
                  <td className="p-3 text-neutral-400">₹{num(m.cost_per_unit)}</td>
                  <td className="space-x-2 p-3 text-right">
                    <button onClick={() => void stockIn(m)} className="rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-bold">+ Stock in</button>
                    <button onClick={() => void wastage(m)} className="rounded-lg bg-red-950 px-4 py-2.5 text-xs font-bold text-red-300">Wastage</button>
                    <button onClick={() => void showLogs(m)} className="rounded-lg bg-neutral-800 px-4 py-2.5 text-xs font-bold">History</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selected && (
        <section className="mt-5 rounded-2xl border border-neutral-800 bg-neutral-900">
          <div className="border-b border-neutral-800 p-4 font-black">{selected.name}: history</div>
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-neutral-500">
              <tr><th className="p-3">Time</th><th className="p-3">Kya hua</th><th className="p-3">Change</th><th className="p-3">Note</th></tr>
            </thead>
            <tbody>
              {logs.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-neutral-500">Abhi koi history nahi hai.</td></tr>}
              {logs.map(log => (
                <tr key={log.id} className="border-t border-neutral-800">
                  <td className="p-3 text-neutral-500">{fmtDateTime(log.created_at)}</td>
                  <td className="p-3">{logLabels[log.change_type] || log.change_type}</td>
                  <td className={["p-3 font-bold", log.quantity_change < 0 ? "text-red-400" : "text-emerald-400"].join(" ")}>{log.quantity_change > 0 ? "+" : ""}{num(log.quantity_change)} {selected.unit}</td>
                  <td className="p-3 text-neutral-500">{log.note || log.reference_id || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
