import type { Category } from "../types.ts";

/**
 * Kullanıcının seçebileceği ilgi alanları.
 * "general" seçilemez: her zaman "alan dışı" havuzun parçasıdır.
 */
export const CATEGORIES: Category[] = [
  { id: "software", label: "Yazılım & Teknoloji", emoji: "💻", description: "Kod, ürün, altyapı, veri" },
  { id: "business", label: "İş & Yönetim", emoji: "💼", description: "Toplantı, proje, ekip yönetimi" },
  { id: "finance", label: "Finans & Ekonomi", emoji: "📈", description: "Bütçe, yatırım, muhasebe" },
  { id: "marketing", label: "Pazarlama & Satış", emoji: "📣", description: "Marka, müşteri, kampanya" },
  { id: "health", label: "Sağlık & Tıp", emoji: "🩺", description: "Hastane, tedavi, anatomi" },
  { id: "law", label: "Hukuk", emoji: "⚖️", description: "Sözleşme, dava, mevzuat" },
  { id: "engineering", label: "Mühendislik & Üretim", emoji: "🛠️", description: "Tasarım, üretim, kalite" },
  { id: "academic", label: "Akademi & Bilim", emoji: "🔬", description: "Araştırma, makale, deney" },
  { id: "travel", label: "Seyahat & Turizm", emoji: "✈️", description: "Havalimanı, otel, gezi" },
  { id: "sports", label: "Spor & Sağlıklı Yaşam", emoji: "🏃", description: "Antrenman, beslenme, maç" },
  { id: "design", label: "Sanat & Tasarım", emoji: "🎨", description: "Görsel tasarım, sanat, medya" },
  { id: "food", label: "Yemek & Mutfak", emoji: "🍳", description: "Tarif, restoran, mutfak" },
];

export const GENERAL_CATEGORY: Category = {
  id: "general",
  label: "Genel İngilizce",
  emoji: "🌍",
  description: "Her alanda işe yarayan temel kelimeler",
};

export const ALL_CATEGORIES: Category[] = [...CATEGORIES, GENERAL_CATEGORY];

export function getCategory(id: string): Category {
  return ALL_CATEGORIES.find((c) => c.id === id) ?? GENERAL_CATEGORY;
}
