import { KeyRound, Pencil, Plus, Power } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { api, ApiError } from "../api";
import { useFeedback } from "../components/Feedback";
import PinSetFlow from "../components/PinSetFlow";
import { useAuth } from "../lib/auth";
import { fmtDateTime } from "../lib/format";
import { roleColor, roleHelp, roleName } from "../lib/roles";
import type { AuditRow, Policy, Role, StaffRow } from "../types";

const roles: Role[] = ["cashier", "manager", "owner"];

const actionLabel: Record<string, { text: string; risky?: boolean }> = {
  login: { text: "Login" },
  owner_created: { text: "Malik ka account bana" },
  staff_added: { text: "Staff joda" },
  staff_changed: { text: "Staff badla" },
  pin_reset: { text: "Malik ne PIN badla" },
  pin_changed: { text: "Apna PIN badla" },
  owner_pin_recovered: { text: "Recovery code se PIN", risky: true },
  bill_cancelled: { text: "Bill cancel", risky: true },
  discount_approved: { text: "Bada discount approve", risky: true },
  price_changed: { text: "Daam badla", risky: true },
  menu_item_added: { text: "Item joda" },
  menu_item_deleted: { text: "Item hataya", risky: true },
  menu_card_loaded: { text: "Menu card load" },
  stock_in: { text: "Stock in" },
  wastage: { text: "Wastage", risky: true },
  recipe_changed: { text: "Recipe badli" },
  settings_saved: { text: "Settings save" },
  policy_changed: { text: "Discount limit badli" }
};

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-4">
      <div className="w-full max-w-md rounded-3xl border border-neutral-800 bg-neutral-950 p-6 shadow-2xl">
        <h2 className="mb-3 text-center text-xl font-black">{title}</h2>
        {children}
        <button onClick={onClose} className="mt-3 h-12 w-full rounded-xl bg-neutral-900 font-bold text-neutral-300">Rehne do</button>
      </div>
    </div>
  );
}

function RolePicker({ value, onChange }: { value: Role; onChange: (r: Role) => void }) {
  return (
    <div className="grid gap-2">
      {roles.map(r => (
        <button key={r} type="button" onClick={() => onChange(r)}
          className={["rounded-xl border-2 p-3 text-left", value === r ? "border-amber-500 bg-amber-950" : "border-neutral-800 bg-neutral-900"].join(" ")}>
          <div className="flex items-center gap-2 text-sm font-black">
            <span className={["grid h-5 w-5 place-items-center rounded-full border-2 text-[11px]", value === r ? "border-amber-500 bg-amber-500 text-white" : "border-neutral-700"].join(" ")}>{value === r ? "✓" : ""}</span>
            {roleName[r]}
          </div>
          <div className="mt-1 pl-7 text-xs text-neutral-500">{roleHelp[r]}</div>
        </button>
      ))}
    </div>
  );
}

