import { useState } from "react";
import { WEAK_PIN_MESSAGE, weakPin } from "../lib/roles";
import PinPad from "./PinPad";

// "Naya PIN daalein" then "Dobara daalein". Calls onDone(pin) only when both match and the PIN is not too easy.
export default function PinSetFlow({ onDone, label = "Naya 4 ank ka PIN daalein", busy, serverError }: {
  onDone: (pin: string) => void;
  label?: string;
  busy?: boolean;
  serverError?: string | null;
}) {
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function got(pin: string) {
    if (first === null) {
      if (weakPin(pin)) { setError(WEAK_PIN_MESSAGE); return; }
      setError(null);
      setFirst(pin);
      return;
    }
    if (pin !== first) {
      setFirst(null);
      setError("Dono PIN alag the. Dobara naye se daalein.");
      return;
    }
    onDone(pin);
  }

  return (
    <div>
      <div className="mb-2 text-center text-sm font-bold">{first === null ? label : "Wahi PIN dobara daalein"}</div>
      <PinPad onComplete={got} error={error || serverError} disabled={busy} />
    </div>
  );
}
