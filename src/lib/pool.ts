"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { isPoolLoaded, loadPool, neededCategories, onPoolChange, poolVersion } from "@/core/data/pool";
import { useStore } from "./store";

/** Havuz büyüdüğünde bileşeni yeniden çizer; useMemo bağımlılığı olarak kullanılır. */
export function usePoolVersion() {
  return useSyncExternalStore(onPoolChange, poolVersion, () => 0);
}

/** Kullanıcının alanlarını yükler. İlk yükleme bitene kadar (en fazla 5 sn) false döner. */
export function useUserPool(hydrated: boolean): boolean {
  const profile = useStore((s) => s.profile);
  const progress = useStore((s) => s.progress);
  const [settled, setSettled] = useState(false);
  const key = useMemo(
    () => (hydrated && profile ? neededCategories(profile.interests, Object.keys(progress)).join() : ""),
    [hydrated, profile, progress],
  );

  useEffect(() => {
    if (!key) return;
    const run = () => loadPool(key.split(","));
    let alive = true;
    const done = () => alive && setSettled(true);
    const timer = setTimeout(done, 5000); // yavaş bağlantıda bekletme
    run().then(done);
    window.addEventListener("online", run);
    return () => {
      alive = false;
      clearTimeout(timer);
      window.removeEventListener("online", run);
    };
  }, [key]);

  return settled || (!!key && isPoolLoaded(key.split(",")));
}
