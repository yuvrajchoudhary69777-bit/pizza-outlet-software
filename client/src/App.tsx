import MenuEditor from "./screens/MenuEditor";
import { useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { FeedbackProvider } from "./components/Feedback";
import Sidebar from "./components/Sidebar";
import StatusBar from "./components/StatusBar";
import { OutletProvider, useOutlet } from "./lib/outlet";
import OutletSetup from "./screens/OutletSetup";
import POSBilling from "./screens/POSBilling";
import Settings from "./screens/Settings";
import Orders from "./screens/Orders";
import RecipeBuilder from "./screens/RecipeBuilder";
import Inventory from "./screens/Inventory";
import Reports from "./screens/Reports";
import Staff from "./screens/Staff";
import DayClose from "./screens/DayClose";
import DayBanner from "./components/DayBanner";
import Login from "./screens/Login";
import OwnerSetup from "./screens/OwnerSetup";
import Guard from "./components/Guard";
import { AuthProvider, useAuth } from "./lib/auth";

function Shell() {
  const [open, setOpen] = useState(false);
  const { state, loading } = useOutlet();
  const auth = useAuth();

  // Server just started / not reachable yet: show the normal frame so the red help strip can appear.
  if (!loading && state && !state.configured) return <OutletSetup />;

  if (auth.loading && state) return <div className="grid h-screen place-items-center bg-neutral-950 text-neutral-500">Load ho raha hai...</div>;

  // Shop is set up: now the staff login (first time ever: make the owner's account).
  if (state && !auth.loading) {
    if (!auth.hasStaff) return <OwnerSetup />;
    if (!auth.me) return <Login />;
  }

  return (
    <div className="flex h-screen bg-neutral-950 text-neutral-100">
      <Sidebar open={open} onClose={() => setOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <StatusBar onMenu={() => setOpen(true)} />
        <DayBanner />
        <main className="min-h-0 flex-1 overflow-hidden">
          <Routes>
            <Route path="/" element={<POSBilling />} />
            <Route path="/orders" element={<Orders />} />
            <Route path="/dayclose" element={<DayClose />} />
            <Route path="/menu" element={<Guard perm="menu_edit"><MenuEditor /></Guard>} />
            <Route path="/recipes" element={<Guard perm="recipes"><RecipeBuilder /></Guard>} />
            <Route path="/inventory" element={<Guard perm="stock_edit"><Inventory /></Guard>} />
            <Route path="/reports" element={<Guard perm="reports"><Reports /></Guard>} />
            <Route path="/staff" element={<Guard perm="staff"><Staff /></Guard>} />
            <Route path="/settings" element={<Guard perm="settings"><Settings /></Guard>} />
            <Route path="*" element={<POSBilling />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <FeedbackProvider>
        <OutletProvider>
          <AuthProvider>
            <Shell />
          </AuthProvider>
        </OutletProvider>
      </FeedbackProvider>
    </BrowserRouter>
  );
}
