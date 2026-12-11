"use client";

import clsx from "clsx";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/AppShell";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { authErrorText, useAuth } from "@/lib/auth";
import { useStore } from "@/lib/store";
import { getSupabase } from "@/lib/supabase";
import { syncNow } from "@/lib/sync";

type Mode = "login" | "signup" | "forgot";

const TITLES: Record<Mode, { title: string; sub: string; cta: string }> = {
  login: {
    title: "Tekrar hoş geldin",
    sub: "Giriş yap, kaldığın yerden devam et. İlerlemen tüm cihazlarında aynı.",
    cta: "Giriş yap",
  },
  signup: {
    title: "Hesap oluştur",
    sub: "İlerlemen buluta kaydedilir; telefonda, bilgisayarda aynı yerden devam edersin.",
    cta: "Hesap oluştur",
  },
  forgot: {
    title: "Şifreni sıfırla",
    sub: "E-posta adresini yaz, şifre yenileme bağlantısı gönderelim.",
    cta: "Bağlantı gönder",
  },
};

export default function LoginPage() {
  const router = useRouter();
  const status = useAuth((s) => s.status);
  const recovery = useAuth((s) => s.recovery);
  const hasLocalProfile = useStore((s) => !!s.profile && s.ownerId === null);

  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [entering, setEntering] = useState(false);

  // Giriş yapılınca (şifreyle ya da e-posta onay bağlantısıyla): veriyi eşitle, uygulamaya geç
  useEffect(() => {
    if (status !== "signedIn") return;
    if (recovery) {
      router.replace("/sifre-yenile");
      return;
    }
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- oturum açıldığında yükleniyor ekranına geç
    setEntering(true);
    syncNow()
      .catch(() => {})
      .finally(() => {
        if (!cancelled) router.replace(useStore.getState().profile ? "/bugun" : "/baslangic");
      });
    return () => {
      cancelled = true;
    };
  }, [status, recovery, router]);

  const switchMode = (m: Mode) => {
    setMode(m);
    setError("");
    setInfo("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    setError("");
    setInfo("");
    try {
      const mail = email.trim();
      if (mode === "login") {
        const { error } = await sb.auth.signInWithPassword({ email: mail, password });
        if (error) setError(authErrorText(error));
      } else if (mode === "signup") {
        if (password.length < 6) {
          setError("Şifre en az 6 karakter olmalı.");
          return;
        }
        const { data, error } = await sb.auth.signUp({
          email: mail,
          password,
          options: { emailRedirectTo: `${window.location.origin}/giris` },
        });
        if (error) setError(authErrorText(error));
        // E-posta onayı açıkken, kayıtlı bir adres için Supabase sahte bir kullanıcı döndürür (kimlik listesi boş)
        else if (data.user && data.user.identities?.length === 0)
          setError("Bu e-postayla zaten bir hesap var. Giriş yapmayı dene.");
        else if (!data.session)
          setInfo(`Onay e-postası gönderildi: ${mail}. Bağlantıya tıklayınca hesabın açılır ve buraya dönersin.`);
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(mail, {
          redirectTo: `${window.location.origin}/sifre-yenile`,
        });
        if (error) setError(authErrorText(error));
        else setInfo("Bu adrese kayıtlı bir hesap varsa şifre yenileme bağlantısı gönderildi.");
      }
    } catch (err) {
      setError(authErrorText(err as Error));
    } finally {
      setBusy(false);
    }
  };

  if (status === "loading" || entering) {
    return (
      <div className="grid min-h-dvh place-items-center text-muted">
        <span className="flex items-center gap-2">
          <Loader2 className="animate-spin" size={18} /> {entering ? "İlerlemen getiriliyor…" : "Yükleniyor…"}
        </span>
      </div>
    );
  }

  const t = TITLES[mode];

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 py-8">
      <Link href="/" className="self-start">
        <Logo />
      </Link>

      <div className="pop-in my-auto py-10" key={mode}>
        {status === "disabled" ? (
          <p className="rounded-lg border border-line bg-card p-4 text-muted">
            Hesap sistemi bu kurulumda ayarlı değil (Supabase ortam değişkenleri eksik). Uygulamayı misafir olarak
            kullanabilirsin.
          </p>
        ) : (
          <>
            {mode !== "forgot" && (
              <div className="mb-8 grid grid-cols-2 rounded-lg border border-line bg-card p-1">
                {(["login", "signup"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => switchMode(m)}
                    className={clsx(
                      "h-10 rounded-lg font-semibold transition",
                      mode === m ? "bg-accent text-white" : "text-muted hover:text-ink",
                    )}
                  >
                    {m === "login" ? "Giriş yap" : "Kayıt ol"}
                  </button>
                ))}
              </div>
            )}

            <h1 className="font-display text-3xl font-extrabold">{t.title}</h1>
            <p className="mt-2 text-muted">{t.sub}</p>

            {mode === "signup" && hasLocalProfile && (
              <p className="mt-4 rounded-lg bg-good-soft p-3 text-sm text-good">
                Bu cihazda misafir olarak yaptığın çalışma yeni hesabına aktarılacak.
              </p>
            )}

            <form onSubmit={submit} className="mt-8 space-y-3">
              <label className="block">
                <span className="text-sm font-semibold">E-posta</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ornek@mail.com"
                  className="mt-1 h-12 w-full rounded-lg border border-line bg-card px-4 outline-none focus:border-accent"
                />
              </label>

              {mode !== "forgot" && (
                // Label yalnızca "Şifre" yazısını sarar: içinde düğme olursa, label'a yapılan
                // dokunuş o düğmeyi ("Şifremi unuttum") tetikler.
                <div>
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="password" className="text-sm font-semibold">
                      Şifre
                    </label>
                    {mode === "login" && (
                      <button
                        type="button"
                        onClick={() => switchMode("forgot")}
                        className="py-1 text-sm font-medium text-muted hover:text-ink"
                      >
                        Şifremi unuttum
                      </button>
                    )}
                  </div>
                  <div className="relative mt-1">
                    <input
                      id="password"
                      type={show ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === "signup" ? "En az 6 karakter" : ""}
                      className="h-12 w-full rounded-lg border border-line bg-card px-4 pr-12 outline-none focus:border-accent"
                    />
                    <button
                      type="button"
                      onClick={() => setShow(!show)}
                      className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted hover:text-ink"
                      aria-label={show ? "Şifreyi gizle" : "Şifreyi göster"}
                      aria-pressed={show}
                    >
                      {show ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              )}

              {error && <p className="rounded-lg bg-bad-soft p-3 text-sm text-bad">{error}</p>}
              {info && <p className="rounded-lg bg-good-soft p-3 text-sm text-good">{info}</p>}

              <Button type="submit" size="lg" className="w-full" disabled={busy}>
                {busy && <Loader2 className="animate-spin" size={18} />} {t.cta}
              </Button>
            </form>

            {mode === "forgot" && (
              <button onClick={() => switchMode("login")} className="mt-4 text-sm font-semibold text-muted hover:text-ink">
                ← Girişe dön
              </button>
            )}
          </>
        )}
      </div>

      <p className="text-center text-sm text-muted">
        Hesap açmadan da kullanabilirsin:{" "}
        <Link href="/baslangic" className="font-semibold text-ink underline-offset-4 hover:underline">
          misafir olarak devam et
        </Link>
      </p>
    </div>
  );
}
