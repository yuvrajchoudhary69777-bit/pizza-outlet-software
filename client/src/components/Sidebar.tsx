import { BarChart3, Boxes, ClipboardList, KeyRound, Lock, Pizza, UtensilsCrossed, Receipt, Settings, WalletCards, Users, X } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useOutlet } from "../lib/outlet";
import { roleName } from "../lib/roles";
import type { Perm } from "../types";
import { useFeedback } from "./Feedback";
import ChangePinDialog from "./ChangePinDialog";

type Props = {
  open: boolean;
  onClose: () => void;
};

const links: Array<{ to: string; label: string; hint: string; icon: typeof Pizza; end?: boolean; perm?: Perm }> = [
  { to: "/", label: "Billing", hint: "Naya bill banao", icon: Pizza, end: true },
  { to: "/orders", label: "Orders", hint: "Aaj ke bills, reprint, cancel", icon: Receipt },
  { to: "/dayclose", label: "Day Close", hint: "Subah ka cash, raat ka hisaab", icon: WalletCards },
  { to: "/menu", label: "Menu", hint: "Item aur price badlo", icon: UtensilsCrossed, perm: "menu_edit" },
  { to: "/recipes", label: "Recipes", hint: "Item mein kya-kya lagta hai", icon: ClipboardList, perm: "recipes" },
  { to: "/inventory", label: "Inventory", hint: "Stock, wastage, stock in", icon: Boxes, perm: "stock_edit" },
  { to: "/reports", label: "Reports", hint: "Aaj ki sale", icon: BarChart3, perm: "reports" },
  { to: "/staff", label: "Staff", hint: "Naam, PIN, kisne kya kiya", icon: Users, perm: "staff" },
  { to: "/settings", label: "Settings", hint: "Dukan, GST aur FSSAI", icon: Settings, perm: "settings" }
];

function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="mt-3 rounded-xl bg-black/15 p-3 text-brand-cream">
      <div className="text-2xl font-black">{now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })}</div>
      <div className="text-xs text-brand-cream/80">{now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" })}</div>
      <div className="mt-3 space-y-1 border-t border-white/20 pt-2 text-[11px] text-brand-cream/80">
        <div><kbd className="rounded bg-white/20 px-1.5 py-0.5 font-bold text-brand-cream">/</kbd> menu search</div>
        <div><kbd className="rounded bg-white/20 px-1.5 py-0.5 font-bold text-brand-cream">F9</kbd> bill confirm</div>
      </div>
    </div>
  );
}

export default function Sidebar({ open, onClose }: Props) {
  const { outlet } = useOutlet();
  const { me, can, logout } = useAuth();
  const { toast } = useFeedback();
  const [changePin, setChangePin] = useState(false);
  return (
    <>
      {open && (
        <button className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={onClose} />
      )}

      <aside className={[
        "fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-brand-red p-3 text-brand-cream shadow-lg transition-transform lg:static lg:translate-x-0",
        open ? "translate-x-0" : "-translate-x-full"
      ].join(" ")}>
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 px-1 py-2 font-black">
            <img src="/logo-badge.png" alt="Pizza Peddler" className="h-12 w-12 shrink-0 object-contain" />
            <span className="leading-tight">
              Pizza Peddler
              {outlet && <span className="block text-[11px] font-bold text-brand-gold">{outlet.name.replace(/^Pizza Peddler\s*-\s*/i, "")} · {outlet.code}</span>}
              <span className="block text-[10px] font-bold italic text-brand-cream/80">Share the Slice</span>
            </span>
          </div>
          <button className="rounded p-2 lg:hidden" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <nav className="space-y-1">
          {links.filter(link => !link.perm || can(link.perm)).map(link => {
            const Icon = link.icon;
            return (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                onClick={onClose}
                className={({ isActive }) =>
                  [
                    "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold",
                    isActive ? "bg-brand-gold text-brand-charcoal shadow-sm" : "text-brand-cream hover:bg-white/15"
                  ].join(" ")
                }
              >
                <Icon size={18} />
                <span className="leading-tight">
                  {link.label}
                  <span className="block text-[10px] font-medium opacity-60">{link.hint}</span>
                </span>
              </NavLink>
            );
          })}
        </nav>

        {me && (
          <div className="mt-auto rounded-xl bg-black/15 p-3 text-brand-cream">
            <div className="text-sm font-black">{me.name}</div>
            <div className="text-[11px] text-brand-cream/80">{roleName[me.role]}</div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button onClick={() => void logout()} className="flex items-center justify-center gap-1.5 rounded-lg bg-white/20 px-2 py-2 text-xs font-bold hover:bg-white/30"><Lock size={13} /> Lock</button>
              <button onClick={() => setChangePin(true)} className="flex items-center justify-center gap-1.5 rounded-lg bg-white/20 px-2 py-2 text-xs font-bold hover:bg-white/30"><KeyRound size={13} /> PIN badlo</button>
            </div>
          </div>
        )}
        <Clock />
        {changePin && <ChangePinDialog onClose={() => setChangePin(false)} onDone={() => { setChangePin(false); toast("Aapka PIN badal gaya."); }} />}
      </aside>
    </>
  );
}
