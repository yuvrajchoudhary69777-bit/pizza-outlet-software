import { useState } from "react";
import { supabase } from "../lib/supabase";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (err) setError("Email ya password galat hai.");
    setBusy(false);
  }

  const field = "h-12 w-full rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-neutral-100 outline-none focus:border-amber-500";

  return (
    <div className="grid min-h-screen place-items-center p-4 text-neutral-100">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-3xl border border-neutral-800 bg-neutral-900 p-6 shadow-sm">
        <div>
          <img src="/logo.png" alt="Pizza Peddler - Share the Slice" className="mb-4 h-20 w-auto object-contain" />
          <h1 className="text-2xl font-black">Head Office login</h1>
          <p className="mt-1 text-sm text-neutral-500">Saare outlets ki sale ek jagah.</p>
        </div>
        <input className={field} type="email" autoComplete="username" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required />
        <input className={field} type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required />
        {error && <div className="rounded-lg bg-red-950 p-3 text-sm font-bold text-red-300">{error}</div>}
        <button disabled={busy} className="h-12 w-full rounded-xl bg-amber-500 font-black text-white disabled:opacity-50">{busy ? "Ruko..." : "Login"}</button>
      </form>
    </div>
  );
}
