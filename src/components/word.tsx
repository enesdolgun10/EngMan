import { getCategory } from "@/core/data/categories";
import type { Word } from "@/core/types";
import { Mark, POS_LABEL } from "./ui";

/** Örnek cümlede hedef kelimeyi fosforluyla işaretler. */
export function Highlight({ text, word, draw }: { text: string; word: string; draw?: boolean }) {
  const stem = word.split(" ").length > 1 ? word : word.replace(/e$/, "");
  const re = new RegExp(`(\\b${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[a-z]*\\b)`, "i");
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <Mark key={i} draw={draw}>
            {p}
          </Mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

/** Sözlük maddesi gibi: tür (italik), seviye, alan. */
export function WordMeta({ word, showCategory = true }: { word: Word; showCategory?: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-muted">
      <i>{POS_LABEL[word.pos]}</i>
      <span className="font-semibold">{word.level}</span>
      {showCategory && <span>{getCategory(word.category).label}</span>}
    </span>
  );
}
