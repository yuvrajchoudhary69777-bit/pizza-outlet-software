import { useEffect, useState } from "react";
import { api } from "../api";
import { useFeedback } from "../components/Feedback";
import type { MenuItem, RawMaterial } from "../types";

type RecipeLine = {
  raw_material_id: string;
  quantity_required: number;
};

type CostData = {
  food_cost: number;
  price: number;
  margin: number;
  food_cost_pct: number;
};

export default function RecipeBuilder() {
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [selected, setSelected] = useState("");
  const [lines, setLines] = useState<RecipeLine[]>([]);
  const [cost, setCost] = useState<CostData>({ food_cost: 0, price: 0, margin: 0, food_cost_pct: 0 });
  const { toast } = useFeedback();

  useEffect(() => {
    Promise.all([
      api.get<MenuItem[]>("/menu"),
      api.get<RawMaterial[]>("/inventory")
    ]).then(([m, r]) => {
      setMenu(m);
      setMaterials(r);
      if (m[0]) setSelected(m[0].id);
    });
  }, []);

  useEffect(() => {
    if (!selected) return;
    Promise.all([
      api.get<any[]>("/recipes/" + selected),
      api.get<CostData>("/recipes/" + selected + "/cost")
    ]).then(([recipe, costData]) => {
      setLines(recipe.map(x => ({ raw_material_id: x.raw_material_id, quantity_required: x.quantity_required })));
      setCost(costData);
    });
  }, [selected]);

  async function save() {
    const ids = lines.filter(l => l.raw_material_id).map(l => l.raw_material_id);
    if (new Set(ids).size !== ids.length) {
      toast("Ek material sirf ek baar aa sakta hai. Duplicate hata dein.", { kind: "error" });
      return;
    }
    try {
      await api.put("/recipes/" + selected, { lines });
      setCost(await api.get<CostData>("/recipes/" + selected + "/cost"));
      toast("Recipe save ho gayi. Ab se bill par yehi stock katega.");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Recipe save nahi hui", { kind: "error" });
    }
  }

  function update(index: number, patch: Partial<RecipeLine>) {
    setLines(current => current.map((line, i) => i === index ? { ...line, ...patch } : line));
  }

  return (
    <div className="pos-scrollbar h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-2xl font-black">Recipe / BOM Builder</h1>
        <p className="mt-1 text-sm text-neutral-500">Map ingredients to each item and calculate food cost.</p>

        <div className="mt-5 rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
          <label className="text-xs font-bold uppercase text-neutral-500">Menu item</label>
          <select value={selected} onChange={e => setSelected(e.target.value)} className="mt-2 h-11 w-full rounded bg-neutral-950 px-3">
            {[...new Set(menu.map(i => i.category))].map(cat => (
              <optgroup key={cat} label={cat}>
                {menu.filter(i => i.category === cat).map(item => (
                  <option key={item.id} value={item.id}>{item.name}{item.size !== "Standard" ? " · " + item.size : ""} · ₹{item.price}{item.recipe_count ? "" : " · (recipe nahi)"}</option>
                ))}
              </optgroup>
            ))}
          </select>

          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <Metric label="Food cost" value={"₹" + Number(cost.food_cost).toFixed(2)} />
            <Metric label="Price" value={"₹" + Number(cost.price).toFixed(2)} />
            <Metric label="Margin" value={"₹" + Number(cost.margin).toFixed(2)} />
            <Metric label="Food %" value={Number(cost.food_cost_pct).toFixed(1) + "%"} />
          </div>
        </div>

        <div className="mt-5 rounded-2xl border border-neutral-800 bg-neutral-900">
          <div className="grid grid-cols-[1fr_120px_70px_80px] gap-2 border-b border-neutral-800 p-3 text-xs font-bold uppercase text-neutral-500">
            <span>Material</span><span>Qty</span><span>Unit</span><span></span>
          </div>

          {lines.map((line, index) => {
            const material = materials.find(x => x.id === line.raw_material_id);
            return (
              <div key={index} className="grid grid-cols-[1fr_120px_70px_80px] items-center gap-2 border-b border-neutral-800 p-3">
                <select value={line.raw_material_id} onChange={e => update(index, { raw_material_id: e.target.value })} className="rounded bg-neutral-950 px-2 py-2">
                  <option value="">Select material</option>
                  {materials.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
                <input type="number" value={line.quantity_required} onChange={e => update(index, { quantity_required: Number(e.target.value) || 0 })} className="rounded bg-neutral-950 px-2 py-2 text-right" />
                <span className="text-neutral-500">{material?.unit || "-"}</span>
                <button onClick={() => setLines(current => current.filter((_, i) => i !== index))} className="text-red-400">Remove</button>
              </div>
            );
          })}

          <div className="flex justify-between p-3">
            <button onClick={() => setLines(current => [...current, { raw_material_id: "", quantity_required: 0 }])} className="rounded bg-neutral-800 px-4 py-2 font-bold">+ Add</button>
            <button onClick={() => void save()} className="rounded bg-amber-500 px-5 py-2 font-black text-white">Save recipe</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-neutral-950 p-4">
      <div className="text-xs text-neutral-500">{label}</div>
      <div className="mt-1 text-xl font-black text-amber-400">{value}</div>
    </div>
  );
}
