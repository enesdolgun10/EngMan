# EngMan

**Kendi alanında İngilizce.** Kelime havuzu senin işine ve ilgi alanlarına göre kurulur,
her gün kelime kelime sorulur, iyi bildiğin kelimeler giderek daha seyrek karşına çıkar.
Havuz sabit değildir: her gün her alana yeni kelimeler eklenir.

[engman-roan.vercel.app](https://engman-roan.vercel.app)

![EngMan ana sayfası: alan seçilen canlı örnek soru](docs/ana-sayfa.png)

<table>
  <tr>
    <td width="68%"><img src="docs/bugun.png" alt="Bugün ekranı: günün turu, günlük hedef, çalışma takvimi ve alanlardaki ilerleme"></td>
    <td width="32%"><img src="docs/calis-mobil.png" alt="Mobilde çalışma kartı: doğru cevap fosforluyla, yanlış seçim kırmızı kalemle işaretli"></td>
  </tr>
  <tr>
    <td>Bugün: günün turu, çalışma takvimi ve alan alan ilerleme (örnek verilerle).</td>
    <td>Çalışma kartı: doğrusu fosforlu, yanlışın üstü kırmızı kalemle çizili.</td>
  </tr>
</table>

## İçindekiler

- [Nasıl çalışır](#nasıl-çalışır)
- [Özellikler](#özellikler)
- [Kurulum](#kurulum)
- [Hesap ve bulut senkronu](#hesap-ve-bulut-senkronu)
- [Tasarım](#tasarım)
- [Proje yapısı](#proje-yapısı)

## Nasıl çalışır

### 1. Kelime havuzu: ilgi alanı + alan dışı

- En fazla 4 ilgi alanı seçilir (Yazılım, Finans, Sağlık, Hukuk ve 8 alan daha).
- Her gün `günlük yeni kelime` kadar kelime seçilir:
  - `ilgi alanı oranı` kadarı (varsayılan %70) seçilen alanlardan, alanlar arasında sırayla,
  - kalanı alan dışından: genel İngilizce (2 kat ağırlıklı) ve seçilmemiş alanlar.
- Kullanıcının seviyesindeki kelimeler öne çıkar. Bir alt ve bir üst seviye daha az, uzak seviyeler çok az gelir.
- Her günün turu, zamanı gelen tekrarlar (dün yanlış bildiklerin dahil) ile yeni kelimelerden oluşur.
- Günün listesi gün boyunca sabit kalır. Tekrarlar birikirse yeni kelime sayısı kendiliğinden azalır.

#### Havuz her gün büyür

`.github/workflows/words.yml` her gün her alan için yeni kelimeler ekler, en az kelimesi olan alandan başlar:

1. Gemini, alanın o günkü alt konusundan (ör. Hukuk için sözleşmeler, ceza hukuku, iş hukuku) aday üretir.
2. Yerel kontroller biçimi, tekrarları ve kelimenin örnek cümlede geçtiğini denetler.
3. Üretimi yapandan farklı bir model çeviriyi, seviyeyi ve doğallığı denetler; hatalı adaylar elenir.
4. Testler geçerse kelimeler depoya eklenir ve site kendiliğinden güncellenir.

Uygulama yalnızca kullanıcının alanlarındaki kelimeleri indirir; havuz büyüdükçe açılış yavaşlamaz.

### 2. Doğru bilme skoru (0–100)

- Doğru cevap skoru artırır. Artış soru tipinin zorluğuna, cevap hızına ve mevcut skora bağlıdır.
- Aynı gün içinde tekrar doğru bilmek çok az puan verir: ezber değil, zamana yayılmış hatırlama ödüllenir.
- Yanlış cevap skoru `10 + skor × 0.3` kadar düşürür ve kelime ertesi gün yeniden sorulur.
- Küçük bir yazım hatası ("neredeyse") yarım puan sayılır.

### 3. Bildikçe daha seyrek sorulur

Bir sonraki sorulma aralığı doğrudan skordan hesaplanır: `0.8 × e^(skor / 25)` gün.

| Skor | Aralık | Durum |
| ---: | :----- | :---- |
| 0    | 1 gün   | Öğreniliyor |
| 25   | 2 gün   | Öğreniliyor |
| 50   | 6 gün   | Pekiştiriliyor |
| 75   | 16 gün  | Pekiştiriliyor |
| 85+  | 24+ gün | Öğrenildi |

### 4. Sorular seninle zorlaşır

| Skor  | Soru tipi |
| :---- | :-------- |
| 0–15  | İngilizce → Türkçe çoktan seçmeli |
| 15–35 | + Türkçe → İngilizce çoktan seçmeli |
| 35–55 | + Cümlede boşluk doldurma |
| 55–75 | + Yazarak hatırlama |
| 75+   | Yazma, dinleyip yazma |

Yanlış bilinen kelime aynı turda birkaç soru sonra, bir kademe kolay soruyla yeniden gelir.

## Özellikler

- Başlangıçta kısa seviye testi; bilinen kelimeler doğrudan yüksek skorla başlar
- "Zaten biliyorum", "Bir daha sorma", "Sıfırla", "Bugünkü listeye ekle"
- Telaffuz (tarayıcının sesiyle) ve klavye kısayolları (`1`–`4` şık seçer, `Enter` devam eder)
- Çalışma serisi, puan, 7 günlük tekrar tahmini, alanlara göre istatistik, en zor kelimeler
- Kayıt olmadan misafir olarak kullanım; hesapla telefon ve bilgisayar arasında senkron
- İnternetsiz çalışma, JSON yedeği indirme ve yükleme

## Kurulum

Node.js 22 gerekir.

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # öğrenme motoru testleri
```

Supabase ayarları olmadan uygulama yalnızca misafir modunda çalışır. Hesapları açmak için
[Supabase kurulumu](#supabase-kurulumu) adımları yeterli.

| Komut | Ne yapar |
| :---- | :------- |
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` | Üretim derlemesi |
| `npm test` | `src/core` testleri |
| `npm run lint` | ESLint |
| `npm run words:daily` | Bütün alanlara yeni kelime ekler (günlük işin yaptığı) |
| `npm run words -- --category law --target 300` | Tek bir alanı hedef sayıya tamamlar |
| `npm run keepalive` | Supabase projesine uyanık tutma isteği gönderir |

Kelime üretimi için `.env.local` dosyasında `GEMINI_API_KEY` gerekir. Günlük işin çalışması için
aynı anahtar GitHub deposunda **Settings → Secrets and variables → Actions** altında
`GEMINI_API_KEY` adıyla tanımlanmalıdır. Uygulamanın kendisi bu anahtarı kullanmaz.

## Hesap ve bulut senkronu

- Giriş yapmadan **misafir** olarak kullanılabilir; veriler tarayıcıda durur.
- E-posta ve şifreyle kayıt ve giriş, şifre sıfırlama (`/giris`, `/sifre-yenile`).
- Misafirken yapılan çalışma, giriş yapınca hesaba aktarılır.
- Her değişiklik önce tarayıcıya yazılır, birkaç saniye sonra arka planda buluta gönderilir.
  Sekmeye dönünce, internet gelince ve birkaç dakikada bir diğer cihazlardaki değişiklikler çekilir.
- Çakışmada **en yeni değişiklik kazanır**; bu kural hem uygulamada hem veritabanı
  tetikleyicisinde uygulanır. Her kullanıcı yalnızca kendi verisini görebilir (RLS).

### Supabase kurulumu

1. Supabase panelinde **SQL Editor**'de `supabase/schema.sql` dosyasının tamamını çalıştır.
2. **Authentication → URL Configuration**'da Site URL ve Redirect URLs'e uygulamanın adresini ekle
   (geliştirmede `http://localhost:3000`, yayında gerçek adres). E-posta onayı ve şifre
   sıfırlama bağlantıları buraya döner.
3. `.env.example` dosyasını `.env.local` olarak kopyalayıp `NEXT_PUBLIC_SUPABASE_URL` ve
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` değerlerini doldur.

### Projeyi uyanık tutmak

Ücretsiz Supabase projeleri bir süre istek almazsa duraklatılır. Bunu önlemek için şemadaki
`engman_ping()` fonksiyonu düzenli olarak çağrılır:

- Elle: `npm run keepalive`
- Otomatik: `.github/workflows/keepalive.yml` 3 günde bir çalışır. Depoda `SUPABASE_URL` ve
  `SUPABASE_ANON_KEY` adlı Actions secret'ları tanımlı olmalıdır.

## Tasarım

Arayüz bir çalışma defterinden yola çıkar: soğuk beyaz kâğıt, gece mavisi kapak, tükenmez mavisi, öğrenilen
kelimenin altında fosforlu iz, yanlışta kırmızı kalem.

| Renk | Değer | Kullanım |
| :--- | :---- | :------- |
| Kâğıt | `#EEF1F7` | Zemin |
| Gece | `#131B3A` | Öne çıkan yüzeyler |
| Mürekkep | `#18213F` | Metin |
| Tükenmez | `#2438B0` | Düğmeler, seçili durumlar |
| Fosforlu | `#F2EC3A` | Yalnızca kelimeler: hedef kelime, doğru cevap |
| Kırmızı kalem | `#D2352B` | Yanlış cevap |

Yazı tipi tek aile: [Mona Sans](https://github.com/github/mona-sans). Başlıklar ve kelimeler
aynı ailenin geniş kesimiyle yazılır. Renkler `src/app/globals.css` içindeki `@theme`
bloğunda, ortak bileşenler `src/components/ui.tsx` dosyasındadır.

## Proje yapısı

```
src/core/              React'ten bağımsız öğrenme motoru (mobil uygulamada aynen kullanılabilir)
  engine.ts            havuz seçimi, skor, aralık, soru üretimi, cevap kontrolü
  sync.ts              senkron birleştirme kuralları ve satır dönüşümleri
  data/words.ts        uygulamayla gelen kelimeler (12 alan + genel)
  data/extra/          her gün büyüyen kelimeler, alan başına bir dosya
  data/pool.ts         alanların ihtiyaç olunca yüklenmesi
  data/categories.ts   ilgi alanları
src/lib/
  pool.ts              kullanıcının alanlarını yükler
  store.ts             durum (tarayıcıda; değişenleri gönderilecek diye işaretler)
  sync.ts              Supabase ile çekme ve gönderme
  auth.ts              oturum durumu
src/components/        ortak arayüz bileşenleri
src/app/               sayfalar: giris, baslangic, bugun, calis, kelimeler, istatistik, ayarlar
supabase/schema.sql    tablolar, tetikleyiciler, RLS
scripts/words/         kelime üretimi ve denetimi
scripts/keepalive.mjs  uyanık tutma isteği
docs/                  README görselleri
```

### Elle kelime eklemek

`src/core/data/words.ts` içinde ilgili alana şu biçimde bir satır eklemek yeterli:

```
kelime|tür|seviye|türkçe|örnek cümle
```
