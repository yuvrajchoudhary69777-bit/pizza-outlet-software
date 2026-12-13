import { Camera, Eye, EyeOff, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, photoUrl } from "../api";
import { fileToJpegDataUrl, normName } from "../lib/image";
import { useFeedback } from "../components/Feedback";
import type { MenuItem } from "../types";

type Form = { id?: string; name: string; category: string; size: string; price: string };
const SIZES = ["Standard", "Pan", "Regular", "Large"];
const empty: Form = { name: "", category: "", size: "Standard", price: "" };

export default function MenuEditor() {
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [cat, setCat] = useState("");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const { toast, confirm } = useFeedback();
  const fileRef = useRef<HTMLInputElement>(null);
  const bulkRef = useRef<HTMLInputElement>(null);
  const [photoFor, setPhotoFor] = useState<MenuItem | null>(null);
  const [busy, setBusy] = useState(false);

  async function uploadOne(item: MenuItem, file: File) {
    const data = await fileToJpegDataUrl(file);
    await api.put("/menu/" + item.id + "/photo", { data });
  }

  async function onPickPhoto(file: File | undefined) {
    const item = photoFor;
    setPhotoFor(null);
    if (!file || !item) return;
    setBusy(true);
    try {
      await uploadOne(item, file);
      toast(item.name + ": photo lag gayi (sab sizes par).");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Photo save nahi hui", { kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto(item: MenuItem) {
    try {
      await api.del("/menu/" + item.id + "/photo");
      toast("Photo hata di.");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Nahi hua", { kind: "error" });
    }
  }

  // Many photos at once: the file name should be the dish name, e.g. "Margarita Cheese Pizza.jpg".
  async function onBulk(files: FileList | null) {
    if (!files || !files.length) return;
    setBusy(true);
    const dishes = new Map<string, MenuItem>();
    for (const i of menu) if (!dishes.has(i.photo_key || i.id)) dishes.set(i.photo_key || i.id, i);
    const list = [...dishes.values()].map(i => ({ item: i, n: normName(i.name) }));
    let done = 0;
    const missed: string[] = [];
    try {
      for (const file of Array.from(files)) {
        const n = normName(file.name);
        let hit = list.find(d => d.n === n);
        if (!hit && n.length >= 5) {
          const maybe = list.filter(d => d.n.includes(n));
          if (maybe.length === 1) hit = maybe[0];
        }
        if (!hit) { missed.push(file.name); continue; }
        try { await uploadOne(hit.item, file); done++; } catch { missed.push(file.name); }
      }
      toast(done + " photo lag gayi." + (missed.length ? " " + missed.length + " ka naam kisi item se nahi mila: " + missed.slice(0, 3).join(", ") + (missed.length > 3 ? "..." : "") : ""), { kind: missed.length ? "info" : "success", duration: 9000 });
      await load();
    } finally {
      setBusy(false);
      if (bulkRef.current) bulkRef.current.value = "";
    }
  }

  async function load() {
    try {
      setMenu(await api.get<MenuItem[]>("/menu"));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Menu load nahi hua", { kind: "error" });
    }
  }
  useEffect(() => { void load(); }, []);

  const categories = useMemo(() => [...new Set(menu.map(i => i.category))], [menu]);
  const shown = useMemo(() => {
    const term = search.toLowerCase().trim();
    return menu.filter(i => (!cat || i.category === cat) && (!term || i.name.toLowerCase().includes(term)));
  }, [menu, cat, search]);
  const noRecipe = menu.filter(i => !i.recipe_count).length;

  async function savePrice(item: MenuItem, raw: string) {
    const price = Number(raw);
    if (!Number.isFinite(price) || price < 0 || raw.trim() === "") { toast("Price sahi likhein.", { kind: "error" }); await load(); return; }
    if (price === item.price) return;
    try {
      await api.put("/menu/" + item.id, { name: item.name, category: item.category, size: item.size, price });
      toast(item.name + ": price ₹" + price + " ho gaya.");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Save nahi hua", { kind: "error" });
    }
  }

  async function toggle(item: MenuItem) {
    try {
      await api.post("/menu/" + item.id + "/availability", { is_available: !item.is_available });
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Nahi hua", { kind: "error" });
    }
  }

  async function remove(item: MenuItem) {
    const ok = await confirm({ title: item.name + " delete karein?", message: "Yeh item menu se hat jayega. Jo item bik chuka hai woh delete nahi hota, use Hide karein.", confirmLabel: "Delete karo", danger: true });
    if (!ok) return;
    try {
      await api.del("/menu/" + item.id);
      toast("Item hata diya.");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Delete nahi hua", { kind: "error" });
    }
  }

  async function submit() {
    if (!form) return;
    setSaving(true);
    setFormError("");
    const body = { name: form.name, category: form.category, size: form.size, price: Number(form.price) };
    try {
      if (form.id) await api.put("/menu/" + form.id, body);
      else await api.post("/menu", body);
      toast(form.id ? "Item update ho gaya." : "Naya item add ho gaya.");
      setForm(null);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Save nahi hua");
    } finally {
      setSaving(false);
    }
  }

  async function loadCard() {
    const ok = await confirm({
      title: "Pizza Peddler ka menu card load karein?",
      message: "Poora menu card wale items aur price se badal jayega (aapke badle hue price bhi hat jayenge). Yeh sirf tab ho sakta hai jab koi bill na bana ho.",
      confirmLabel: "Haan, load karo"
    });
    if (!ok) return;
    try {
      const r = await api.post<{ items: number }>("/menu/load-card");
      toast(r.items + " items load ho gaye.");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Load nahi hua", { kind: "error" });
    }
  }

  const input = "h-11 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 outline-none focus:border-amber-500";

  return (
    <div className="pos-scrollbar h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black">Menu</h1>
            <p className="mt-1 text-sm text-neutral-500">Price badalne ke liye number par click karke likhein aur Enter dabayein. Purane bills ka price nahi badalta.</p>
          </div>
          <button onClick={() => { setFormError(""); setForm({ ...empty, category: cat }); }} className="flex h-11 items-center gap-2 rounded-xl bg-amber-500 px-4 font-black text-white"><Plus size={18} /> Naya item</button>
        </div>

        {noRecipe > 0 && menu.length > 0 && (
          <div className="mt-4 rounded-xl border border-amber-700/50 bg-amber-950/30 p-3 text-sm text-amber-200">
            {noRecipe} items ki recipe nahi bhari hai. Jab tak recipe nahi bharte, in items ke bikne par stock nahi katega. Recipes screen par bharein.
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {["", ...categories].map(c => (
            <button key={c || "all"} onClick={() => setCat(c)} className={["rounded-full px-4 py-2 text-sm font-bold", cat === c ? "bg-amber-500 text-white" : "bg-neutral-900 text-neutral-300"].join(" ")}>{c || "Sab"}</button>
          ))}
        </div>
        <label className="relative mt-3 block">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Item dhundhein" className={input + " pl-9"} />
        </label>

        <div className="mt-4 overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900">
          {shown.length === 0 && <div className="p-8 text-center text-sm text-neutral-500">{menu.length ? "Koi item nahi mila." : "Menu khali hai. Neeche se menu card load karein ya naya item jodein."}</div>}
          {shown.map(item => (
            <div key={item.id} className={["grid grid-cols-[1fr_auto] items-center gap-3 border-b border-neutral-800 p-3 last:border-0 sm:grid-cols-[1fr_90px_110px_auto]", item.is_available ? "" : "opacity-50"].join(" ")}>
              <div className="flex min-w-0 items-center gap-3">
                <button title="Photo lagao / badlo" disabled={busy} onClick={() => { setPhotoFor(item); window.setTimeout(() => fileRef.current?.click(), 0); }}
                  className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950 text-neutral-600">
                  {photoUrl(item) ? <img src={photoUrl(item) as string} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Camera size={18} />}
                </button>
                <div className="min-w-0">
                <div className="truncate font-bold">{item.name}</div>
                <div className="text-xs text-neutral-500">{item.category}{!item.recipe_count && <span className="ml-2 text-amber-500">recipe nahi</span>}{!item.is_available && <span className="ml-2 text-red-400">hidden</span>}</div>
                </div>
              </div>
              <div className="hidden text-sm text-neutral-400 sm:block">{item.size}</div>
              <label className="flex items-center gap-1 text-neutral-400">₹
                <input key={item.id + ":" + item.price} defaultValue={item.price} inputMode="decimal" aria-label={item.name + " price"}
                  onBlur={e => void savePrice(item, e.target.value)} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
                  className="h-10 w-20 rounded-lg border border-neutral-700 bg-neutral-950 px-2 text-right font-black text-amber-400 outline-none focus:border-amber-500" />
              </label>
              <div className="col-span-2 flex justify-end gap-1 sm:col-span-1">
                <button title={item.is_available ? "Hide" : "Show"} onClick={() => void toggle(item)} className="grid h-10 w-10 place-items-center rounded-lg bg-neutral-800">{item.is_available ? <Eye size={16} /> : <EyeOff size={16} />}</button>
                <button title="Edit" onClick={() => { setFormError(""); setForm({ id: item.id, name: item.name, category: item.category, size: item.size, price: String(item.price) }); }} className="grid h-10 w-10 place-items-center rounded-lg bg-neutral-800"><Pencil size={16} /></button>
                <button title="Delete" onClick={() => void remove(item)} className="grid h-10 w-10 place-items-center rounded-lg bg-neutral-800 text-red-400"><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
        </div>

        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => { void onPickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={bulkRef} type="file" accept="image/*" multiple className="hidden" onChange={e => void onBulk(e.target.files)} />

        <div className="mt-6 rounded-xl border border-neutral-800 p-4 text-sm text-neutral-400">
          <div className="font-bold text-neutral-200">Photos ek saath daalein</div>
          <p className="mt-1">Photo ka file naam item ke naam jaisa rakhein, jaise <b>Margarita Cheese Pizza.jpg</b>. Ek photo pizza ke teeno size par lag jati hai. Photo apne aap chhoti ho jati hai.</p>
          <button disabled={busy} onClick={() => bulkRef.current?.click()} className="mt-3 h-10 rounded-lg bg-neutral-800 px-4 font-bold text-neutral-100 disabled:opacity-50">{busy ? "Photo lag rahi hain..." : "Photos chunein"}</button>
        </div>

        <div className="mt-4 rounded-xl border border-neutral-800 p-4 text-sm text-neutral-400">
          <div className="font-bold text-neutral-200">Pizza Peddler ka menu card</div>
          <p className="mt-1">Printed menu card ke saare items aur price ek baar mein load karta hai. Sirf tab chalta hai jab abhi tak koi bill nahi bana.</p>
          <button onClick={() => void loadCard()} className="mt-3 h-10 rounded-lg bg-neutral-800 px-4 font-bold text-neutral-100">Menu card load karo</button>
        </div>
      </div>

      {form && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={() => setForm(null)}>
          <div role="dialog" aria-label="Item" onClick={e => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-900 p-5 text-neutral-100">
            <h2 className="text-lg font-black">{form.id ? "Item badlein" : "Naya item"}</h2>
            <div className="mt-4 space-y-3">
              <div><label className="text-xs font-bold uppercase text-neutral-500">Naam</label><input autoFocus value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className={input} /></div>
              <div><label className="text-xs font-bold uppercase text-neutral-500">Category</label>
                <input list="cats" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} placeholder="jaise Veg Pizza, Burger" className={input} />
                <datalist id="cats">{categories.map(c => <option key={c} value={c} />)}</datalist></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold uppercase text-neutral-500">Size</label>
                  <select value={form.size} onChange={e => setForm({ ...form, size: e.target.value })} className={input}>{[...new Set([...SIZES, form.size])].map(s => <option key={s}>{s}</option>)}</select></div>
                <div><label className="text-xs font-bold uppercase text-neutral-500">Price ₹</label><input value={form.price} inputMode="decimal" onChange={e => setForm({ ...form, price: e.target.value })} className={input} /></div>
              </div>
              {form.id && (() => { const cur = menu.find(m => m.id === form.id); return cur && photoUrl(cur) ? (
                <button type="button" onClick={() => void removePhoto(cur)} className="text-xs font-bold text-red-400 underline">Is item ki photo hatao</button>
              ) : null; })()}
              {formError && <div className="rounded-lg bg-red-950 p-2 text-sm text-red-300">{formError}</div>}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setForm(null)} className="h-11 rounded-lg bg-neutral-800 px-4 font-bold">Cancel</button>
              <button disabled={saving} onClick={() => void submit()} className="h-11 rounded-lg bg-amber-500 px-5 font-black text-white disabled:opacity-50">{saving ? "Save ho raha..." : "Save karo"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
