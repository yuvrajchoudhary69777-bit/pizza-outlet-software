import { useEffect, useState } from "react";
import { computeTotals, taxSetup } from "../lib/tax";
import type { GstMode, Outlet, OutletPreset } from "../types";

type Props = {
  initial: Outlet;
  presets?: OutletPreset[];
  codeLocked?: boolean;
  submitLabel: string;
  onSubmit: (outlet: Outlet) => Promise<void>;
  showTax?: boolean; // Settings screen: also ask about GST. First-run screen keeps it short.
  fillFrom?: OutletPreset; // Settings: one tap to fill address + FSSAI from the shop's certificate
  onDraft?: (outlet: Outlet) => void; // lets the Settings screen show a live sample bill
};

const input = "h-12 w-full rounded-xl border border-neutral-800 bg-neutral-900 px-3 outline-none focus:border-amber-500";
const label = "text-xs font-bold uppercase text-neutral-500";

function Choice(props: { selected: boolean; onClick: () => void; title: string; hint: string }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={[
        "rounded-xl border-2 p-3 text-left",
        props.selected ? "border-amber-500 bg-amber-950" : "border-neutral-800 bg-neutral-900 hover:border-neutral-700"
      ].join(" ")}
    >
      <div className="flex items-center gap-2 text-sm font-black">
        <span className={["grid h-5 w-5 place-items-center rounded-full border-2 text-[11px]", props.selected ? "border-amber-500 bg-amber-500 text-white" : "border-neutral-700"].join(" ")}>
          {props.selected ? "✓" : ""}
        </span>
        {props.title}
      </div>
      <div className="mt-1 pl-7 text-xs text-neutral-500">{props.hint}</div>
    </button>
  );
}

