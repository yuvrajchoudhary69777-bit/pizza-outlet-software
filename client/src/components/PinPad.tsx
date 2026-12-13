import { Delete } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

type Props = {
  onComplete: (pin: string) => void;
  error?: string | null;
  disabled?: boolean;
};

// Big on-screen number pad (works with a touch screen) and the keyboard's number keys too.
export default function PinPad({ onComplete, error, disabled }: Props) {
  const [digits, setDigits] = useState("");
  const done = useRef(onComplete);
  done.current = onComplete;

  const press = useCallback((d: string) => {
    if (disabled) return;
    setDigits(current => (current.length >= 4 ? current : current + d));
  }, [disabled]);

  const back = useCallback(() => setDigits(current => current.slice(0, -1)), []);

  useEffect(() => {
    if (digits.length !== 4) return;
    done.current(digits);
    const t = window.setTimeout(() => setDigits(""), 250); // dots clear so the next try starts fresh
    return () => window.clearTimeout(t);
  }, [digits]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      if (/^\d$/.test(e.key)) { e.preventDefault(); press(e.key); }
      if (e.key === "Backspace") { e.preventDefault(); back(); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, back]);

  const key = "h-16 rounded-2xl border border-neutral-800 bg-neutral-900 text-2xl font-black active:bg-neutral-800 disabled:opacity-40";

  return (
    <div className="mx-auto w-full max-w-[17rem]">
      <div className="mb-3 flex justify-center gap-4" aria-label={digits.length + " ank daale"}>
        {[0, 1, 2, 3].map(i => (
          <span key={i} className={["h-4 w-4 rounded-full border-2", i < digits.length ? "border-amber-500 bg-amber-500" : "border-neutral-700"].join(" ")} />
        ))}
      </div>
      <div className="mb-3 min-h-[2.5rem] text-center text-sm font-bold text-red-400" role="alert">{error || ""}</div>
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map(d => (
          <button key={d} type="button" disabled={disabled} onClick={() => press(d)} className={key}>{d}</button>
        ))}
        <button type="button" disabled={disabled} onClick={() => setDigits("")} className={key + " text-sm text-neutral-500"}>Saaf</button>
        <button type="button" disabled={disabled} onClick={() => press("0")} className={key}>0</button>
        <button type="button" disabled={disabled} onClick={back} aria-label="Ek ank mitayein" className={key + " grid place-items-center"}><Delete size={22} /></button>
      </div>
    </div>
  );
}
