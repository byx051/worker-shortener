# worker-shortener

a tiny url shortener that runs on the cloudflare edge — workers + kv, no server, no database.

## routes
| method | path | what |
|---|---|---|
| `GET` | `/:slug` | redirects (302) and counts the click |
| `GET` | `/:slug+` | json stats — target, clicks, created, last click |
| `POST` | `/api/links` | create `{ "url": "...", "slug": "optional" }` |
| `DELETE` | `/api/links/:slug` | remove a link |

write routes need an `x-admin-key` header.

## deploy
```bash
npm install
npx wrangler kv namespace create LINKS   # paste the id into wrangler.toml
npx wrangler secret put ADMIN_KEY
npm run deploy
```

## example
```bash
curl -X POST https://your-worker.workers.dev/api/links \
  -H "x-admin-key: $ADMIN_KEY" \
  -d '{"url":"https://github.com/byx051","slug":"gh"}'

curl https://your-worker.workers.dev/gh+
```

## notes
- clicks are written with `ctx.waitUntil` so the redirect is never delayed
- random slugs skip look-alike characters (`0/o`, `1/l/i`)
