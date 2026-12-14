import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPool, neededCategories, poolCount, POOL_TOTAL } from "./data/pool.ts";
import { EXTRA_LOADERS } from "./data/extra/index.ts";
import { WORDS, WORDS_BY_ID } from "./data/words.ts";
import {
  DAY, applyAnswer, buildQuestion, buildSession, checkTyped, intervalFromMastery,
  makeCloze, newProgress, pickNewWords, rng,
} from "./engine.ts";
import type { UserProfile, WordProgress } from "./types.ts";

// Ek kelimeler dahil bütün havuz denetlensin
assert.ok(await loadPool(Object.keys(EXTRA_LOADERS)));

const profile: UserProfile = {
  name: "T", level: "B1", interests: ["software", "finance"], interestRatio: 0.7,
  dailyNewWords: 10, dailyReviewLimit: 60, createdAt: 0,
};

test("ids are unique and every example contains its word (cloze possible)", () => {
  assert.equal(new Set(WORDS.map((w) => w.id)).size, WORDS.length);
  const missing = WORDS.filter((w) => !makeCloze(w)).map((w) => w.id);
  assert.deepEqual(missing, []);
});

test("pool counts match the loaded words", () => {
  assert.equal(WORDS.length, POOL_TOTAL);
  assert.equal(WORDS.filter((w) => w.category === "software").length, poolCount("software"));
});

test("every word row is complete", () => {
  for (const w of WORDS) assert.ok(w.word && w.pos && w.level && w.tr && w.example, w.id);
});

test("needed categories: interests, general and studied words", () => {
  assert.deepEqual(neededCategories(["law"], ["food:bill", "law:case"]), ["food", "general", "law"]);
});

test("a word studied in one field is not new again in another", () => {
  const twice = WORDS.find((w) => WORDS.some((x) => x.word === w.word && x.category !== w.category));
  if (!twice) return;
  const ids = pickNewWords(profile, { [twice.id]: newProgress(twice.id, 0) }, WORDS.length, "dup");
  assert.ok(!ids.some((id) => WORDS_BY_ID.get(id)!.word === twice.word));
});

test("pickNewWords respects interest ratio", () => {
  const ids = pickNewWords(profile, {}, 10, "seed");
  assert.equal(ids.length, 10);
  const inInterest = ids.filter((id) => profile.interests.includes(WORDS_BY_ID.get(id)!.category));
  assert.equal(inInterest.length, 7);
  assert.equal(new Set(ids).size, 10);
});

test("pickNewWords favours user level", () => {
  let near = 0, total = 0;
  for (let i = 0; i < 30; i++) {
    for (const id of pickNewWords(profile, {}, 10, "s" + i)) {
      const l = WORDS_BY_ID.get(id)!.level;
      total++; if (["A2", "B1", "B2"].includes(l)) near++;
    }
  }
  assert.ok(near / total > 0.85, `near ratio ${near / total}`);
});

test("higher mastery => longer interval (asked less often)", () => {
  assert.ok(intervalFromMastery(0) < intervalFromMastery(50));
  assert.ok(intervalFromMastery(50) < intervalFromMastery(90));
  assert.equal(Math.round(intervalFromMastery(0)), 1);
});

test("correct answers over days raise mastery, wrong lowers it", () => {
  let p: WordProgress = newProgress("software:deploy", 0);
  let now = 1_700_000_000_000;
  const seen: number[] = [];
  for (let i = 0; i < 8; i++) {
    p = applyAnswer(p, "cloze", "correct", 3000, now);
    seen.push(p.mastery);
    now = p.due + 10 * 3600_000;
  }
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] > seen[i - 1]);
  assert.ok(seen.at(-1)! > 80, `final ${seen.at(-1)}`);
  const before = p.mastery;
  p = applyAnswer(p, "type_en", "wrong", 3000, now);
  assert.ok(p.mastery < before);
  assert.equal(p.due - (now - (now % 1)), p.due - now); // sanity
  assert.ok(p.due - now <= DAY);
});

test("same-day cramming gives little gain", () => {
  const now = 1_700_000_000_000;
  let p = applyAnswer(newProgress("x", now), "mc_en_tr", "correct", 3000, now);
  const first = p.mastery;
  p = applyAnswer(p, "mc_en_tr", "correct", 3000, now + 60_000);
  assert.ok(p.mastery - first < first * 0.5);
});

test("session interleaves new words and their questions", () => {
  const s = buildSession(["a", "b", "c", "d"], ["n1", "n2"], rng(1));
  const learnIdx = s.findIndex((i) => i.kind === "learn" && i.wordId === "n1");
  const qIdx = s.findIndex((i) => i.kind === "question" && i.wordId === "n1");
  assert.ok(qIdx > learnIdx);
  assert.equal(s.length, 8);
});

test("multiple choice has 4 distinct options including answer", () => {
  for (const w of WORDS.slice(0, 80)) {
    const q = buildQuestion(w, "mc_en_tr", rng(w.id));
    assert.equal(new Set(q.options!.map((o) => o.toLowerCase())).size, 4);
    assert.ok(q.options!.includes(q.answer));
  }
});

test("typed answers tolerate small typos", () => {
  assert.equal(checkTyped("Deploy", "deploy"), "correct");
  assert.equal(checkTyped("vulnerabilty", "vulnerability"), "almost");
  assert.equal(checkTyped("cat", "car"), "wrong");
});

test("session never duplicates or drops items", () => {
  for (let k = 0; k < 200; k++) {
    const rand = rng(k);
    const reviews = Array.from({ length: Math.floor(rand() * 15) }, (_, i) => "r" + i);
    const news = Array.from({ length: Math.floor(rand() * 15) }, (_, i) => "n" + i);
    const s = buildSession(reviews, news, rand);
    assert.equal(s.length, reviews.length + news.length * 2);
    assert.equal(new Set(s.map((i) => i.kind + i.wordId)).size, s.length);
    for (const id of news) {
      const l = s.findIndex((i) => i.kind === "learn" && i.wordId === id);
      const q = s.findIndex((i) => i.kind === "question" && i.wordId === id);
      assert.ok(l < q);
    }
  }
});
