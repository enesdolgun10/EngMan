"use client";

/**
 * Bulut senkronu (Supabase).
 *
 * Uygulama her şeyi önce tarayıcıya yazar (lib/store.ts) ve değişenleri
 * "pending" olarak işaretler. Bu modül:
 *   1. pull: sunucuda son senkrondan beri değişenleri alır, yerelle birleştirir
 *   2. push: bekleyen yerel değişiklikleri gönderir
 * Çakışmada en yeni değişiklik kazanır (hem burada hem sunucu tetikleyicisinde).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { create } from "zustand";
import {
  dailyToRow,
  logToRow,
  mergeDaily,
  mergeLogs,
  mergeProfile,
  mergeProgress,
  profileToRow,
  progressToRow,
  rowToDaily,
  rowToLog,
  rowToProfile,
  rowToProgress,
  type DailyRow,
  type LogRow,
  type ProfileRow,
  type ProgressRow,
} from "@/core/sync";
import { allPending, MAX_LOGS, useStore, type Cursors } from "./store";
import { getSupabase } from "./supabase";

interface SyncState {
  status: "idle" | "syncing" | "error" | "offline";
  lastSyncedAt: number | null;
  error: string | null;
}

export const useSync = create<SyncState>(() => ({ status: "idle", lastSyncedAt: null, error: null }));

const PAGE = 1000;
const CHUNK = 500;

let running: Promise<void> | null = null;
let again = false;

/** Senkronu başlatır; zaten çalışıyorsa bitince bir kez daha çalıştırır. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = run().finally(() => {
    running = null;
    if (again) {
      again = false;
      void syncNow();
    }
  });
  return running;
}

/** Gönderilmeyi bekleyen değişiklik var mı? */
export function hasPending(): boolean {
  const p = useStore.getState().pending;
  return p.profile || hasKeys(p.words) || hasKeys(p.days) || hasKeys(p.logs);
}

const hasKeys = (o: object) => {
  for (const _ in o) return true;
  return false;
};

async function currentUserId(sb: SupabaseClient): Promise<string | null> {
  const { data } = await sb.auth.getSession();
  return data.session?.user.id ?? null;
}

async function run() {
  const sb = getSupabase();
  if (!sb) return;
  const uid = await currentUserId(sb);
  if (!uid) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    useSync.setState({ status: "offline" });
    return;
  }
  useSync.setState({ status: "syncing", error: null });
  try {
    adopt(uid);
    await pull(sb);
    await push(sb, uid);
    useSync.setState({ status: "idle", lastSyncedAt: Date.now() });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
    console.warn("[sync]", msg);
    useSync.setState({ status: navigator.onLine ? "error" : "offline", error: msg });
  }
}

/** Bu cihazdaki veriyi giriş yapan hesaba bağlar. */
function adopt(uid: string) {
  const s = useStore.getState();
  if (s.ownerId === uid) return;
  if (s.ownerId === null) {
    // Misafirken yapılan çalışma bu hesaba aktarılır. Profil ayarları ise
    // hesapta zaten bir profil varsa ona yenik düşsün (updatedAt: 0).
    useStore.setState({
      ownerId: uid,
      profile: s.profile ? { ...s.profile, updatedAt: 0 } : null,
      pending: allPending(s),
      cursors: {},
    });
  } else {
    // Başka bir hesabın verisi: karışmasın diye temizle.
    s.resetAll();
    useStore.setState({ ownerId: uid });
  }
}

// ---------------------------------------------------------------------- pull

/** İmleçten biraz geriden başla: sırası karışık işlenen yazmalar kaçmasın (birleştirme tekrar güvenlidir). */
const since = (c?: string) => (c ? new Date(Date.parse(c) - 5000).toISOString() : null);
const maxStamp = (cur: string | undefined, rows: { server_updated_at?: string }[]) =>
  rows.reduce<string | undefined>((m, r) => {
    const v = r.server_updated_at;
    return v && (!m || Date.parse(v) > Date.parse(m)) ? v : m;
  }, cur);

async function fetchChanged<T extends { server_updated_at?: string }>(
  sb: SupabaseClient,
  table: string,
  cursor: string | undefined,
): Promise<T[]> {
  const out: T[] = [];
  const from = since(cursor);
  for (let offset = 0; ; offset += PAGE) {
    let q = sb.from(table).select("*").order("server_updated_at", { ascending: true }).range(offset, offset + PAGE - 1);
    if (from) q = q.gte("server_updated_at", from);
    const { data, error } = await q;
    if (error) throw error;
    out.push(...(data as T[]));
    if (!data || data.length < PAGE) return out;
  }
}

