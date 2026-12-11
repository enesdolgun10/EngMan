import assert from "node:assert/strict";
import { test } from "node:test";
import { applyAnswer, newProgress } from "./engine.ts";
import {
  mergeDaily,
  mergeLogs,
  mergeProfile,
  mergeProgress,
  progressToRow,
  rowToProfile,
  rowToProgress,
  profileToRow,
  uuid,
} from "./sync.ts";
import type { ReviewLog, UserProfile } from "./types.ts";

const profile = (updatedAt: number, name = "A"): UserProfile => ({
  name,
  level: "B1",
  interests: ["software"],
  interestRatio: 0.7,
  dailyNewWords: 10,
  dailyReviewLimit: 60,
  createdAt: 1,
  updatedAt,
});

test("ilerleme satıra çevrilip geri alınınca aynı kalır", () => {
  const now = Date.UTC(2026, 0, 5);
  const p = { ...applyAnswer(newProgress("software:deploy", now), "mc_en_tr", "correct", 3000, now), updatedAt: now };
  assert.deepEqual(rowToProgress(progressToRow(p, "u1")), p);
  const s = { ...p, suspended: true, known: true };
  assert.deepEqual(rowToProgress(progressToRow(s, "u1")), s);
});

test("profil satıra çevrilip geri alınınca aynı kalır (real yuvarlaması dahil)", () => {
  const p = profile(5);
  const row = { ...profileToRow(p, "u1"), interest_ratio: 0.699999988079071 };
  assert.deepEqual(rowToProfile(row), p);
});

test("profil: daha yeni olan kazanır", () => {
  assert.equal(mergeProfile(profile(10, "yerel"), profile(5, "uzak"))?.name, "yerel");
  assert.equal(mergeProfile(profile(5, "yerel"), profile(10, "uzak"))?.name, "uzak");
  assert.equal(mergeProfile(null, profile(1, "uzak"))?.name, "uzak");
  assert.equal(mergeProfile(profile(1, "yerel"), null)?.name, "yerel");
});

test("kelime ilerlemesi: daha yeni olan kazanır, yerel yenisi korunur", () => {
  const a = { ...newProgress("x", 0), mastery: 50, updatedAt: 100 };
  const b = { ...newProgress("y", 0), mastery: 20, updatedAt: 100 };
  const local = { x: a, y: b };
  const { progress, changed } = mergeProgress(local, [
    { ...a, mastery: 10, updatedAt: 50 }, // eski: yok sayılır
    { ...b, mastery: 70, updatedAt: 200 }, // yeni: alınır
    { ...newProgress("z", 0), updatedAt: 1 }, // yerelde yok: alınır
  ]);
  assert.equal(changed, 2);
  assert.equal(progress.x.mastery, 50);
  assert.equal(progress.y.mastery, 70);
  assert.ok(progress.z);
  // değişiklik yoksa aynı nesne döner (gereksiz yeniden çizim olmasın)
  assert.equal(mergeProgress(local, []).progress, local);
});

test("günlük sayaçlar alan alan büyük olanı alır", () => {
  const merged = mergeDaily(
    { "2026-01-01": { date: "2026-01-01", answered: 10, correct: 2, newWords: 5, xp: 40 } },
    [
      { date: "2026-01-01", answered: 4, correct: 4, newWords: 5, xp: 90 },
      { date: "2026-01-02", answered: 1, correct: 1, newWords: 0, xp: 3 },
    ],
  );
  assert.deepEqual(merged["2026-01-01"], { date: "2026-01-01", answered: 10, correct: 4, newWords: 5, xp: 90 });
  assert.equal(merged["2026-01-02"].xp, 3);
});

test("cevap geçmişi id ile tekilleşir, sıralanır ve kırpılır", () => {
  const log = (id: string, at: number): ReviewLog => ({
    id, wordId: "w", at, type: "mc_en_tr", outcome: "correct", ms: 1000, masteryBefore: 0, masteryAfter: 10,
  });
  const merged = mergeLogs([log("a", 1), log("c", 3)], [log("b", 2), log("c", 3), log("d", 4)], 3);
  assert.deepEqual(merged.map((l) => l.id), ["b", "c", "d"]);
});

test("uuid biçimi doğru ve benzersiz", () => {
  const ids = new Set(Array.from({ length: 500 }, uuid));
  assert.equal(ids.size, 500);
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
