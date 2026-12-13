import { useState } from "react";
import { api, ApiError } from "../api";
import PinSetFlow from "../components/PinSetFlow";
import { useAuth } from "../lib/auth";
import type { Policy, StaffTile } from "../types";

type Done = { token: string; me: StaffTile; recovery_code: string; policy: Policy };

// Shown once, on a brand-new shop (or after updating from a version that had no login).
export default function OwnerSetup() {
  const { completeLogin } = useAuth();
  const [step, setStep] = useState<"name" | "pin" | "code">("name");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [wrote, setWrote] = useState(false);

  async function create(pin: string) {
    setBusy(true);
    setError(null);
    try {
      setDone(await api.post<Done>("/auth/setup-owner", { name, pin }));
      setStep("code");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Account nahi bana");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center overflow-y-auto bg-neutral-950 p-4 text-neutral-100">
      <div className="w-full max-w-md rounded-3xl border border-neutral-800 bg-neutral-950 p-6 shadow-2xl">
        <div className="mb-5 flex items-center gap-3">
          <img src="/logo-badge.png" alt="Pizza Peddler" className="h-14 w-14 object-contain" />
          <div>
            <h1 className="text-2xl font-black">Malik ka account</h1>
            <p className="text-sm text-neutral-500">Ab POS mein login lagega. Pehle aap (malik) ka PIN banayein.</p>
          </div>
        </div>

        {step === "name" && (
          <div>
            <label className="block">
              <span className="text-xs font-bold uppercase text-neutral-500">Aapka naam</span>
              <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Jaise Asif" maxLength={30}
                className="mt-1 h-14 w-full rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-lg outline-none focus:border-amber-500" />
            </label>
            <p className="mt-2 text-xs text-neutral-500">Staff (cashier, manager) baad mein "Staff" screen se jod sakte hain.</p>
            <button disabled={name.trim().length < 2} onClick={() => setStep("pin")} className="mt-4 h-14 w-full rounded-xl bg-amber-500 text-lg font-black text-white disabled:opacity-40">Aage badhein</button>
          </div>
        )}

        {step === "pin" && <PinSetFlow onDone={pin => void create(pin)} busy={busy} serverError={error} label={name.trim() + ", apna 4 ank ka PIN banayein"} />}

        {step === "code" && done && (
          <div className="text-center">
            <h2 className="text-xl font-black">Ye code kagaz par likh lein</h2>
            <p className="mt-1 text-sm text-neutral-500">Agar kabhi PIN bhool gaye, to sirf ye code naya PIN banane deta hai. Ye dobara nahi dikhega.</p>
            <div className="mx-auto mt-3 max-w-xs rounded-2xl border-2 border-dashed border-amber-500 bg-amber-950 p-4 text-2xl font-black tracking-widest">{done.recovery_code}</div>
            <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 text-sm font-bold">
              <input type="checkbox" checked={wrote} onChange={e => setWrote(e.target.checked)} className="h-5 w-5 accent-amber-500" />
              Maine kagaz par likh liya
            </label>
            <button disabled={!wrote} onClick={() => completeLogin(done.token, done.me, done.policy)} className="mt-4 h-14 w-full rounded-xl bg-amber-500 text-lg font-black text-white disabled:opacity-40">POS shuru karein</button>
          </div>
        )}
      </div>
    </div>
  );
}
