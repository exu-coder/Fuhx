import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setUser(s?.user ?? null); document.documentElement.classList.toggle("has-session", !!s); });
    supabase.auth.getUser().then(({ data }) => { setUser(data.user); setLoading(false); if (!data.user) document.documentElement.classList.remove("has-session"); });
    return () => data.subscription.unsubscribe();
  }, []);
  return { user, loading };
}

export function useProfile(userId?: string) {
  return useQuery({
    queryKey: ["profile", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", userId!).single();
      if (error) throw error;
      return data;
    },
  });
}

/** Single wallet source: the website profile balance. */
export function useWalletBalance(userId?: string) {
  const { data: profile, isFetching: pf } = useProfile(userId);
  const balance = Number(profile?.balance ?? 0);
  const bonus = Number((profile as { bonus_balance?: number } | undefined)?.bonus_balance ?? 0);
  return { balance, bonus, refreshing: pf };
}

export function useIsAdmin(userId?: string) {
  return useQuery({
    queryKey: ["is-admin", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId!).eq("role", "admin");
      return (data?.length ?? 0) > 0;
    },
  });
}

/** Server-confirmed recharge gate (paid once = unlocked for life) and baki flag. */
export function useAccessStatus(userId?: string) {
  return useQuery({
    queryKey: ["access-status", userId],
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async () => {
      const { getAccessStatus } = await import("@/lib/access.functions");
      return getAccessStatus();
    },
  });
}