export default function Staff() {
  const { me, policy: myPolicy } = useAuth();
  const { toast, confirm } = useFeedback();
  const [list, setList] = useState<StaffRow[]>([]);
  const [policy, setPolicy] = useState<Policy>(myPolicy);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<StaffRow | null>(null);
  const [pinFor, setPinFor] = useState<StaffRow | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("cashier");
  const [pinError, setPinError] = useState<string | null>(null);
  const [limit, setLimit] = useState(String(myPolicy.cashier_max_discount_pct));

  const load = useCallback(async () => {
    try {
      const res = await api.get<{ staff: StaffRow[]; policy: Policy }>("/staff");
      setList(res.staff);
      setPolicy(res.policy);
      setLimit(String(res.policy.cashier_max_discount_pct));
      setAudit(await api.get<AuditRow[]>("/staff/audit?limit=100"));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Staff load nahi hua", { kind: "error" });
    }
  }, [toast]);

  useEffect(() => { void load(); }, [load]);

  function openAdd() { setName(""); setRole("cashier"); setPinError(null); setAdding(true); }

  async function addStaff(pin: string) {
    setPinError(null);
    try {
      await api.post("/staff", { name, role, pin });
      setAdding(false);
      toast(name.trim() + " ko staff mein jod diya. Ab wo apne naam aur PIN se login kar sakte hain.");
      await load();
    } catch (err) {
      setPinError(err instanceof ApiError ? err.message : "Staff nahi juda");
    }
  }

  async function saveEdit() {
    if (!editing) return;
    try {
      await api.put("/staff/" + editing.id, { name, role });
      setEditing(null);
      toast("Badlaav save ho gaya.");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Save nahi hua", { kind: "error" });
    }
  }

  async function setPin(pin: string) {
    if (!pinFor) return;
    setPinError(null);
    try {
      await api.post("/staff/" + pinFor.id + "/pin", { pin });
      toast(pinFor.name + " ka naya PIN lag gaya.");
      setPinFor(null);
    } catch (err) {
      setPinError(err instanceof ApiError ? err.message : "PIN nahi badla");
    }
  }

  async function toggleActive(s: StaffRow) {
    if (s.active) {
      const ok = await confirm({
        title: s.name + " ko band karein?",
        message: "Wo login nahi kar payega (naam purane bills mein rahega). Baad mein dobara chalu kar sakte hain.",
        confirmLabel: "Haan, band karo",
        danger: true
      });
      if (!ok) return;
    }
    try {
      await api.put("/staff/" + s.id, { active: !s.active });
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Nahi hua", { kind: "error" });
    }
  }

  async function saveLimit(value: number) {
    try {
      const res = await api.put<Policy>("/staff/policy/discount", { cashier_max_discount_pct: value });
      setPolicy(res);
      setLimit(String(res.cashier_max_discount_pct));
      toast("Cashier ab " + res.cashier_max_discount_pct + "% tak discount de sakta hai.");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Save nahi hua", { kind: "error" });
    }
  }

  return (
    <div className="pos-scrollbar h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black">Staff aur PIN</h1>
            <p className="mt-1 text-sm text-neutral-500">Har kisi ka apna naam aur 4 ank ka PIN. Kisne kya kiya, neeche "Activity" mein dikhta hai.</p>
          </div>
          <button onClick={openAdd} className="flex h-12 items-center gap-2 rounded-xl bg-amber-500 px-5 font-black text-white"><Plus size={18} /> Naya staff</button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {list.map(s => (
            <div key={s.id} className={["rounded-2xl border border-neutral-800 bg-neutral-900 p-4", s.active ? "" : "opacity-60"].join(" ")}>
              <div className="flex items-center gap-3">
                <span className={["grid h-12 w-12 shrink-0 place-items-center rounded-full text-xl font-black", roleColor[s.role]].join(" ")}>{s.name.trim()[0]?.toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-base font-black">{s.name}{me?.id === s.id && <span className="ml-2 text-xs font-bold text-neutral-500">(aap)</span>}</div>
                  <div className="text-xs text-neutral-500">{roleName[s.role]}{s.active ? "" : " · band hai"}</div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => { setPinError(null); setPinFor(s); }} className="flex h-10 items-center gap-1.5 rounded-lg bg-neutral-800 px-3 text-sm font-bold"><KeyRound size={14} /> PIN badlo</button>
                <button onClick={() => { setName(s.name); setRole(s.role); setEditing(s); }} className="flex h-10 items-center gap-1.5 rounded-lg bg-neutral-800 px-3 text-sm font-bold"><Pencil size={14} /> Naam / role</button>
                <button onClick={() => void toggleActive(s)} className="ml-auto flex h-10 items-center gap-1.5 rounded-lg bg-neutral-800 px-3 text-sm font-bold"><Power size={14} /> {s.active ? "Band karo" : "Chalu karo"}</button>
              </div>
            </div>
          ))}
        </div>

        <section className="mt-6 rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
          <h2 className="font-black">Cashier kitna discount de sakta hai?</h2>
          <p className="text-xs text-neutral-500">Isse zyada discount ke liye bill banate waqt Manager ya Malik ki PIN poochhi jayegi.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {[0, 5, 10, 20].map(n => (
              <button key={n} onClick={() => void saveLimit(n)} className={["h-11 rounded-xl px-5 font-black", policy.cashier_max_discount_pct === n ? "bg-amber-500 text-white" : "bg-neutral-950 text-neutral-300"].join(" ")}>{n === 0 ? "Bilkul nahi" : n + "%"}</button>
            ))}
            <input type="number" min="0" max="100" value={limit} onChange={e => setLimit(e.target.value)} className="h-11 w-20 rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-right font-bold outline-none focus:border-amber-500" aria-label="Discount limit percent" />
            <span className="text-sm text-neutral-500">%</span>
            <button onClick={() => void saveLimit(Number(limit))} className="h-11 rounded-xl bg-neutral-800 px-4 text-sm font-bold">Save</button>
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-neutral-800 bg-neutral-900">
          <div className="flex items-baseline justify-between border-b border-neutral-800 p-4">
            <h2 className="font-black">Activity (kisne kya kiya)</h2>
            <button onClick={() => void load()} className="text-xs font-bold text-neutral-500 underline">Refresh</button>
          </div>
          {audit.length === 0 ? <div className="p-6 text-center text-sm text-neutral-500">Abhi kuch nahi.</div> : (
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-left text-sm">
                <tbody>
                  {audit.map(a => {
                    const meta = actionLabel[a.action] || { text: a.action };
                    return (
                      <tr key={a.id} className="border-b border-neutral-800 align-top">
                        <td className="whitespace-nowrap p-3 text-xs text-neutral-500">{fmtDateTime(a.at)}</td>
                        <td className="p-3 font-bold">{a.staff_name || "—"}</td>
                        <td className={["p-3 font-bold", meta.risky ? "text-red-400" : ""].join(" ")}>{meta.text}</td>
                        <td className="p-3 text-neutral-400">{a.detail}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {adding && (
        <Modal title="Naya staff" onClose={() => setAdding(false)}>
          <label className="block">
            <span className="text-xs font-bold uppercase text-neutral-500">Naam</span>
            <input value={name} onChange={e => setName(e.target.value)} maxLength={30} placeholder="Jaise Ravi" className="mt-1 h-12 w-full rounded-xl border border-neutral-800 bg-neutral-900 px-3 outline-none focus:border-amber-500" />
          </label>
          <div className="mt-3 text-xs font-bold uppercase text-neutral-500">Kaam (role)</div>
          <div className="mt-1"><RolePicker value={role} onChange={setRole} /></div>
          {name.trim().length >= 2 ? (
            <div className="mt-4"><PinSetFlow onDone={pin => void addStaff(pin)} serverError={pinError} label={name.trim() + " ke liye 4 ank ka PIN"} /></div>
          ) : (
            <p className="mt-4 text-center text-xs text-neutral-500">Pehle naam likhein, phir PIN banega.</p>
          )}
        </Modal>
      )}

      {editing && (
        <Modal title={editing.name + " ka naam / role"} onClose={() => setEditing(null)}>
          <label className="block">
            <span className="text-xs font-bold uppercase text-neutral-500">Naam</span>
            <input value={name} onChange={e => setName(e.target.value)} maxLength={30} className="mt-1 h-12 w-full rounded-xl border border-neutral-800 bg-neutral-900 px-3 outline-none focus:border-amber-500" />
          </label>
          <div className="mt-3 text-xs font-bold uppercase text-neutral-500">Kaam (role)</div>
          <div className="mt-1"><RolePicker value={role} onChange={setRole} /></div>
          <button disabled={name.trim().length < 2} onClick={() => void saveEdit()} className="mt-4 h-14 w-full rounded-xl bg-amber-500 text-lg font-black text-white disabled:opacity-40">Save karo</button>
        </Modal>
      )}

      {pinFor && (
        <Modal title={pinFor.name + " ka naya PIN"} onClose={() => setPinFor(null)}>
          <PinSetFlow onDone={pin => void setPin(pin)} serverError={pinError} />
        </Modal>
      )}
    </div>
  );
}
