// Cloudflare Worker: daily best-effort Supabase keep-alive.
// Deploy only after owner approval, by pasting into the Cloudflare dashboard.
// Settings (Worker -> Settings -> Variables and Secrets):
//   SUPABASE_URL       e.g. https://<project-ref>.supabase.co
//   SUPABASE_ANON_KEY  public anon/publishable key (encrypted secret) — never the service key
// Trigger: Cron "17 3 * * *" (03:17 UTC, about 08:47 IST).

export default {
  async scheduled(_event, env) {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/keepalive`, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    // Throwing marks the run as failed in the Worker's logs.
    if (!res.ok) throw new Error(`keepalive failed: HTTP ${res.status} ${await res.text()}`);
  },
};
