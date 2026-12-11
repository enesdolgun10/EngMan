"use client";

import { useEffect } from "react";
import { initAuth, useAuth } from "@/lib/auth";
import { useStore } from "@/lib/store";
import { hasPending, syncNow } from "@/lib/sync";

const PUSH_DELAY = 2500; // son değişiklikten sonra gönderme gecikmesi
const PULL_EVERY = 2 * 60_000; // açıkken başka cihazdan gelenleri kontrol aralığı
const FOCUS_MIN_GAP = 20_000;

/**
 * Oturumu başlatır ve senkronu zamanlar:
 *   giriş yapılınca · değişiklikten kısa süre sonra · sekmeye dönülünce ·
 *   internet geri gelince · açıkken birkaç dakikada bir.
 * Görsel bir şey çizmez.
 */
export function SyncProvider() {
  useEffect(() => {
    initAuth();

    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastRun = 0;
    const signedIn = () => useAuth.getState().status === "signedIn";
    const go = () => {
      if (!signedIn()) return;
      lastRun = Date.now();
      void syncNow();
    };

    const offAuth = useAuth.subscribe((s, prev) => {
      if (s.user?.id && s.user.id !== prev.user?.id) go();
    });
    const offStore = useStore.subscribe((s, prev) => {
      if (s.pending === prev.pending || !hasPending()) return;
      clearTimeout(timer);
      timer = setTimeout(go, PUSH_DELAY);
    });
    const onFocus = () => {
      if (document.visibilityState === "visible" && Date.now() - lastRun > FOCUS_MIN_GAP) go();
    };
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") go();
    }, PULL_EVERY);

    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", go);
    if (signedIn()) go();

    return () => {
      offAuth();
      offStore();
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", go);
    };
  }, []);

  return null;
}
