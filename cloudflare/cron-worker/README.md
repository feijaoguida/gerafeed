# GeraFeed — Cloudflare Workers Cron Trigger

Worker ultraleve para disparar a cada 5 minutos (`*/5 * * * *`) o endpoint protegido `/api/cron/automation` do GeraFeed hospedado na Vercel Hobby.

## Variáveis Necessárias
1. No projeto da **Vercel** (Settings → Environment Variables) e no seu `.env` local:
   - `CRON_SECRET`: segredo aleatório de 32+ bytes (ex.: `openssl rand -hex 32`).
2. No **Cloudflare Worker** (`gerafeed-cron-worker`):
   - Variável `APP_URL`: URL de produção (ex.: `https://gerafeed.vercel.app`).
   - Secret `CRON_SECRET`: **exatamente o mesmo valor** configurado na Vercel.

## Deploy via Wrangler CLI
```bash
cd cloudflare/cron-worker
npx wrangler login
npx wrangler secret put CRON_SECRET
npx wrangler deploy
```

## Teste Local (sem precisar do Worker)
Com `npm run dev` rodando em `http://localhost:3000`:
```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/automation
```

