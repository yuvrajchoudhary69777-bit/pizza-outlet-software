import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

type ToastKind = "success" | "error" | "info";
type ToastOptions = { kind?: ToastKind; action?: { label: string; onClick: () => void }; duration?: number };
type ToastItem = { id: number; message: string; kind: ToastKind; action?: ToastOptions["action"] };

type ConfirmOptions = { title: string; message?: string; confirmLabel?: string; danger?: boolean };
type NumberOptions = {
  title: string;
  message?: string;
  unit?: string;
  quick?: number[];
  confirmLabel?: string;
  danger?: boolean;
  max?: number;
};

type Feedback = {
  toast: (message: string, options?: ToastOptions) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  askNumber: (options: NumberOptions) => Promise<number | null>;
};

const Ctx = createContext<Feedback | null>(null);

export function useFeedback(): Feedback {
  const value = useContext(Ctx);
  if (!value) throw new Error("useFeedback must be used inside <FeedbackProvider>");
  return value;
}

type DialogState =
  | { type: "confirm"; options: ConfirmOptions; resolve: (v: boolean) => void }
  | { type: "number"; options: NumberOptions; resolve: (v: number | null) => void };

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const nextId = useRef(1);

  const toast = useCallback((message: string, options: ToastOptions = {}) => {
    const id = nextId.current++;
    const kind = options.kind ?? "success";
    setToasts(current => [...current.slice(-3), { id, message, kind, action: options.action }]);
    window.setTimeout(() => setToasts(current => current.filter(t => t.id !== id)), options.duration ?? (kind === "error" ? 6000 : 4000));
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>(resolve => setDialog({ type: "confirm", options, resolve }));
  }, []);

  const askNumber = useCallback((options: NumberOptions) => {
    return new Promise<number | null>(resolve => setDialog({ type: "number", options, resolve }));
  }, []);

  function close() {
    setDialog(null);
  }

  return (
    <Ctx.Provider value={{ toast, confirm, askNumber }}>
      {children}

      <div className="no-print pointer-events-none fixed bottom-4 left-1/2 z-[60] flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-4">
        {toasts.map(t => (
          <div
            key={t.id}
            className={[
              "pointer-events-auto flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-bold shadow-2xl",
              t.kind === "success" && "border-emerald-700 bg-emerald-950 text-emerald-200",
              t.kind === "error" && "border-red-700 bg-red-950 text-red-200",
              t.kind === "info" && "border-neutral-700 bg-neutral-900 text-neutral-100"
            ].filter(Boolean).join(" ")}
          >
            {t.kind === "error" ? <AlertTriangle size={18} className="shrink-0" /> : <CheckCircle2 size={18} className="shrink-0" />}
            <span className="flex-1">{t.message}</span>
            {t.action && (
              <button
                className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-black hover:bg-white/20"
                onClick={() => { t.action!.onClick(); setToasts(c => c.filter(x => x.id !== t.id)); }}
              >
                {t.action.label}
              </button>
            )}
            <button aria-label="Close" onClick={() => setToasts(c => c.filter(x => x.id !== t.id))}><X size={14} /></button>
          </div>
        ))}
      </div>

      {dialog?.type === "confirm" && (
        <ConfirmDialog
          options={dialog.options}
          onDone={v => { dialog.resolve(v); close(); }}
        />
      )}
      {dialog?.type === "number" && (
        <NumberDialog
          options={dialog.options}
          onDone={v => { dialog.resolve(v); close(); }}
        />
      )}
    </Ctx.Provider>
  );
}

function Shell({ children, onCancel }: { children: ReactNode; onCancel: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div className="no-print fixed inset-0 z-[70] grid place-items-center p-4">
      <button aria-label="Cancel" className="absolute inset-0 bg-black/75" onClick={onCancel} />
      <div className="relative w-full max-w-sm rounded-2xl border border-neutral-700 bg-neutral-950 p-5 text-neutral-100 shadow-2xl">{children}</div>
    </div>
  );
}

function ConfirmDialog({ options, onDone }: { options: ConfirmOptions; onDone: (v: boolean) => void }) {
  return (
    <Shell onCancel={() => onDone(false)}>
      <h2 className="text-lg font-black">{options.title}</h2>
      {options.message && <p className="mt-2 text-sm text-neutral-400">{options.message}</p>}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button className="h-12 rounded-xl bg-neutral-800 font-bold" onClick={() => onDone(false)}>Go back</button>
        <button
          autoFocus
          className={["h-12 rounded-xl font-black", options.danger ? "bg-red-600 text-white" : "bg-amber-500 text-white"].join(" ")}
          onClick={() => onDone(true)}
        >
          {options.confirmLabel ?? "Yes, continue"}
        </button>
      </div>
    </Shell>
  );
}

function NumberDialog({ options, onDone }: { options: NumberOptions; onDone: (v: number | null) => void }) {
  const [value, setValue] = useState("");
  const qty = Number(value);
  const tooMuch = options.max !== undefined && qty > options.max;
  const valid = qty > 0 && !tooMuch;

  function submit() {
    if (valid) onDone(qty);
  }

  return (
    <Shell onCancel={() => onDone(null)}>
      <h2 className="text-lg font-black">{options.title}</h2>
      {options.message && <p className="mt-1 text-sm text-neutral-400">{options.message}</p>}

      <div className="mt-4 flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3 focus-within:border-amber-500">
        <input
          autoFocus
          type="number"
          inputMode="decimal"
          min="0"
          value={value}
          onChange={e => setValue(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") submit(); }}
          placeholder="Quantity"
          className="h-14 w-full bg-transparent text-2xl font-black outline-none"
        />
        {options.unit && <span className="text-sm font-bold text-neutral-500">{options.unit}</span>}
      </div>

      {tooMuch && <p className="mt-2 text-xs text-red-400">Itna stock available nahi hai (max {options.max} {options.unit}).</p>}

      {options.quick && (
        <div className="mt-3 flex flex-wrap gap-2">
          {options.quick.map(q => (
            <button key={q} className="rounded-lg bg-neutral-800 px-3 py-2 text-sm font-bold hover:bg-neutral-700" onClick={() => setValue(String((Number(value) || 0) + q))}>
              +{q}
            </button>
          ))}
          {value && <button className="rounded-lg px-3 py-2 text-sm text-neutral-500" onClick={() => setValue("")}>Reset</button>}
        </div>
      )}

      <div className="mt-5 grid grid-cols-2 gap-2">
        <button className="h-12 rounded-xl bg-neutral-800 font-bold" onClick={() => onDone(null)}>Cancel</button>
        <button
          disabled={!valid}
          className={["h-12 rounded-xl font-black disabled:opacity-40", options.danger ? "bg-red-600 text-white" : "bg-emerald-600 text-white"].join(" ")}
          onClick={submit}
        >
          {options.confirmLabel ?? "Save"}
        </button>
      </div>
    </Shell>
  );
}