export default function OutletForm({ initial, presets, codeLocked, submitLabel, onSubmit, showTax, fillFrom, onDraft }: Props) {
  const [form, setForm] = useState<Outlet>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onDraft?.(form);
  }, [form]); // eslint-disable-line react-hooks/exhaustive-deps

  function set<K extends keyof Outlet>(key: K, value: Outlet[K]) {
    setForm(current => ({ ...current, [key]: value }));
    setError(null);
  }

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      await onSubmit(form);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save nahi hua");
    } finally {
      setSaving(false);
    }
  }

  function pickGst(mode: GstMode) {
    setForm(current => ({
      ...current,
      gst_mode: mode,
      gst_rate: current.gst_rate || 5,
      prices_include_gst: current.prices_include_gst ?? true
    }));
    setError(null);
  }

  const mode = form.gst_mode;
  const rate = form.gst_rate || 5;
  const includes = form.prices_include_gst !== false;
  const demo = computeTotals(200, 0, taxSetup({ ...form, gst_mode: "regular", gst_rate: rate, prices_include_gst: includes }));

  return (
    <div className="space-y-4">
      {presets && presets.length > 0 && (
        <div>
          <div className="mb-2 text-xs font-bold uppercase text-neutral-500">Jaldi chunein</div>
          <div className="flex flex-wrap gap-2">
            {presets.map(p => (
              <button
                key={p.code}
                onClick={() => setForm(current => ({ ...current, code: p.code, name: p.name, address: p.address || current.address, fssai: p.fssai || current.fssai }))}
                className={["rounded-xl px-4 py-3 text-left text-sm font-bold", form.code === p.code ? "bg-amber-500 text-white" : "bg-neutral-900 text-neutral-200 hover:bg-neutral-800"].join(" ")}
              >
                {p.name.replace("Pizza Peddler - ", "")}
                <span className="block text-[11px] font-medium opacity-70">{p.code} · {p.city}</span>
              </button>
            ))}
            <button
              onClick={() => setForm(current => ({ ...current, code: "", name: "", address: "", fssai: "" }))}
              className="rounded-xl bg-neutral-900 px-4 py-3 text-left text-sm font-bold text-neutral-200 hover:bg-neutral-800"
            >
              Naya outlet
              <span className="block text-[11px] font-medium opacity-70">khud likhein</span>
            </button>
          </div>
          <p className="mt-2 text-xs text-neutral-500">Outlet chunte hi uska address aur FSSAI number apne aap bhar jayega.</p>
        </div>
      )}

      {fillFrom && (!form.fssai || !form.address) && (
        <button
          type="button"
          onClick={() => setForm(current => ({ ...current, address: current.address || fillFrom.address || "", fssai: current.fssai || fillFrom.fssai || "" }))}
          className="w-full rounded-xl border-2 border-dashed border-amber-500 bg-amber-950 p-3 text-sm font-black"
        >
          Certificate wala address aur FSSAI number apne aap bhar do
        </button>
      )}

      <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
        <label className="block">
          <span className={label}>Outlet code *</span>
          <input
            value={form.code}
            disabled={codeLocked}
            onChange={e => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
            placeholder="MNG"
            className={input + " mt-1 font-black tracking-widest disabled:opacity-50"}
          />
        </label>
        <label className="block">
          <span className={label}>Outlet ka naam *</span>
          <input value={form.name} onChange={e => set("name", e.target.value)} placeholder="Pizza Peddler - Mango" className={input + " mt-1"} />
        </label>
      </div>
      {codeLocked && <p className="-mt-2 text-xs text-neutral-500">Bill ban chuke hain, isliye code lock hai. Baaki cheezein badal sakte hain.</p>}

      <label className="block">
        <span className={label}>Address (bill par chhapega)</span>
        <input value={form.address} onChange={e => set("address", e.target.value)} placeholder="Shop no, area, Jamshedpur" className={input + " mt-1"} />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={label}>Phone</span>
          <input value={form.phone} inputMode="tel" onChange={e => set("phone", e.target.value)} placeholder="98xxxxxxxx" className={input + " mt-1"} />
        </label>
        <label className="block">
          <span className={label}>FSSAI number</span>
          <input
            value={form.fssai || ""}
            inputMode="numeric"
            onChange={e => set("fssai", e.target.value.replace(/\D/g, "").slice(0, 14))}
            placeholder="14 ank"
            className={input + " mt-1 tracking-wider"}
          />
          <span className="mt-1 block text-[11px] text-neutral-500">FSSAI certificate par "Registration Number". Bill par chhapega.</span>
        </label>
      </div>

      {showTax && (
        <div className="space-y-3 border-t border-neutral-800 pt-4">
          <div>
            <div className="text-base font-black">Bill par GST</div>
            <p className="text-xs text-neutral-500">Jo sach mein lagta hai wahi chunein. Pata na ho to CA se poochein.</p>
          </div>

          <div className="grid gap-2">
            <Choice selected={mode === "none"} onClick={() => pickGst("none")} title="GST nahi lagta" hint="Bill par GST nahi dikhega." />
            <Choice selected={mode === "regular"} onClick={() => pickGst("regular")} title="GST lagta hai (CGST + SGST)" hint="Bill par GSTIN aur CGST/SGST alag-alag dikhega. Restaurant ke liye aam taur par 5%." />
            <Choice selected={mode === "composition"} onClick={() => pickGst("composition")} title="Composition scheme" hint={'Bill par "Bill of Supply" likha aayega, customer se GST alag nahi liya jayega.'} />
          </div>
          {mode === undefined && (
            <div className="rounded-xl bg-brand-gold/30 p-3 text-xs font-bold text-brand-charcoal">Abhi koi type nahi chuna, isliye bill par GST nahi aa raha.</div>
          )}

          {mode === "regular" && (
            <div className="space-y-3 rounded-xl bg-neutral-900 p-3">
              <div>
                <div className={label}>GST kitna %?</div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {[5, 12, 18].map(n => (
                    <button key={n} type="button" onClick={() => set("gst_rate", n)} className={["h-11 rounded-xl px-5 font-black", rate === n ? "bg-amber-500 text-white" : "bg-neutral-950 text-neutral-300"].join(" ")}>{n}%</button>
                  ))}
                  <input
                    type="number" min="0" max="28" step="0.5" value={rate}
                    onChange={e => set("gst_rate", Math.max(0, Math.min(28, Number(e.target.value) || 0)))}
                    className="h-11 w-24 rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-right font-bold outline-none focus:border-amber-500"
                    aria-label="GST rate"
                  />
                  <span className="text-sm text-neutral-500">%</span>
                </div>
              </div>

              <div>
                <div className={label}>Menu ke daam mein GST...</div>
                <div className="mt-1 grid gap-2 sm:grid-cols-2">
                  <Choice selected={includes} onClick={() => set("prices_include_gst", true)} title="Pehle se shaamil hai" hint={"₹200 ka item, customer dega ₹200. Isme GST ₹" + computeTotals(200, 0, taxSetup({ ...form, gst_mode: "regular", gst_rate: rate, prices_include_gst: true })).tax.toFixed(2) + " hai."} />
                  <Choice selected={!includes} onClick={() => set("prices_include_gst", false)} title="Upar se judega" hint={"₹200 ka item, customer dega ₹" + computeTotals(200, 0, taxSetup({ ...form, gst_mode: "regular", gst_rate: rate, prices_include_gst: false })).grand.toFixed(2) + " (GST ₹" + computeTotals(200, 0, taxSetup({ ...form, gst_mode: "regular", gst_rate: rate, prices_include_gst: false })).tax.toFixed(2) + " alag)."} />
                </div>
                <p className="mt-1 text-[11px] text-neutral-500">Dhyan rahe: abhi ke menu ke daam jaise hain waise hi rahenge. "Upar se judega" chunne par bill ka total menu ke daam se zyada aayega.</p>
              </div>
            </div>
          )}

          {(mode === "regular" || mode === "composition") && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={label}>GSTIN</span>
                <input value={form.gstin} onChange={e => set("gstin", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15))} placeholder="15 akshar-ank" className={input + " mt-1 uppercase tracking-wider"} />
                <span className="mt-1 block text-[11px] text-neutral-500">GST certificate se dekhkar. Galat likha to save karte waqt bata dega.</span>
              </label>
              <label className="block">
                <span className={label}>GST wala naam (optional)</span>
                <input value={form.legal_name || ""} onChange={e => set("legal_name", e.target.value)} placeholder="Jaise GST certificate par hai" className={input + " mt-1"} />
              </label>
            </div>
          )}
        </div>
      )}

      {form.code.length >= 2 && (
        <div className="rounded-xl bg-neutral-900 p-3 text-sm text-neutral-400">
          Bill number aisa dikhega: <b className="text-amber-400">{form.code}-1001</b>
        </div>
      )}

      {error && <div className="rounded-lg bg-red-950 p-3 text-sm font-bold text-red-300">{error}</div>}

      <button
        disabled={saving || form.code.length < 2 || form.name.trim().length < 2}
        onClick={() => void submit()}
        className="h-14 w-full rounded-xl bg-amber-500 text-lg font-black text-white disabled:opacity-40"
      >
        {saving ? "Saving..." : submitLabel}
      </button>
    </div>
  );
}
