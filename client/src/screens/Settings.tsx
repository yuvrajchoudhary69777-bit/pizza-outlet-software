import { CheckCircle2, Circle } from "lucide-react";
import { useMemo, useState } from "react";
import OutletForm from "../components/OutletForm";
import ReceiptPreview from "../components/ReceiptPreview";
import { useFeedback } from "../components/Feedback";
import { useOutlet } from "../lib/outlet";
import { computeTotals, taxSetup } from "../lib/tax";
import type { Order, Outlet } from "../types";

// A made-up bill, drawn with whatever the owner has typed so far (nothing is saved or printed).
function sampleOrder(draft: Outlet): Order {
  const setup = taxSetup(draft);
  const items = [
    { id: "s1", menu_item_id: "s1", name: "Margarita Cheese Pizza", size: "Regular", category: "Veg Pizza", quantity: 1, unit_price: 190, total_price: 190 },
    { id: "s2", menu_item_id: "s2", name: "Veggie Delight Pizza", size: "Large", category: "Veg Pizza", quantity: 1, unit_price: 300, total_price: 300 }
  ];
  const subtotal = items.reduce((n, i) => n + i.total_price, 0);
  const { tax, grand } = computeTotals(subtotal, 0, setup);
  return {
    id: "sample", order_number: 1001, bill_no: (draft.code || "MNG") + "-1001", source: "walk_in", order_type: "takeaway",
    customer_name: "Sample Customer", customer_phone: "9876543210", subtotal, discount: 0, tax, tax_mode: setup.mode, tax_rate: setup.rate,
    grand_total: grand, payment_mode: "upi", status: "preparing", created_at: new Date().toISOString(), items
  };
}

function Tick({ ok, text }: { ok: boolean; text: string }) {
  return (
    <div className={["flex items-center gap-2 text-sm", ok ? "text-emerald-400" : "font-bold text-red-400"].join(" ")}>
      {ok ? <CheckCircle2 size={16} /> : <Circle size={16} />}
      {text}
    </div>
  );
}

export default function Settings() {
  const { state, outlet, save } = useOutlet();
  const { toast } = useFeedback();
  const [draft, setDraft] = useState<Outlet | null>(null);
  const preview = draft ?? outlet;
  const sample = useMemo(() => (preview ? sampleOrder(preview) : null), [preview]);

  if (!outlet || !state) return null;

  const needsGstin = outlet.gst_mode === "regular" || outlet.gst_mode === "composition";
  const checks = [
    { ok: !!outlet.name && !!outlet.address, text: "Outlet ka naam aur address" },
    { ok: !!outlet.fssai, text: "FSSAI number" },
    { ok: outlet.gst_mode !== undefined, text: "GST ka type chuna (lagta hai / nahi lagta / composition)" },
    ...(needsGstin ? [{ ok: !!outlet.gstin, text: "GSTIN bhara" }] : [])
  ];
  const done = checks.filter(c => c.ok).length;
  const preset = state.presets.find(p => p.code === outlet.code);

  return (
    <div className="pos-scrollbar h-full overflow-y-auto p-6">
      <div className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-[1fr_20rem]">
        <div>
          <h1 className="text-2xl font-black">Settings</h1>
          <p className="mt-1 text-sm text-neutral-500">Ye details har bill par chhapti hain aur head office ko jaati hain. Badalne ke baad "Save karo" dabayein.</p>

          <div className="mt-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="font-black">Setup {done}/{checks.length} pura</div>
              {done === checks.length && <span className="rounded-full bg-emerald-950 px-3 py-1 text-xs font-bold text-emerald-300">Sab theek hai</span>}
            </div>
            <div className="space-y-1">
              {checks.map(c => <Tick key={c.text} ok={c.ok} text={c.text} />)}
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
            <OutletForm
              initial={outlet}
              codeLocked={state.code_locked}
              showTax
              fillFrom={preset}
              onDraft={setDraft}
              submitLabel="Save karo"
              onSubmit={async next => {
                await save(next);
                toast("Settings save ho gayi. Agla bill naye tareeke se banega.");
              }}
            />
          </div>
        </div>

        <aside className="lg:sticky lg:top-0 lg:self-start">
          <div className="mb-2 text-xs font-bold uppercase text-neutral-500">Bill aisa dikhega (sample)</div>
          <div className="rounded-xl border border-neutral-800 bg-white p-3 shadow-sm">
            {sample && <ReceiptPreview order={sample} outletOverride={preview} />}
          </div>
          <p className="mt-2 text-[11px] text-neutral-500">Jaise-jaise aap upar badlenge, ye bill saath-saath badlega. Ye sirf namuna hai, isse kuch chhapta ya save nahi hota.</p>
        </aside>
      </div>
    </div>
  );
}
