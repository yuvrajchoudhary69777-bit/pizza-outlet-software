import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { api, handlers, hasToken, setToken } from "../api";
import PinPad from "../components/PinPad";
import type { Perm, Policy, StaffTile } from "../types";
import { ROLE_PERMS } from "./roles";

type Value = {
  loading: boolean;
  hasStaff: boolean;
  staff: StaffTile[];
  me: StaffTile | null;
  policy: Policy;
  can: (perm: Perm) => boolean;
  login: (staffId: string, pin: string) => Promise<void>;
  logout: () => Promise<void>;
  completeLogin: (token: string, me: StaffTile, policy: Policy) => void;
  refresh: () => Promise<void>;
};

const Ctx = createContext<Value | null>(null);

type Approval = { reason: string; wrong: boolean; resolve: (pin: string | null) => void };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [reached, setReached] = useState(false); // has the server answered at least once?
  const [hasStaff, setHasStaff] = useState(true);
  const [staff, setStaff] = useState<StaffTile[]>([]);
  const [me, setMe] = useState<StaffTile | null>(null);
  const [policy, setPolicy] = useState<Policy>({ cashier_max_discount_pct: 10 });
  const [approval, setApproval] = useState<Approval | null>(null);

  const refresh = useCallback(async () => {
    try {
      const state = await api.get<{ has_staff: boolean; staff: StaffTile[] }>("/auth/state");
      setReached(true);
      setHasStaff(state.has_staff);
      setStaff(state.staff);
      if (hasToken()) {
        try {
          const mine = await api.get<{ me: StaffTile; policy: Policy }>("/auth/me");
          setMe(mine.me);
          setPolicy(mine.policy);
        } catch {
          setToken(null);
          setMe(null);
        }
      } else {
        setMe(null);
      }
    } catch {
      // server still starting: the status bar explains it; we try again below
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    // server still starting: keep asking every few seconds until it answers
    const id = window.setInterval(() => { if (!reached) void refresh(); }, 3000);
    return () => window.clearInterval(id);
  }, [refresh, reached]);

  useEffect(() => {
    handlers.onLoggedOut = () => { setToken(null); setMe(null); void refresh(); };
    handlers.askApproval = (reason, wrong) => new Promise<string | null>(resolve => setApproval({ reason, wrong, resolve }));
    return () => { handlers.onLoggedOut = undefined; handlers.askApproval = undefined; };
  }, [refresh]);

  const completeLogin = useCallback((token: string, who: StaffTile, pol: Policy) => {
    setToken(token);
    setMe(who);
    setPolicy(pol);
    setHasStaff(true);
  }, []);

  const login = useCallback(async (staffId: string, pin: string) => {
    const res = await api.post<{ token: string; me: StaffTile; policy: Policy }>("/auth/login", { staff_id: staffId, pin });
    completeLogin(res.token, res.me, res.policy);
  }, [completeLogin]);

  const logout = useCallback(async () => {
    try { await api.post("/auth/logout"); } catch { /* already logged out */ }
    setToken(null);
    setMe(null);
    await refresh();
  }, [refresh]);

  const value = useMemo<Value>(() => ({
    loading, hasStaff, staff, me, policy,
    can: perm => !!me && ROLE_PERMS[me.role].includes(perm),
    login, logout, completeLogin, refresh
  }), [loading, hasStaff, staff, me, policy, login, logout, completeLogin, refresh]);

  function answer(pin: string | null) {
    approval?.resolve(pin);
    setApproval(null);
  }

  return (
    <Ctx.Provider value={value}>
      {children}
      {approval && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-3xl border border-neutral-800 bg-neutral-950 p-6 shadow-2xl">
            <h2 className="text-center text-xl font-black">Manager ki PIN chahiye</h2>
            <p className="mt-1 text-center text-sm text-neutral-500">{approval.reason}</p>
            <div className="mt-4">
              <PinPad onComplete={pin => answer(pin)} error={approval.wrong ? "PIN galat tha, dobara daalein." : null} />
            </div>
            <button onClick={() => answer(null)} className="mt-2 h-12 w-full rounded-xl bg-neutral-900 font-bold text-neutral-300">Rehne do</button>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useAuth(): Value {
  const value = useContext(Ctx);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}
