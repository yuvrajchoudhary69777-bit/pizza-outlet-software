import { ArrowLeft, KeyRound } from "lucide-react";
import { useState } from "react";
import { api, ApiError } from "../api";
import PinPad from "../components/PinPad";
import PinSetFlow from "../components/PinSetFlow";
import { useAuth } from "../lib/auth";
import { useOutlet } from "../lib/outlet";
import { roleColor, roleName } from "../lib/roles";
import type { StaffTile } from "../types";

type View = "tiles" | "pin" | "recover-code" | "recover-pin" | "recover-done";

export default function Login() {
  const { staff, login } = useAuth();
  const { outlet } = useOutlet();
  const [view, setView] = useState<View>("tiles");
  const [who, setWho] = useState<StaffTile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [newCode, setNewCode] = useState("");

  async function tryPin(pin: string) {
    if (!who) return;
    setBusy(true);
    try {
      await login(who.id, pin);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login nahi hua");
    } finally {
      setBusy(false);
    }
  }

  async function recover(pin: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ recovery_code: string }>("/auth/recover", { code, pin });
      setNewCode(res.recovery_code);
      setView("recover-done");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "PIN nahi badla");
      if (err instanceof ApiError && err.code === "bad_code") setView("recover-code");
    } finally {
      setBusy(false);
    }
  }

  const shop = outlet ? outlet.name.replace(/^Pizza Peddler\s*-\s*/i, "") : "";

  return (
    <div className="grid min-h-screen place-items-center overflow-y-auto bg-neutral-950 p-4 text-neutral-100">
      <div className="w-full max-w-xl rounded-3xl border border-neutral-800 bg-neutral-950 p-6 shadow-2xl">
        <div className="mb-5 flex items-center gap-3">
          <img src="/logo-badge.png" alt="Pizza Peddler" className="h-14 w-14 object-contain" />
          <div>
            <h1 className="text-2xl font-black">Pizza Peddler {shop && <span className="text-amber-400">· {shop}</span>}</h1>
            <p className="text-sm text-neutral-500">Share the Slice</p>
          </div>
        </div>

        {view === "tiles" && (
          <>
            <h2 className="text-lg font-black">Kaun hai? Apna naam dabayein</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {staff.map(s => (
                <button
                  key={s.id}
                  onClick={() => { setWho(s); setError(null); setView("pin"); }}
                  className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 text-center hover:border-amber-500"
                >
                  <span className={["mx-auto grid h-14 w-14 place-items-center rounded-full text-2xl font-black", roleColor[s.role]].join(" ")}>
                    {s.name.trim()[0]?.toUpperCase()}
                  </span>
                  <span className="mt-2 block truncate text-base font-black">{s.name}</span>
                  <span className="block text-xs text-neutral-500">{roleName[s.role]}</span>
                </button>
              ))}
            </div>
            <button onClick={() => { setError(null); setCode(""); setView("recover-code"); }} className="mt-5 flex items-center gap-1 text-xs font-bold text-neutral-500 underline">
              <KeyRound size={12} /> Malik ka PIN bhool gaye?
            </button>
          </>
        )}

        {view === "pin" && who && (
          <div>
            <button onClick={() => setView("tiles")} className="mb-2 flex items-center gap-1 text-sm font-bold text-neutral-500"><ArrowLeft size={14} /> Doosra naam</button>
            <div className="mb-3 text-center">
              <span className={["mx-auto grid h-16 w-16 place-items-center rounded-full text-3xl font-black", roleColor[who.role]].join(" ")}>{who.name.trim()[0]?.toUpperCase()}</span>
              <div className="mt-2 text-xl font-black">Namaste {who.name}</div>
              <div className="text-sm text-neutral-500">Apna 4 ank ka PIN daalein</div>
            </div>
            <PinPad onComplete={pin => void tryPin(pin)} error={error} disabled={busy} />
            <p className="mt-3 text-center text-xs text-neutral-500">
              {who.role === "owner" ? "PIN bhool gaye? Neeche pichhli screen par 'Malik ka PIN bhool gaye' dabayein." : "PIN bhool gaye? Malik se naya PIN banwa lein."}
            </p>
          </div>
        )}

        {view === "recover-code" && (
          <div>
            <button onClick={() => setView("tiles")} className="mb-2 flex items-center gap-1 text-sm font-bold text-neutral-500"><ArrowLeft size={14} /> Wapas</button>
            <h2 className="text-lg font-black">Recovery code likhein</h2>
            <p className="mt-1 text-sm text-neutral-500">Malik ka account banate waqt 12 akshar ka code mila tha (jaise AB12-CD34-EF56). Wo kagaz par likhkar rakha hoga.</p>
            <input
              value={code}
              onChange={e => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 14)); setError(null); }}
              placeholder="XXXX-XXXX-XXXX"
              className="mt-3 h-14 w-full rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-center text-xl font-black uppercase tracking-widest outline-none focus:border-amber-500"
            />
            {error && <div className="mt-2 rounded-lg bg-red-950 p-2.5 text-sm font-bold text-red-300">{error}</div>}
            <button
              disabled={code.replace(/[^A-Z0-9]/g, "").length !== 12}
              onClick={() => { setError(null); setView("recover-pin"); }}
              className="mt-3 h-14 w-full rounded-xl bg-amber-500 text-lg font-black text-white disabled:opacity-40"
            >
              Aage badhein
            </button>
          </div>
        )}

        {view === "recover-pin" && (
          <div>
            <button onClick={() => setView("recover-code")} className="mb-2 flex items-center gap-1 text-sm font-bold text-neutral-500"><ArrowLeft size={14} /> Wapas</button>
            <PinSetFlow onDone={pin => void recover(pin)} busy={busy} serverError={error} label="Malik ka naya PIN daalein" />
          </div>
        )}

        {view === "recover-done" && (
          <div className="text-center">
            <h2 className="text-xl font-black">Naya PIN lag gaya</h2>
            <p className="mt-1 text-sm text-neutral-500">Purana recovery code ab kaam nahi karega. Ye naya code kagaz par likh lein aur sambhal kar rakhein:</p>
            <div className="mx-auto mt-3 max-w-xs rounded-2xl border-2 border-dashed border-amber-500 bg-amber-950 p-4 text-2xl font-black tracking-widest">{newCode}</div>
            <button onClick={() => { setView("tiles"); setCode(""); setNewCode(""); }} className="mt-4 h-14 w-full rounded-xl bg-amber-500 text-lg font-black text-white">Maine likh liya, login karein</button>
          </div>
        )}
      </div>
    </div>
  );
}
