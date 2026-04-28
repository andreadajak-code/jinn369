import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { Loader2, Users, ShoppingCart, Package, Sparkles, Settings, BarChart3, Image as ImageIcon, Layout, DollarSign } from "lucide-react";
import Header from "@/components/layout/Header";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import AdminUsers from "@/components/admin/AdminUsers";
import AdminOrders from "@/components/admin/AdminOrders";
import AdminProducts from "@/components/admin/AdminProducts";
import AdminCredits from "@/components/admin/AdminCredits";
import AdminSettings from "@/components/admin/AdminSettings";
import AdminAnalytics from "@/components/admin/AdminAnalytics";
import AdminGenerations from "@/components/admin/AdminGenerations";
import AdminFrontend from "@/components/admin/AdminFrontend";
import AdminFinances from "@/components/admin/AdminFinances";
import PWAInstallPrompt from "@/components/admin/PWAInstallPrompt";

const TABS = [
  { value: "analytics", label: "Overview", icon: BarChart3 },
  { value: "finances", label: "Finances", icon: DollarSign },
  { value: "users", label: "Users", icon: Users },
  { value: "orders", label: "Orders", icon: ShoppingCart },
  { value: "products", label: "Products", icon: Package },
  { value: "generations", label: "Generations", icon: ImageIcon },
  { value: "frontend", label: "Front end", icon: Layout },
  { value: "credits", label: "Credits", icon: Sparkles },
  { value: "settings", label: "Settings", icon: Settings },
];

const Admin = () => {
  const { user, loading, isAdmin } = useAuth();
  const [tab, setTab] = useState("analytics");

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin" /></div>;
  }
  if (!user) return <Navigate to="/auth" replace state={{ from: "/admin" }} />;
  if (!isAdmin) return <Navigate to="/" replace />;

  return (
    <div className="min-h-screen relative overflow-x-hidden pb-[env(safe-area-inset-bottom)]">
      <Header />
      <PWAInstallPrompt />
      <main className="relative z-10 pt-24 sm:pt-28 pb-20">
        <div className="container mx-auto max-w-7xl px-4">
          <div className="mb-4 sm:mb-6">
            <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold text-gradient-violet">Admin Dashboard</h1>
            <p className="text-muted-foreground text-xs sm:text-sm">Manage your store, users, and credits</p>
          </div>
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          {/* Edge-to-edge scrollable tab strip on mobile */}
          <div className="overflow-x-auto no-scrollbar mb-4 sm:mb-6">
            <div className="container mx-auto max-w-7xl px-4">
              <TabsList className="bg-card/40 backdrop-blur-md border border-border/40 inline-flex w-auto sm:flex sm:flex-wrap h-auto p-1">
                {TABS.map(({ value, label, icon: Icon }) => (
                  <TabsTrigger key={value} value={value} className="shrink-0 whitespace-nowrap text-xs sm:text-sm gap-1.5 px-3">
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
          </div>

          <div className="container mx-auto max-w-7xl px-4">
            <TabsContent value="analytics"><AdminAnalytics /></TabsContent>
            <TabsContent value="finances"><AdminFinances /></TabsContent>
            <TabsContent value="users"><AdminUsers /></TabsContent>
            <TabsContent value="orders"><AdminOrders /></TabsContent>
            <TabsContent value="products"><AdminProducts /></TabsContent>
            <TabsContent value="generations"><AdminGenerations /></TabsContent>
            <TabsContent value="frontend"><AdminFrontend /></TabsContent>
            <TabsContent value="credits"><AdminCredits /></TabsContent>
            <TabsContent value="settings"><AdminSettings /></TabsContent>
          </div>
        </Tabs>
      </main>
    </div>
  );
};

export default Admin;
