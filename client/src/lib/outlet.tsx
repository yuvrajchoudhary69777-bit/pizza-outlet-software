import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { api } from "../api";
import type { Outlet, OutletState } from "../types";

type Value = {
  state: OutletState | null;
  outlet: Outlet | null;
  loading: boolean;
  reload: () => Promise<void>;
  save: (outlet: Outlet) => Promise<void>;
};

const Ctx = createContext<Value | null>(null);

export function OutletProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OutletState | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setState(await api.get<OutletState>("/outlet"));
    } catch {
      // Server not reachable: keep whatever we had. The status bar explains it to the user.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    // if the server was still starting, try again until we get an answer
    const id = window.setInterval(() => { if (!state) void reload(); }, 3000);
    return () => window.clearInterval(id);
  }, [reload, state]);

  const save = useCallback(async (outlet: Outlet) => {
    setState(await api.put<OutletState>("/outlet", outlet));
  }, []);

  return <Ctx.Provider value={{ state, outlet: state?.outlet ?? null, loading, reload, save }}>{children}</Ctx.Provider>;
}

export function useOutlet(): Value {
  const value = useContext(Ctx);
  if (!value) throw new Error("useOutlet must be used inside <OutletProvider>");
  return value;
}
