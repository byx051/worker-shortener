/**
 * worker-shortener
 *   GET  /            tiny landing page
 *   GET  /:slug       302 → target, counts the click
 *   GET  /:slug+      stats for a link (json)
 *   POST /api/links   { url, slug? }  (needs x-admin-key)
 *   DELETE /api/links/:slug          (needs x-admin-key)
 */
const SLUG = /^[a-z0-9-]{2,32}$/i;
const json = (data, status = 200) =>
  new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json", "access-control-allow-origin": "*" },
  });

function randomSlug(n = 6) {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return [...bytes].map((b) => abc[b % abc.length]).join("");
}

function validUrl(u) {
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:";
  } catch {
    return false;
  }
}

async function createLink(req, env) {
  const { url, slug } = await req.json().catch(() => ({}));
  if (!validUrl(url)) return json({ error: "invalid url" }, 400);
  if (slug && !SLUG.test(slug)) return json({ error: "slug must be 2-32 chars a-z 0-9 -" }, 400);

  let s = slug || randomSlug();
  for (let i = 0; !slug && i < 5 && (await env.LINKS.get(s)); i++) s = randomSlug();
  if (await env.LINKS.get(s)) return json({ error: "slug taken" }, 409);

  const link = { url, created: Date.now(), clicks: 0 };
  await env.LINKS.put(s, JSON.stringify(link));
  return json({ slug: s, short: new URL(`/${s}`, req.url).href, ...link }, 201);
}

export default {
  async fetch(req, env, ctx) {
    const { pathname } = new URL(req.url);
    const authed = req.headers.get("x-admin-key") === env.ADMIN_KEY && !!env.ADMIN_KEY;

    if (pathname === "/") {
      return new Response("<pre>worker-shortener — POST /api/links to make one</pre>", {
        headers: { "content-type": "text/html" },
      });
    }

    if (pathname === "/api/links" && req.method === "POST") {
      return authed ? createLink(req, env) : json({ error: "unauthorized" }, 401);
    }

    if (pathname.startsWith("/api/links/") && req.method === "DELETE") {
      if (!authed) return json({ error: "unauthorized" }, 401);
      await env.LINKS.delete(pathname.split("/").pop());
      return json({ ok: true });
    }

    const stats = pathname.endsWith("+");
    const slug = pathname.slice(1).replace(/\+$/, "");
    if (!SLUG.test(slug)) return json({ error: "not found" }, 404);

    const raw = await env.LINKS.get(slug);
    if (!raw) return json({ error: "not found" }, 404);
    const link = JSON.parse(raw);

    if (stats) return json({ slug, ...link });

    // count the click without slowing the redirect down
    ctx.waitUntil(env.LINKS.put(slug, JSON.stringify({ ...link, clicks: link.clicks + 1, last: Date.now() })));
    return Response.redirect(link.url, 302);
  },
};
