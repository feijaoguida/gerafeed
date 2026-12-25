export interface Env {
  APP_URL: string;
  CRON_SECRET: string;
}

const worker = {
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runAutomationTick(env));
  },

  async fetch(request: Request): Promise<Response> {
    if (request.method === "GET") {
      return new Response(JSON.stringify({ ok: true, service: "gerafeed-cron-worker" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("Method Not Allowed", { status: 405 });
  },
};

async function runAutomationTick(env: Env): Promise<void> {
  if (!env.APP_URL || !env.CRON_SECRET) {
    console.error("[gerafeed-cron-worker] Missing APP_URL or CRON_SECRET");
    return;
  }

  const baseUrl = env.APP_URL.replace(/\/+$/, "");
  const endpoint = `${baseUrl}/api/cron/automation`;

  try {
    const res = await fetch(endpoint, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${env.CRON_SECRET}`,
        "User-Agent": "GeraFeed-Cloudflare-Cron/1.0",
      },
    });

    const summary = await res.text();
    if (!res.ok) {
      console.error(`[gerafeed-cron-worker] HTTP ${res.status}: ${summary.slice(0, 300)}`);
      return;
    }

    console.log(`[gerafeed-cron-worker] OK (${res.status}): ${summary.slice(0, 300)}`);
  } catch (err) {
    console.error("[gerafeed-cron-worker] Fetch error:", err instanceof Error ? err.message : String(err));
  }
}

export default worker;

