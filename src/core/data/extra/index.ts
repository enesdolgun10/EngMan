// Bu dosya scripts/words/generate.mjs tarafından yeniden yazılır; elle düzenleme.
// Yapay zekâyla üretilip kontrolden geçen ek kelimeler (alan başına bir JSON).
import software from "./software.json" with { type: "json" };

export const EXTRA: Record<string, string[]> = {
  software: software.rows,
};
