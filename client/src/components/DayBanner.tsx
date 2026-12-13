import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../api";
import type { DayClose } from "../types";

// A thin strip that reminds staff to count the cash in the morning and to close the day at night.
export default function DayBanner() {
  const [d, setD] = useState<DayClose | null>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    let live = true;
    const load = () => api.get<DayClose>("/dayclose/today").then(x => live && setD(x)).catch(() => {});
    void load();
    const id = window.setInterval(load, 60000);
    return () => { live = false; window.clearInterval(id); };
  }, [pathname]);

  if (!d || pathname === "/dayclose") return null;
  const time = (() => {
    const [h, m] = d.close_time.split(":").map(Number);
    return new Date(2000, 0, 1, h, m).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
  })();

  if (!d.opened && !d.closed) {
    return (
      <Link to="/dayclose" className="no-print block border-b border-amber-700 bg-amber-950 px-4 py-2 text-sm font-bold text-amber-200">
        Subah ka cash abhi nahi daala. Yahan dabakar din shuru karein →
      </Link>
    );
  }
  if (d.due && !d.closed) {
    return (
      <Link to="/dayclose" className="no-print block border-b border-red-700 bg-red-950 px-4 py-2 text-sm font-bold text-red-200">
        Din band karne ka samay ({time}) ho gaya. Cash gin kar Day Close karein →
      </Link>
    );
  }
  return null;
}
