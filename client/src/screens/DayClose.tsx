import { useEffect, useState } from "react";
import { api } from "../api";
import { useFeedback } from "../components/Feedback";
import { useAuth } from "../lib/auth";
import { rupee } from "../lib/format";
import type { DayClose as DayCloseData } from "../types";

type HistoryRow = { day: string; opening_cash: number; closing_cash: number; expected_cash: number; difference: number; closed_by: string | null; note: string | null };

const fmtTime = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
};

export default function DayClose() {
  const { can } = useAuth();
  const { toast } = useFeedback();
  const [data, setData] = useState<DayCloseData | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [opening, setOpening] = useState("");
  const [closing, setClosing] = useState("");
  const [note, setNote] = useState("");
  const [redo, setRedo] = useState(false);
  const [closeTime, setCloseTime] = useState("22:00");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const d = await api.get<DayCloseData>("/dayclose/today");
      setData(d);
      setCloseTime(d.close_time);
      if (can("reports")) setHistory(await api.get<HistoryRow[]>("/dayclose/history"));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Load nahi hua");
    }
  }
  useEffect(() => { void load(); /* eslint-disable-next-line */ }, []);

  async function act(path: string, body: unknown, ok: string) {
    setBusy(true);
    try {
      const d = await api.post<DayCloseData>(path, body);
      setData(d);
      toast(ok);
      setRedo(false);
      setNote("");
      if (can("reports")) setHistory(await api.get<HistoryRow[]>("/dayclose/history"));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Nahi ho paya", { kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function saveTime() {
    try {
      await api.put("/dayclose/settings", { close_time: closeTime });
      toast("Din band karne ka samay " + fmtTime(closeTime) + " ho gaya.");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Nahi ho paya", { kind: "error" });
    }
  }

  if (error) return <div className="grid h-full place-items-center p-6 text-red-400">{error}</div>;
  if (!data) return <div className="grid h-full place-items-center text-neutral-500">Load ho raha hai...</div>;

  const t = data.totals;
  const rows: Array<[string, number]> = [
    ["Cash", t.cash], ["UPI", t.upi], ["Card", t.card], ["Zomato", t.zomato], ["Swiggy", t.swiggy],
    ["Website (online paid)", t.online], ["Split", t.split]
  ];
  const closingNum = closing === "" ? null : Number(closing);
  const liveDiff = closingNum !== null && data.expected_cash !== null ? Math.round((closingNum - data.expected_cash) * 100) / 100 : null;
  const showCloseForm = data.opened && (!data.closed || redo);
  const diffColor = (d: number) => (Math.abs(d) < 1 ? "text-emerald-400" : d < 0 ? "text-red-400" : "text-amber-300");

  return (
    <div className="pos-scrollbar h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <h1 className="text-2xl font-black">Din ka hisaab (Day Close)</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {new Date(data.day + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
            {" · din band karne ka samay "}{fmtTime(data.close_time)}
          </p>
        </div>

        {!data.opened && (
          <section className="rounded-2xl border border-amber-600 bg-neutral-900 p-5">
            <h2 className="text-lg font-black">1. Subah ka cash</h2>
            <p className="mt-1 text-sm text-neutral-400">Counter ke gallay mein abhi kitne rupaye hain? Gin kar likhein.</p>
            <div className="mt-3 flex gap-2">
              <input value={opening} onChange={e => setOpening(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="Jaise 2000" aria-label="Opening cash"
                className="h-12 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-4 text-lg font-bold outline-none focus:border-amber-500" />
              <button disabled={busy || opening === ""} onClick={() => void act("/dayclose/open", { opening_cash: Number(opening) }, "Din shuru ho gaya.")}
                className="h-12 shrink-0 rounded-xl bg-amber-500 px-5 font-black text-white disabled:opacity-40">Din shuru karein</button>
            </div>
          </section>
        )}

        {data.opened && (
          <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black">Aaj ki sale</h2>
              <button onClick={() => void load()} className="rounded-lg bg-neutral-800 px-3 py-1.5 text-sm font-bold">Refresh</button>
            </div>
            <div className="mt-3 divide-y divide-neutral-800">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between py-2 text-sm"><span className="text-neutral-400">{label}</span><span className="font-bold">{rupee(value)}</span></div>
              ))}
              <div className="flex justify-between py-2 text-base"><span className="font-black">Kul sale ({t.orders_count} bill)</span><span className="font-black">{rupee(t.revenue)}</span></div>
              {t.bills_cancelled > 0 && <div className="py-2 text-xs text-neutral-500">{t.bills_cancelled} bill cancel hue (sale mein nahi gine).</div>}
            </div>
            <div className="mt-4 rounded-xl bg-neutral-950 p-4 text-sm">
              <div className="flex justify-between"><span className="text-neutral-400">Subah ka cash ({data.opened_by})</span><span className="font-bold">{rupee(data.opening_cash ?? 0)}</span></div>
              <div className="mt-1 flex justify-between"><span className="text-neutral-400">+ Aaj ki cash sale</span><span className="font-bold">{rupee(t.cash)}</span></div>
              <div className="mt-2 flex justify-between border-t border-neutral-800 pt-2 text-base"><span className="font-black">Gallay mein hona chahiye</span><span className="font-black">{rupee(data.expected_cash ?? 0)}</span></div>
              {t.split > 0 && <p className="mt-2 text-xs text-neutral-500">Split payment ({rupee(t.split)}) ka cash hissa alag se pata nahi chalta, isliye upar nahi joda.</p>}
            </div>
          </section>
        )}

        {showCloseForm && (
          <section className="rounded-2xl border border-amber-600 bg-neutral-900 p-5">
            <h2 className="text-lg font-black">2. Raat ko din band karein</h2>
            <p className="mt-1 text-sm text-neutral-400">Gallay ka cash gin kar likhein. App batayegi ki hisaab mila ya nahi.</p>
            <input value={closing} onChange={e => setClosing(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="Abhi gallay mein kitne rupaye hain" aria-label="Closing cash"
              className="mt-3 h-12 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-4 text-lg font-bold outline-none focus:border-amber-500" />
            {liveDiff !== null && (
              <div className={["mt-3 rounded-xl bg-neutral-950 p-3 text-center font-black", diffColor(liveDiff)].join(" ")}>
                {Math.abs(liveDiff) < 1 ? "Hisaab mil gaya" : liveDiff < 0 ? rupee(Math.abs(liveDiff)) + " kam hai" : rupee(liveDiff) + " zyada hai"}
              </div>
            )}
            {liveDiff !== null && Math.abs(liveDiff) >= 1 && (
              <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} placeholder="Farak ka karan ek line mein likhein (zaroori)" aria-label="Farak ka karan"
                className="mt-3 w-full resize-none rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm outline-none focus:border-amber-500" />
            )}
            <button disabled={busy || closing === "" || (liveDiff !== null && Math.abs(liveDiff) >= 1 && note.trim().length < 3)}
              onClick={() => void act("/dayclose/close", { closing_cash: Number(closing), note }, "Din band ho gaya. Hisaab save ho gaya.")}
              className="mt-3 h-12 w-full rounded-xl bg-amber-500 font-black text-white disabled:opacity-40">Din band karein</button>
          </section>
        )}

        {data.closed && !redo && (
          <section className="rounded-2xl border border-emerald-700 bg-neutral-900 p-5">
            <h2 className="text-lg font-black text-emerald-400">Aaj ka din band ho gaya</h2>
            <div className="mt-2 text-sm text-neutral-300">
              Gallay mein: <b>{rupee(data.closing_cash ?? 0)}</b> · hona chahiye tha: <b>{rupee(data.expected_cash ?? 0)}</b>
            </div>
            <div className={["mt-1 font-black", diffColor(data.difference ?? 0)].join(" ")}>
              {Math.abs(data.difference ?? 0) < 1 ? "Hisaab mil gaya" : (data.difference ?? 0) < 0 ? rupee(Math.abs(data.difference ?? 0)) + " kam" : rupee(data.difference ?? 0) + " zyada"}
            </div>
            {data.note && <div className="mt-1 text-sm text-neutral-400">Karan: {data.note}</div>}
            <div className="mt-1 text-xs text-neutral-500">Band kiya: {data.closed_by}</div>
            <button onClick={() => { setRedo(true); setClosing(""); }} className="mt-3 rounded-lg bg-neutral-800 px-4 py-2 text-sm font-bold">Cash galat gina tha? Dobara daalein</button>
          </section>
        )}

        {can("settings") && (
          <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
            <h2 className="text-lg font-black">Din band karne ka samay</h2>
            <p className="mt-1 text-sm text-neutral-400">Is samay ke baad POS yaad dilayega ki din band karna hai. Kabhi bhi badal sakte hain.</p>
            <div className="mt-3 flex gap-2">
              <input type="time" value={closeTime} onChange={e => setCloseTime(e.target.value)} aria-label="Din band karne ka samay"
                className="h-11 rounded-xl border border-neutral-700 bg-neutral-950 px-3 font-bold outline-none focus:border-amber-500" />
              <button onClick={() => void saveTime()} className="h-11 rounded-xl bg-neutral-800 px-4 font-bold">Save</button>
            </div>
          </section>
        )}

        {history.length > 0 && (
          <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
            <h2 className="text-lg font-black">Pichle din</h2>
            <div className="mt-2 divide-y divide-neutral-800 text-sm">
              {history.map(h => (
                <div key={h.day} className="flex items-center justify-between py-2">
                  <div>
                    <div className="font-bold">{new Date(h.day + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</div>
                    <div className="text-xs text-neutral-500">{h.closed_by}{h.note ? " · " + h.note : ""}</div>
                  </div>
                  <div className="text-right">
                    <div>{rupee(h.closing_cash)}</div>
                    <div className={["text-xs font-bold", diffColor(h.difference)].join(" ")}>{Math.abs(h.difference) < 1 ? "mila" : h.difference < 0 ? rupee(Math.abs(h.difference)) + " kam" : rupee(h.difference) + " zyada"}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
