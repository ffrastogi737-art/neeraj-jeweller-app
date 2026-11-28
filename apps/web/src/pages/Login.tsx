import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../supabase";
import { friendlyAuthError, secondsUntilResend } from "../lib";

export default function Login() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (sentAt === null) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sentAt]);

  const wait = secondsUntilResend(sentAt, now);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    if (wait > 0) return;
    setBusy(true);
    setError("");
    // shouldCreateUser: false — the login screen can never create an account.
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false } });
    setBusy(false);
    if (error) return setError(friendlyAuthError(error));
    setSentAt(Date.now());
    setNow(Date.now());
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) setError(friendlyAuthError(error));
  }

  const input = "w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-lg";
  const button = "w-full rounded-lg bg-maroon px-4 py-3 text-lg font-semibold text-white disabled:opacity-50";

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4">
      <h1 className="text-center text-2xl font-bold text-maroon">Jewellers Dashboard</h1>

      {sentAt === null ? (
        <form onSubmit={sendCode} className="flex flex-col gap-3">
          <label htmlFor="email" className="font-medium">Email</label>
          <input id="email" type="email" autoComplete="email" required value={email}
                 onChange={(e) => setEmail(e.target.value)} className={input} />
          <button type="submit" disabled={busy} className={button}>{busy ? "Sending…" : "Send code"}</button>
        </form>
      ) : (
        <form onSubmit={verify} className="flex flex-col gap-3">
          <p>We emailed a code to <strong>{email}</strong>.</p>
          <label htmlFor="code" className="font-medium">Code</label>
          <input id="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" required
                 value={code} onChange={(e) => setCode(e.target.value)} className={input} />
          <button type="submit" disabled={busy} className={button}>{busy ? "Checking…" : "Sign in"}</button>
          <button type="button" onClick={() => sendCode()} disabled={busy || wait > 0}
                  className="py-2 text-maroon underline disabled:no-underline disabled:opacity-50">
            {wait > 0 ? `Resend code in ${wait}s` : "Resend code"}
          </button>
          <button type="button" onClick={() => { setSentAt(null); setCode(""); setError(""); }}
                  className="py-2 text-stone-600 underline">Use a different email</button>
        </form>
      )}

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    </main>
  );
}
