import { dueWords } from "@/core/engine";
import type { UserProfile, WordProgress } from "@/core/types";

/** Bugün çalışılacaklar: vadesi gelen tekrarlar + henüz tanışılmamış planlı yeni kelimeler. */
export function todayQueue(
  profile: UserProfile,
  progress: Record<string, WordProgress>,
  planIds: string[],
  now = Date.now(),
) {
  const reviewIds = dueWords(progress, now)
    .slice(0, profile.dailyReviewLimit)
    .map((p) => p.wordId);
  const newIds = planIds.filter((id) => !progress[id]);
  return { reviewIds, newIds };
}
