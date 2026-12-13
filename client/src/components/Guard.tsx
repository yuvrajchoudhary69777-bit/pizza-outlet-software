import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { useAuth } from "../lib/auth";
import type { Perm } from "../types";

// Shows a friendly "not for you" page if someone opens a screen their role does not allow.
export default function Guard({ perm, children }: { perm: Perm; children: ReactNode }) {
  const { can } = useAuth();
  if (can(perm)) return <>{children}</>;
  return (
    <div className="grid h-full place-items-center p-6 text-center">
      <div className="max-w-sm">
        <Lock size={40} className="mx-auto text-neutral-600" />
        <h1 className="mt-3 text-xl font-black">Ye screen aapke liye nahi hai</h1>
        <p className="mt-1 text-sm text-neutral-500">Iske liye Manager ya Malik chahiye. Billing aur Orders aap use kar sakte hain.</p>
      </div>
    </div>
  );
}
