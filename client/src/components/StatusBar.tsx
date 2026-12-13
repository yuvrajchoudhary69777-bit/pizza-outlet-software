import { Menu, RefreshCw, Wifi, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import type { SyncStatus } from "../types";

type Props = {
  onMenu: () => void;
};

const fallback: SyncStatus = {
  cloud_configured: false,
  online: false,
  pending: 0,
  failed: 0,
  last_cycle_at: null,
  interval_ms: 10000
};

export default function StatusBar({ onMenu }: Props) {
  const [status, setStatus] = useState<SyncStatus>(fallback);
  const [server, setServer] = useState(true);
  const [paper, setPaper] = useState<"80" | "58">(
    document.documentElement.dataset.paper === "58" ? "58" : "80"
  );

  async function load() {
    try {
      setStatus(await api.get<SyncStatus>("/sync/status"));
      setServer(true);
    } catch {
      setServer(false);
    }
  }

  useEffect(() => {
    void load();
    const id = window.setInterval(load, 5000);
    return () => window.clearInterval(id);
  }, []);

  async function syncNow() {
    try {
      setStatus(await api.post<SyncStatus>("/sync/now"));
      setServer(true);
    } catch {
      setServer(false);
    }
  }

  function changePaper(value: "80" | "58") {
    setPaper(value);
    localStorage.setItem("paper-width", value);
    document.documentElement.dataset.paper = value;
  }

  const online = server && status.cloud_configured && status.online;

  return (
    <>
    <header className="no-print flex min-h-14 items-center justify-between gap-2 bg-brand-red px-3 text-brand-cream shadow-md">
      <div className="flex items-center gap-2">
        <button className="rounded p-2 lg:hidden" onClick={onMenu}>
          <Menu size={20} />
        </button>

        <span className={[
          "flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold",
          online ? "bg-brand-olive text-white" : "bg-brand-gold text-brand-charcoal"
        ].join(" ")}>
          {online ? <Wifi size={14} /> : <WifiOff size={14} />}
          {!server ? "API offline" : online ? "Online · syncing" : "Offline mode"}
        </span>

        <span className="hidden text-xs text-brand-cream/90 sm:inline">
          Pending sync: {status.pending}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <div className="rounded-lg bg-black/15 p-1">
          {(["80", "58"] as const).map(w => (
            <button
              key={w}
              onClick={() => changePaper(w)}
              className={["rounded px-2 py-1 text-xs font-bold", paper === w ? "bg-brand-cream text-brand-charcoal" : "text-brand-cream/80"].join(" ")}
            >
              {w}mm
            </button>
          ))}
        </div>

        <button className="flex items-center gap-2 rounded-lg bg-brand-cream px-3 py-2 text-xs font-bold text-brand-charcoal hover:bg-white" onClick={() => void syncNow()}>
          <RefreshCw size={14} />
          Sync
        </button>
      </div>
    </header>
    {server && (status.website_problems?.length ?? 0) > 0 && (
      <div className="no-print border-b border-amber-700 bg-amber-950 px-4 py-2 text-sm font-bold text-amber-200">
        Website ka order counter tak nahi pahunch paya: {status.website_problems![0]}
        {status.website_problems!.length > 1 ? " (aur " + (status.website_problems!.length - 1) + " order)" : ""}
      </div>
    )}
    {server && status.cloud_needs_upgrade && (
      <div className="no-print border-b border-amber-700 bg-amber-950 px-4 py-1.5 text-xs font-bold text-amber-200">
        Head Office ko naya SQL chahiye (mirror.sql dobara chalayein) tab "kisne bill banaya" aur card ka hisaab wahan dikhega. Billing par koi asar nahi.
      </div>
    )}
    {!server && (
      <div className="no-print border-b border-red-900 bg-red-950 px-4 py-2 text-sm font-bold text-red-200">
        POS server band hai. "START-POS.bat" dobara chalayein (ya black window band ho gayi ho to wapas kholein), phir 10 second baad page refresh karein.
      </div>
    )}
    </>
  );
}
