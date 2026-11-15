import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { Loader2, Users, ShoppingCart, Package, Sparkles, Settings, BarChart3, Image as ImageIcon, Layout, DollarSign, PlugZap, MoreHorizontal, Box } from "lucide-react";
import Header from "@/components/layout/Header";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import AdminUsers from "@/components/admin/AdminUsers";
import AdminOrders from "@/components/admin/AdminOrders";
import AdminProducts from "@/components/admin/AdminProducts";
import AdminCredits from "@/components/admin/AdminCredits";
import AdminSettings from "@/components/admin/AdminSettings";
import AdminAnalytics from "@/components/admin/AdminAnalytics";
import AdminGenerations from "@/components/admin/AdminGenerations";
import AdminFrontend from "@/components/admin/AdminFrontend";
import AdminFinances from "@/components/admin/AdminFinances";
import AdminModels from "@/components/admin/AdminModels";
import AdminPrintful from "@/components/admin/printful/AdminPrintful";
import PWAInstallPrompt from "@/components/admin/PWAInstallPrompt";

const SECTIONS = [
  { value: "analytics", label: "Overview", group: "Business", icon: BarChart3, el: <AdminAnalytics />, primary: true },
  { value: "orders", label: "Orders", group: "Business", icon: ShoppingCart, el: <AdminOrders />, primary: true },
  { value: "products", label: "Products", group: "Business", icon: Package, el: <AdminProducts />, primary: true },
  { value: "models", label: "3D Models", group: "Business", icon: Box, el: <AdminModels /> },
  { value: "finances", label: "Finances", group: "Business", icon: DollarSign, el: <AdminFinances /> },
  { value: "printful", label: "Printful", group: "Integrations", icon: PlugZap, el: <AdminPrintful />, primary: true },
  { value: "generations", label: "Designs", group: "AI Studio", icon: ImageIcon, el: <AdminGenerations /> },
  { value: "frontend", label: "Home showcase", group: "AI Studio", icon: Layout, el: <AdminFrontend /> },
  { value: "users", label: "Users", group: "Settings", icon: Users, el: <AdminUsers /> },
  { value: "credits", label: "Credits", group: "Settings", icon: Sparkles, el: <AdminCredits /> },
  { value: "settings", label: "Settings", group: "Settings", icon: Settings, el: <AdminSettings /> },
];
const GROUPS = ["Business", "Integrations", "AI Studio", "Settings"];

const Admin = () => {
  const { user, loading, isAdmin } = useAuth();
  const [tab, setTab] = useState("analytics");
  const [more, setMore] = useState(false);

  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin" /></div>;
  if (!user) return <Navigate to="/auth" replace state={{ from: "/admin" }} />;
  if (!isAdmin) return <Navigate to="/" replace />;

  const current = SECTIONS.find((s) => s.value === tab)!;
  const go = (v: string) => { setTab(v); setMore(false); window.scrollTo({ top: 0 }); };

  const NavList = () => (
    <nav className="space-y-5">
      {GROUPS.map((g) => (
        <div key={g}>
          <div className="px-3 mb-1 text-[0.65rem] uppercase tracking-wider text-muted-foreground">{g}</div>
          {SECTIONS.filter((s) => s.group === g).map(({ value, label, icon: Icon }) => (
            <button key={value} onClick={() => go(value)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition ${tab === value ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-card/60"}`}>
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen relative overflow-x-hidden">
      <Header />
      <PWAInstallPrompt />
      <main className="relative z-10 pt-24 sm:pt-28 pb-28 lg:pb-16">
        <div className="container mx-auto max-w-7xl px-4 lg:flex lg:gap-6">
          <aside className="hidden lg:block w-56 shrink-0">
            <div className="glass-card rounded-2xl p-3 sticky top-28"><NavList /></div>
          </aside>
          <section className="flex-1 min-w-0">
            <div className="mb-4 sm:mb-6">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">{current.group}</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-gradient-violet">{current.label}</h1>
            </div>
            {current.el}
          </section>
        </div>
      </main>

      {/* Mobile bottom navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-card/80 backdrop-blur-xl border-t border-border/40 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {SECTIONS.filter((s) => s.primary).map(({ value, label, icon: Icon }) => (
            <button key={value} onClick={() => go(value)}
              className={`flex flex-col items-center gap-1 py-2.5 text-[0.65rem] ${tab === value ? "text-primary" : "text-muted-foreground"}`}>
              <Icon className="w-5 h-5" /> {label}
            </button>
          ))}
          <button onClick={() => setMore(true)}
            className={`flex flex-col items-center gap-1 py-2.5 text-[0.65rem] ${!current.primary ? "text-primary" : "text-muted-foreground"}`}>
            <MoreHorizontal className="w-5 h-5" /> More
          </button>
        </div>
      </nav>
      <Sheet open={more} onOpenChange={setMore}>
        <SheetContent side="bottom" className="rounded-t-2xl max-h-[80vh] overflow-y-auto">
          <SheetHeader><SheetTitle>Dashboard</SheetTitle></SheetHeader>
          <div className="mt-4"><NavList /></div>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default Admin;
