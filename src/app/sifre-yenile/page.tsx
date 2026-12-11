"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";
import { authErrorText, useAuth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";

/** Şifre sıfırlama e-postasındaki bağlantı buraya gelir. */
export default function ResetPasswordPage() {
  const router = useRouter();
  const status = useAuth((s) => s.status);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    if (password.length < 6) {
      setError("Şifre en az 6 karakter olmalı.");
      return;
    }
    setBusy(true);
    setError("");
    const { error } = await sb.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setError(authErrorText(error));
      return;
    }
    useAuth.setState({ recovery: false });
    router.replace("/giris");
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 py-8">
      <Link href="/" className="font-display text-2xl font-semibold">
        Eng<span className="text-accent">Man</span>
      </Link>
      <div className="pop-in my-auto py-10">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Yeni şifre belirle</h1>
        {status === "loading" ? (
          <p className="mt-4 flex items-center gap-2 text-muted">
            <Loader2 className="animate-spin" size={18} /> Bağlantı kontrol ediliyor…
          </p>
        ) : status !== "signedIn" ? (
          <p className="mt-4 text-muted">
            Bu bağlantı geçersiz ya da süresi dolmuş.{" "}
            <Link href="/giris" className="font-semibold text-ink underline">
              Yeni bağlantı iste
            </Link>
          </p>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-3">
            <input
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="En az 6 karakter"
              className="h-12 w-full rounded-xl border border-line bg-card px-4 outline-none focus:border-ink"
            />
            {error && <p className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {busy && <Loader2 className="animate-spin" size={18} />} Şifreyi kaydet
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
