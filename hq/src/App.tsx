import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import Dashboard from "./components/Dashboard";
import Login from "./components/Login";
import { demoMode, supabase } from "./lib/supabase";

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(demoMode ? null : undefined);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  if (demoMode) return <Dashboard demo email="demo" onLogout={() => undefined} />;
  if (session === undefined) return <div className="grid min-h-screen place-items-center text-neutral-500">Load ho raha hai...</div>;
  if (!session) return <Login />;

  return <Dashboard email={session.user.email || ""} onLogout={() => void supabase?.auth.signOut()} />;
}
