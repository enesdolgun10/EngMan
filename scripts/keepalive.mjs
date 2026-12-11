// Supabase projesini uyanık tutmak için veritabanına küçük bir istek atar.
// Elle:  npm run keepalive   (değerleri .env.local'dan okur)
// CI:    SUPABASE_URL ve SUPABASE_ANON_KEY ortam değişkenleriyle çalışır.
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error("SUPABASE_URL / SUPABASE_ANON_KEY tanımlı değil.");
  process.exit(1);
}

// Not: fetch'ten sonra process.exit() Windows'ta Node'u çökertebiliyor; exitCode kullanılıyor.

const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/rpc/engman_ping`, {
  method: "POST",
  headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  body: "{}",
}).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));

const body = await res.text();
if (!res.ok) {
  const title = body.match(/<title>(.*?)<\/title>/i)?.[1];
  console.error(`Ping başarısız (HTTP ${res.status}): ${title ?? body.slice(0, 200)}`);
  if (res.status === 404) console.error("engman_ping fonksiyonu yok: supabase/schema.sql dosyasını SQL Editor'da çalıştır.");
  if (res.status === 526 || res.status === 540) console.error("Proje duraklatılmış görünüyor: Supabase panelinden 'Restore project' yap.");
  process.exitCode = 1;
} else {
  console.log(`Supabase uyanık. Sunucu saati: ${JSON.parse(body)}`);
}
