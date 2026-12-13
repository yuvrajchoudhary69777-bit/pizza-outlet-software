import { useState } from "react";
import { api, ApiError } from "../api";
import PinPad from "./PinPad";
import PinSetFlow from "./PinSetFlow";

// Staff changes their own PIN: old PIN first, then the new one twice.
export default function ChangePinDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [old, setOld] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(pin: string) {
    setBusy(true);
    setError(null);
    try {
      await api.post("/auth/change-pin", { old_pin: old, new_pin: pin });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "PIN nahi badla");
      if (err instanceof ApiError && err.code === "bad_pin") setOld(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
      <div className="w-full max-w-sm rounded-3xl border border-neutral-800 bg-neutral-950 p-6 shadow-2xl">
        <h2 className="mb-3 text-center text-xl font-black">Apna PIN badlein</h2>
        {old === null ? (
          <>
            <div className="mb-2 text-center text-sm font-bold">Pehle abhi wala PIN daalein</div>
            <PinPad onComplete={pin => { setError(null); setOld(pin); }} error={error} />
          </>
        ) : (
          <PinSetFlow onDone={pin => void save(pin)} busy={busy} serverError={error} />
        )}
        <button onClick={onClose} className="mt-3 h-12 w-full rounded-xl bg-neutral-900 font-bold text-neutral-300">Rehne do</button>
      </div>
    </div>
  );
}
