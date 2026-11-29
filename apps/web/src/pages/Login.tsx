import { useEffect, useState, type FormEvent } from "react";
import { linkError, supabase } from "../supabase";
import { friendlyAuthError, secondsUntilResend } from "../lib";
import { Brand } from "../components/Shell";

export default function Login() {
  const [email, setEmail] = useState("");
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(linkError ?? "");

  useEffect(() => {
    if (sentAt === null) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sentAt]);

  const wait = secondsUntilResend(sentAt, now);

  async function sendLink(e?: FormEvent) {
    e?.preventDefault();
    if (wait > 0) return;
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      // shouldCreateUser: false — the login screen can never create an account.
      // emailRedirectTo: the link returns to this app (it must be the Site URL or an allowed Redirect URL).
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (error) return setError(friendlyAuthError(error));
    setSentAt(Date.now());
    setNow(Date.now());
  }

  const input = "w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-lg";
  const button = "w-full rounded-lg bg-forest px-4 py-3 text-lg font-semibold text-white disabled:opacity-50";

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4">
      <div className="text-center">
        <h1><Brand size="text-[34px]" /></h1>
        <p className="mt-1 text-sm text-stone-500">Neeraj Jewellers · Radha Krishna Jewellers</p>
      </div>

      {sentAt === null ? (
        <form onSubmit={sendLink} className="flex flex-col gap-3">
          <label htmlFor="email" className="font-medium">Email</label>
          <input id="email" type="email" autoComplete="email" required value={email}
                 onChange={(e) => setEmail(e.target.value)} className={input} />
          <button type="submit" disabled={busy} className={button}>{busy ? "Sending…" : "Send login link"}</button>
        </form>
      ) : (
        <div className="flex flex-col gap-3">
          <p>We emailed a login link to <strong>{email}</strong>.</p>
          <p>Open that email <strong>on this phone</strong> and tap the link. It brings you back here, signed in.</p>
          <button type="button" onClick={() => sendLink()} disabled={busy || wait > 0}
                  className="py-2 text-forest underline disabled:no-underline disabled:opacity-50">
            {wait > 0 ? `Resend link in ${wait}s` : "Resend link"}
          </button>
          <button type="button" onClick={() => { setSentAt(null); setError(""); }}
                  className="py-2 text-stone-600 underline">Use a different email</button>
        </div>
      )}

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    </main>
  );
}
