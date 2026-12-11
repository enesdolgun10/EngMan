"use client";

import type { AuthError } from "@supabase/supabase-js";
import { create } from "zustand";
import { getSupabase } from "./supabase";

export interface AuthUser {
  id: string;
  email: string | null;
}

interface AuthState {
  /** loading: henüz bilinmiyor · guest: giriş yok · signedIn · disabled: Supabase ayarlı değil */
  status: "loading" | "guest" | "signedIn" | "disabled";
  user: AuthUser | null;
  /** Şifre sıfırlama bağlantısıyla gelindi. */
  recovery: boolean;
}

export const useAuth = create<AuthState>(() => ({ status: "loading", user: null, recovery: false }));

let started = false;

/** Oturumu dinlemeye başlar (uygulama açılışında bir kez). */
export function initAuth() {
  if (started) return;
  started = true;
  const sb = getSupabase();
  if (!sb) {
    useAuth.setState({ status: "disabled", user: null });
    return;
  }
  sb.auth.onAuthStateChange((event, session) => {
    const u = session?.user;
    useAuth.setState({
      status: u ? "signedIn" : "guest",
      user: u ? { id: u.id, email: u.email ?? null } : null,
      ...(event === "PASSWORD_RECOVERY" ? { recovery: true } : {}),
    });
  });
}

/** Supabase hatalarını kullanıcıya gösterilecek Türkçe metne çevirir. */
export function authErrorText(e: AuthError | Error | null | undefined): string {
  if (!e) return "";
  const code = "code" in e ? (e as AuthError).code : undefined;
  const msg = e.message ?? "";
  switch (code) {
    case "invalid_credentials":
      return "E-posta veya şifre hatalı.";
    case "email_not_confirmed":
      return "E-postanı henüz onaylamadın. Gelen kutundaki bağlantıya tıkla.";
    case "user_already_exists":
    case "email_exists":
      return "Bu e-postayla zaten bir hesap var. Giriş yapmayı dene.";
    case "weak_password":
      return "Şifre çok zayıf. En az 6 karakter kullan.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.";
    case "email_address_invalid":
      return "Geçerli bir e-posta adresi gir.";
    case "same_password":
      return "Yeni şifre eskisiyle aynı olamaz.";
  }
  if (/fetch|network/i.test(msg)) return "Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.";
  if (/password/i.test(msg) && /6/.test(msg)) return "Şifre en az 6 karakter olmalı.";
  return msg || "Bir hata oluştu.";
}