async function pull(sb: SupabaseClient) {
  const cursors = useStore.getState().cursors;

  const profileQ = sb.from("learner_profiles").select("*").maybeSingle();
  const wordsQ = fetchChanged<ProgressRow>(sb, "word_progress", cursors.words);
  const dailyQ = fetchChanged<DailyRow>(sb, "daily_stats", cursors.daily);
  const logsQ: Promise<LogRow[]> = cursors.logs
    ? fetchChanged<LogRow>(sb, "review_logs", cursors.logs)
    : (async () => {
        // İlk senkron: yalnızca son MAX_LOGS cevap yeterli
        const { data, error } = await sb.from("review_logs").select("*").order("at", { ascending: false }).limit(MAX_LOGS);
        if (error) throw error;
        return (data as LogRow[]) ?? [];
      })();

  const [profileRes, words, daily, logs] = await Promise.all([profileQ, wordsQ, dailyQ, logsQ]);
  if (profileRes.error) throw profileRes.error;
  const remoteProfile = profileRes.data ? rowToProfile(profileRes.data as ProfileRow) : null;

  // Birleştirmeyi en güncel yerel duruma uygula (bu sırada kullanıcı cevap vermiş olabilir)
  const s = useStore.getState();
  const profile = mergeProfile(s.profile, remoteProfile);
  const remoteProgress = words.map(rowToProgress);
  const { progress } = mergeProgress(s.progress, remoteProgress);

  // Sunucudaki hâli kazanan kayıtların yerel "gönderilecek" işareti kalkar
  const pending = { ...s.pending, words: { ...s.pending.words } };
  if (remoteProfile && profile === remoteProfile) pending.profile = false;
  for (const r of remoteProgress) if (progress[r.wordId] === r) delete pending.words[r.wordId];

  const nextCursors: Cursors = {
    profile: (profileRes.data as ProfileRow | null)?.server_updated_at ?? cursors.profile,
    words: maxStamp(cursors.words, words),
    daily: maxStamp(cursors.daily, daily),
    // İlk senkronda tarihe göre sıralı aldık; imleç yine de en yeni sunucu zamanı
    logs: maxStamp(cursors.logs, logs) ?? cursors.logs,
  };

  useStore.setState({
    profile,
    progress,
    daily: mergeDaily(s.daily, daily.map(rowToDaily)),
    logs: mergeLogs(s.logs, logs.map(rowToLog), MAX_LOGS),
    pending,
    cursors: nextCursors,
  });
}

// ---------------------------------------------------------------------- push

async function upsertChunks(
  sb: SupabaseClient,
  table: string,
  rows: object[],
  onConflict: string,
  ignoreDuplicates = false,
) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await sb.from(table).upsert(rows.slice(i, i + CHUNK), { onConflict, ignoreDuplicates });
    if (error) throw error;
  }
}

async function push(sb: SupabaseClient, uid: string) {
  const s = useStore.getState();
  const p = s.pending;

  const sentProfile = p.profile ? s.profile : null;
  const sentWords = Object.keys(p.words).flatMap((id) => (s.progress[id] ? [s.progress[id]] : []));
  const sentDays = Object.keys(p.days).flatMap((d) => (s.daily[d] ? [s.daily[d]] : []));
  const sentLogs = s.logs.filter((l) => l.id && p.logs[l.id]);

  if (sentProfile) {
    const { error } = await sb.from("learner_profiles").upsert(profileToRow(sentProfile, uid), { onConflict: "user_id" });
    if (error) throw error;
  }
  await upsertChunks(sb, "word_progress", sentWords.map((w) => progressToRow(w, uid)), "user_id,word_id");
  await upsertChunks(sb, "daily_stats", sentDays.map((d) => dailyToRow(d, uid)), "user_id,day");
  await upsertChunks(sb, "review_logs", sentLogs.map((l) => logToRow(l, uid)), "id", true);

  // Yalnızca gönderdiğimiz hâli hâlâ aynı olanların işaretini kaldır;
  // gönderim sırasında yeniden değişenler bir sonraki turda gider.
  const cur = useStore.getState();
  const words = { ...cur.pending.words };
  for (const id of Object.keys(p.words)) if (!cur.progress[id] || sentWords.includes(cur.progress[id])) delete words[id];
  const days = { ...cur.pending.days };
  for (const d of Object.keys(p.days)) if (!cur.daily[d] || sentDays.includes(cur.daily[d])) delete days[d];
  const logs = { ...cur.pending.logs };
  for (const id of Object.keys(p.logs)) delete logs[id];

  useStore.setState({
    pending: {
      profile: cur.pending.profile && !!cur.profile && !(sentProfile && cur.profile === sentProfile),
      words,
      days,
      logs,
    },
  });
  if (hasPending()) again = true;
}

// ----------------------------------------------------------- hesap işlemleri

/** Bekleyen değişiklikleri gönderip oturumu kapatır ve bu cihazdaki veriyi temizler. */
export async function signOut(): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  try {
    await syncNow();
  } catch {
    /* çevrimdışıysa yine de çık */
  }
  await sb.auth.signOut();
  useStore.getState().resetAll();
  useSync.setState({ status: "idle", lastSyncedAt: null, error: null });
}

/** Hesabın buluttaki tüm öğrenme verisini siler (hesabın kendisi kalır). */
export async function deleteCloudData(): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const uid = await currentUserId(sb);
  if (!uid) return;
  for (const t of ["review_logs", "daily_stats", "word_progress", "learner_profiles"]) {
    const { error } = await sb.from(t).delete().eq("user_id", uid);
    if (error) throw error;
  }
}
