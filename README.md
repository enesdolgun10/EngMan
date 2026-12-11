# EngMan — Kendi alanında İngilizce

İlgi alanına göre kurulan bir kelime havuzu, her gün kelime kelime sorulan sorular ve
her kelime için bir "doğru bilme skoru" ile çalışan İngilizce kelime öğrenme uygulaması.

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # öğrenme motoru testleri
```

## Sistem nasıl çalışır?

### 1. Kelime havuzu (ilgi alanı + alan dışı)
- Kullanıcı en fazla 4 ilgi alanı seçer (Yazılım, Finans, Sağlık, Hukuk… 12 alan).
- Her gün `günlük yeni kelime` kadar kelime seçilir:
  - `ilgi alanı oranı` kadarı (varsayılan %70) seçilen alanlardan, alanlar arasında sırayla,
  - kalanı alan dışından: genel İngilizce (2 kat ağırlıklı) ve seçilmemiş alanlar.
- Kullanıcının seviyesindeki kelimeler öne çıkar; bir alt ve bir üst seviye daha az, uzak seviyeler çok az gelir.
- Bugünün listesi gün içinde sabittir. Tekrarlar birikirse yeni kelime sayısı otomatik azalır.

### 2. Doğru bilme skoru (0-100)
- Doğru cevap skoru artırır. Artış; soru tipinin zorluğuna, cevap hızına ve mevcut skora bağlıdır.
- Aynı gün içinde tekrar doğru bilmek çok az puan verir (ezber değil, zamana yayılmış hatırlama ödüllenir).
- Yanlış cevap skoru düşürür (`10 + skor × 0.3`) ve kelime ertesi gün tekrar sorulur.
- Yazım hatası küçükse ("neredeyse") yarım puan verilir.

### 3. Bildikçe daha az sorulur
Bir sonraki sorulma aralığı doğrudan skordan hesaplanır: `0.8 × e^(skor/25)` gün.

| Skor | ~Aralık |
| ---- | ------- |
| 0    | 1 gün   |
| 25   | 2 gün   |
| 50   | 6 gün   |
| 75   | 16 gün  |
| 85+  | 24+ gün ("Öğrenildi") |

### 4. Soru zorluğu skorla artar
| Skor  | Soru tipi |
| ----- | --------- |
| 0-15  | İngilizce → Türkçe çoktan seçmeli |
| 15-35 | + Türkçe → İngilizce çoktan seçmeli |
| 35-55 | + Cümlede boşluk doldurma |
| 55-75 | + Yazarak hatırlama |
| 75+   | Yazma, dinleyip yazma |

Yanlış bilinen kelime aynı turda birkaç soru sonra bir kademe kolay soruyla tekrar gelir.

### Diğer özellikler
- Başlangıçta kısa seviye testi (bilinen kelimeler doğrudan yüksek skorla başlar)
- "Zaten biliyorum", "Bir daha sorma", "Sıfırla", "Bugünkü listeye ekle"
- Telaffuz (tarayıcının sesiyle), klavye kısayolları (1-4, Enter)
- Seri (streak), XP, 7 günlük tekrar tahmini, alanlara göre istatistik, en zor kelimeler
- Yedeği indir/yükle (JSON)

## Hesap ve bulut senkronu (Supabase)
- Giriş yapmadan **misafir** olarak kullanılabilir; veriler tarayıcıda durur.
- E-posta + şifre ile kayıt/giriş, şifre sıfırlama (`/giris`, `/sifre-yenile`).
- Misafirken yapılan çalışma, giriş yapınca hesaba aktarılır.
- Her değişiklik önce tarayıcıya yazılır, birkaç saniye sonra arka planda buluta
  gönderilir; sekmeye dönünce / internet gelince / birkaç dakikada bir de diğer
  cihazlardaki değişiklikler çekilir. İnternetsiz de çalışır.
- Çakışmada **en yeni değişiklik kazanır** (hem uygulamada hem veritabanı
  tetikleyicisinde). Her kullanıcı yalnızca kendi verisini görebilir (RLS).

### Kurulum
1. Supabase panelinde **SQL Editor** → `supabase/schema.sql` dosyasının tamamını çalıştır.
2. **Authentication → URL Configuration**: Site URL ve Redirect URLs'e uygulamanın
   adresini ekle (geliştirmede `http://localhost:3000`, yayında gerçek alan adı).
   E-posta onayı ve şifre sıfırlama bağlantıları buraya döner.
3. `.env.local` içinde `NEXT_PUBLIC_SUPABASE_URL` ve `NEXT_PUBLIC_SUPABASE_ANON_KEY` olmalı.
   Bunlar yoksa uygulama yalnızca misafir modunda çalışır.

### Projeyi uyanık tutmak
Ücretsiz Supabase projeleri bir süre istek almazsa duraklatılır. Bunu önlemek için
`engman_ping()` fonksiyonu (şemada) düzenli çağrılır:
- Elle: `npm run keepalive`
- Otomatik: `.github/workflows/keepalive.yml` — proje GitHub'a yüklenince 3 günde bir
  çalışır. Depoda `SUPABASE_URL` ve `SUPABASE_ANON_KEY` adlı Actions secret'ları
  tanımlanmalı. (GitHub, 60 gün hiç commit almayan herkese açık depolarda zamanlanmış
  işleri durdurur; arada bir commit yeterli.)

## Klasör yapısı
```
src/core/            # React'ten bağımsız öğrenme motoru (mobilde aynen kullanılabilir)
  engine.ts          # havuz seçimi, skor, aralık, soru üretimi, cevap kontrolü
  data/words.ts      # kelime havuzu (~450 kelime, 12 alan + genel)
  data/categories.ts # ilgi alanları
  sync.ts            # senkron birleştirme kuralları + satır dönüşümleri
src/lib/store.ts     # durum (tarayıcıda; değişenleri "gönderilecek" diye işaretler)
src/lib/sync.ts      # Supabase ile çekme/gönderme
src/lib/auth.ts      # oturum durumu
supabase/schema.sql  # tablolar, tetikleyiciler, RLS
src/app/             # sayfalar: giris, baslangic, bugun, calis, kelimeler, istatistik, ayarlar
_eski/               # önceki projenin yerel arşivi (depoya dahil değil)
```

Kelime eklemek için `src/core/data/words.ts` içinde ilgili alana
`"kelime|tür|seviye|türkçe|örnek cümle"` biçiminde bir satır eklemek yeterli.
