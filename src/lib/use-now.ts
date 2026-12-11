"use client";

import { useState } from "react";

/** Sayfa açıldığı andaki zaman (render sırasında sabit kalır). */
export function useNow(): number {
  const [now] = useState(() => Date.now());
  return now;
}
