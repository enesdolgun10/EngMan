"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null | undefined;

/**
 * Tarayıcıdaki Supabase istemcisi. Ortam değişkenleri yoksa null döner;
 * o zaman uygulama yalnızca misafir modunda (cihazda) çalışır.
 */
export function getSupabase(): SupabaseClient | null {
  if (typeof window === "undefined") return null;
  if (client !== undefined) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  client =
    url && key
      ? createClient(url, key, {
          auth: {
            storageKey: "engman-auth",
            persistSession: true,
            autoRefreshToken: true,
            // E-posta onayı / şifre sıfırlama bağlantısından dönünce oturumu adres çubuğundan alır
            detectSessionInUrl: true,
          },
        })
      : null;
  return client;
}
