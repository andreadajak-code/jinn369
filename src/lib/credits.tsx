import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export const useCredits = () => {
  const { user } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) { setBalance(null); return; }
    setLoading(true);
    const { data } = await supabase
      .from("credit_balances")
      .select("balance")
      .eq("user_id", user.id)
      .maybeSingle();
    setBalance(data?.balance ?? 0);
    setLoading(false);
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  // Realtime subscription to balance changes
  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel(`balance-${user.id}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "credit_balances", filter: `user_id=eq.${user.id}` },
        (payload: any) => setBalance(payload.new?.balance ?? 0))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user]);

  return { balance, loading, refresh };
};

// Generate a stable browser fingerprint for guest tracking
export const getFingerprint = (): string => {
  let fp = localStorage.getItem("jinn_fp");
  if (!fp) {
    const seed = `${navigator.userAgent}|${screen.width}x${screen.height}|${navigator.language}|${new Date().getTimezoneOffset()}|${Math.random().toString(36).slice(2)}`;
    fp = btoa(seed).slice(0, 32);
    localStorage.setItem("jinn_fp", fp);
  }
  return fp;
};
