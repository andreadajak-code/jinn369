import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { Loader2, Users, ShoppingCart, Package, Layers, Sparkles, Settings, BarChart3 } from "lucide-react";
import Header from "@/components/layout/Header";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import AdminUsers from "@/components/admin/AdminUsers";
import AdminOrders from "@/components/admin/AdminOrders";
import AdminProducts from "@/components/admin/AdminProducts";
import AdminCollections from "@/components/admin/AdminCollections";
import AdminCredits from "@/components/admin/AdminCredits";
import AdminSettings from "@/components/admin/AdminSettings";
import AdminAnalytics from "@/components/admin/AdminAnalytics";

const Admin = () => {
  const { user, loading, isAdmin } = useAuth();
  const [tab, setTab] = useState("analytics");

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin" /></div>;
  }
  if (!user) return <Navigate to="/auth" replace state={{ from: "/admin" }} />;
  if (!isAdmin) return <Navigate to="/" replace />;

  return (
    <div className="min-h-screen relative">
      <Header />
      <main className="relative z-10 pt-28 pb-20 px-4">
        <div className="container mx-auto max-w-7xl">
          <div className="mb-6">
            <h1 className="font-display text-3xl md:text-4xl font-bold text-gradient-violet">Admin Dashboard</h1>
            <p className="text-muted-foreground text-sm">Manage your store, users, and credits</p>
          </div>

          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="bg-card/40 backdrop-blur-md border border-border/40 mb-6 flex flex-wrap h-auto">
              <TabsTrigger value="analytics"><BarChart3 className="w-4 h-4 mr-2" />Overview</TabsTrigger>
              <TabsTrigger value="users"><Users className="w-4 h-4 mr-2" />Users</TabsTrigger>
              <TabsTrigger value="orders"><ShoppingCart className="w-4 h-4 mr-2" />Orders</TabsTrigger>
              <TabsTrigger value="products"><Package className="w-4 h-4 mr-2" />Products</TabsTrigger>
              <TabsTrigger value="collections"><Layers className="w-4 h-4 mr-2" />Collections</TabsTrigger>
              <TabsTrigger value="credits"><Sparkles className="w-4 h-4 mr-2" />Credits</TabsTrigger>
              <TabsTrigger value="settings"><Settings className="w-4 h-4 mr-2" />Settings</TabsTrigger>
            </TabsList>

            <TabsContent value="analytics"><AdminAnalytics /></TabsContent>
            <TabsContent value="users"><AdminUsers /></TabsContent>
            <TabsContent value="orders"><AdminOrders /></TabsContent>
            <TabsContent value="products"><AdminProducts /></TabsContent>
            <TabsContent value="collections"><AdminCollections /></TabsContent>
            <TabsContent value="credits"><AdminCredits /></TabsContent>
            <TabsContent value="settings"><AdminSettings /></TabsContent>
          </Tabs>
        </div>
      </main>
    </div>
  );
};

export default Admin;
