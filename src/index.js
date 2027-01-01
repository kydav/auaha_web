import { PMTiles } from "pmtiles";

const TILE_RE = /^\/tiles\/co\/(\d+)\/(\d+)\/(\d+)\.mvt$/;

function makeR2Source(bucket, key) {
  return {
    getKey: () => key,
    getBytes: async (offset, length) => {
      const obj = await bucket.get(key, { range: { offset, length } });
      if (!obj) throw new Error(`R2 object not found: ${key}`);
      return { data: await obj.arrayBuffer() };
    },
  };
}

// ── shoein.app response headers ─────────────────────────────────────────────
// The enforced policy only blocks framing, plugins and <base> tricks, so it
// can't break a script. The full policy is Report-Only: check the browser
// console for violations, then move it to Content-Security-Policy.
const SHOEIN_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Content-Security-Policy":
    "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
  "Content-Security-Policy-Report-Only":
    "default-src 'self'; script-src 'self' 'unsafe-inline' https://esm.sh; " +
    "style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
    "connect-src 'self' https://esm.sh https://*.heycatch.ai; " +
    "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
};

// Pages merged into another guide.
const SHOEIN_MOVED = new Map([
  ["/best-farrier-app-for-iphone", "/best-farrier-app/"],
  ["/best-farrier-app-for-solo-farriers", "/best-farrier-app/"],
]);

export default {
  async fetch(request, env) {
    const response = await handle(request, env);
    const { hostname, protocol } = new URL(request.url);
    if (hostname !== "shoein.app" && hostname !== "www.shoein.app") {
      return response;
    }
    const out = new Response(response.body, response);
    for (const [name, value] of Object.entries(SHOEIN_HEADERS)) {
      if (name === "Strict-Transport-Security" && protocol !== "https:") continue;
      out.headers.set(name, value);
    }
    return out;
  },
};

async function handle(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Max-Age": "86400",
        },
      });
    }

    const host = url.hostname;
    const path = url.pathname;

    // ── Canonical scheme ────────────────────────────────────────────────────
    // Send http → https once, so Search Console stops seeing an http twin of
    // every page. Guarded on the URL's own scheme, so it can never loop.
    // cf-visitor is a second opinion: if the edge says the visitor already came
    // in over https, never redirect, so a proxy quirk can't produce a loop.
    const visitorIsHttps = (request.headers.get("cf-visitor") || "").includes(
      '"scheme":"https"',
    );
    if (url.protocol === "http:" && !visitorIsHttps) {
      const httpsUrl = new URL(url);
      httpsUrl.protocol = "https:";
      return Response.redirect(httpsUrl.toString(), 301);
    }

    // ── Canonical host ──────────────────────────────────────────────────────
    // One copy of each page: www → the bare domain.
    if (host === "www.auaha.app") {
      const bareUrl = new URL(url);
      bareUrl.protocol = "https:";
      bareUrl.hostname = "auaha.app";
      return Response.redirect(bareUrl.toString(), 301);
    }

    // ── Shoein' brand domain ────────────────────────────────────────────────
    // shoein.app serves the /shoein/* pages at its root. Shared assets
    // (icons, badges, favicons — anything with a file extension) come from the
    // repo root as-is; sitemap.xml/robots.txt/llms.txt come from the /shoein/ tree.
    if (host === "shoein.app" || host === "www.shoein.app") {
      if (path === "/sitemap.xml" || path === "/robots.txt" || path === "/llms.txt") {
        const u = new URL(url);
        u.pathname = "/shoein" + path;
        return env.ASSETS.fetch(new Request(u, request));
      }
      // Default favicon/touch-icon requests → the Shoein'-branded versions.
      const favMap = {
        "/favicon.ico": "/icons/shoein-favicon.ico",
        "/apple-touch-icon.png": "/icons/shoein-apple-touch.png",
        "/apple-touch-icon-precomposed.png": "/icons/shoein-apple-touch.png",
      };
      if (favMap[path]) {
        const u = new URL(url);
        u.pathname = favMap[path];
        return env.ASSETS.fetch(new Request(u, request));
      }
      if (/\.[a-z0-9]+$/i.test(path)) {
        return env.ASSETS.fetch(request);
      }
      const moved = SHOEIN_MOVED.get(path.replace(/\/$/, ""));
      if (moved) {
        return Response.redirect("https://shoein.app" + moved + url.search, 301);
      }
      // HeyCatch short links: one-character paths (/x, /f, …) 302 to the
      // home page with UTM tags, keeping any query string. shoein.app has no
      // real one-character routes.
      const short = path.match(/^\/([a-z0-9])\/?$/);
      if (short) {
        const c = short[1];
        const platforms = {
          x: "x", f: "facebook", i: "instagram", r: "reddit", l: "linkedin",
          t: "tiktok", y: "youtube", h: "threads", p: "pinterest",
        };
        const dest = new URL("/", url);
        for (const [k, v] of url.searchParams) dest.searchParams.append(k, v);
        if (platforms[c]) dest.searchParams.set("utm_source", platforms[c]);
        dest.searchParams.set("utm_campaign", "heycatch");
        dest.searchParams.set("utm_content", c);
        return Response.redirect(dest.toString(), 302);
      }
      // Enforce a trailing slash on page paths first, so Cloudflare's directory
      // redirect never fires on the internal /shoein/ path and leaks it.
      if (path !== "/" && !path.endsWith("/")) {
        const slashUrl = new URL(url);
        slashUrl.pathname = path + "/";
        return Response.redirect(slashUrl.toString(), 301);
      }
      const u = new URL(url);
      u.pathname = path === "/" ? "/shoein/" : "/shoein" + path;
      return env.ASSETS.fetch(new Request(u, request));
    }

    // Old auaha.app/shoein/* → 301 to the new shoein.app home.
    if (
      (host === "auaha.app" || host === "www.auaha.app") &&
      (path === "/shoein" || path.startsWith("/shoein/"))
    ) {
      let rest = path.replace(/^\/shoein/, "") || "/";
      // Normalize to a trailing slash for page paths (avoids a second hop).
      if (rest !== "/" && !rest.endsWith("/") && !/\.[a-z0-9]+$/i.test(rest)) {
        rest += "/";
      }
      return Response.redirect("https://shoein.app" + rest + url.search, 301);
    }

    // Legacy root-level legal pages (Contact Photos' original store links).
    // These were meta-refresh stubs; a 301 consolidates them properly.
    const LEGACY_LEGAL = new Map([
      ["/privacy", "/contactphotos/privacy/"],
      ["/terms", "/contactphotos/terms/"],
    ]);
    const legacyTarget = LEGACY_LEGAL.get(path.replace(/\/$/, ""));
    if (legacyTarget) {
      return Response.redirect(
        "https://auaha.app" + legacyTarget + url.search,
        301,
      );
    }

    // ── Anonymous event collection for the /layoff/ cluster ─────────────────
    // Counters only: which event, an in-tab session id, a few numbers, and the
    // path. Never any of what someone wrote — that stays in their browser. No
    // cookies and no cross-session identifier, so there is nothing to consent
    // to. Degrades to a silent 204 when the D1 binding isn't configured, so the
    // site keeps working before the database exists.
    if (path === "/api/e" && request.method === "POST") {
      try {
        const body = await request.json();
        if (env.EVENTS) {
          const p = body.p || {};
          await env.EVENTS.prepare(
            `INSERT INTO events (event, session, path, referrer, words, seconds, rating, values_count, country, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
          )
            .bind(
              String(body.e || "").slice(0, 40),
              String(body.s || "").slice(0, 40),
              String(body.path || "").slice(0, 200),
              String(body.ref || "").slice(0, 300),
              Number(p.words) || null,
              Number(p.seconds) || null,
              Number(p.rating) || null,
              Number(p.values) || null,
              request.headers.get("cf-ipcountry") || null,
            )
            .run();
        }
      } catch (err) {
        // Analytics must never break a page. Swallow and move on.
        console.error("event error:", err.message);
      }
      return new Response(null, { status: 204 });
    }

    // Optional two-week check-in address, given by someone who just finished.
    // The only personal data this cluster stores, and only on request.
    if (path === "/api/checkin" && request.method === "POST") {
      try {
        const { email } = await request.json();
        const clean = String(email || "").trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean) || clean.length > 200) {
          return new Response(JSON.stringify({ ok: false }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (env.EVENTS) {
          await env.EVENTS.prepare(
            `INSERT OR IGNORE INTO checkins (email, created_at) VALUES (?, datetime('now'))`,
          )
            .bind(clean)
            .run();
        }
      } catch (err) {
        console.error("checkin error:", err.message);
      }
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    const match = url.pathname.match(TILE_RE);
    if (match) {
      const z = parseInt(match[1], 10);
      const x = parseInt(match[2], 10);
      const y = parseInt(match[3], 10);

      try {
        const source = makeR2Source(env.TILES, "co_parcels.pmtiles");
        const pmtiles = new PMTiles(source);

        const tile = await pmtiles.getZxy(z, x, y);
        if (!tile || tile.data.byteLength === 0) {
          return new Response(null, {
            status: 204,
            headers: { "Access-Control-Allow-Origin": "*" },
          });
        }

        return new Response(tile.data, {
          headers: {
            "Content-Type": "application/vnd.mapbox-vector-tile",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=86400",
          },
        });
      } catch (err) {
        console.error(`Tile ${z}/${x}/${y} error:`, err.message);
        return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        });
      }
    }

    // Apple App Site Association — enables Password AutoFill for Threshold and Prior
    if (url.pathname === '/.well-known/apple-app-site-association') {
      const aasa = {
        webcredentials: {
          apps: [
            'GMAMAXJ88G.app.auaha.threshold',
            'GMAMAXJ88G.app.auaha.prior',
            'GMAMAXJ88G.app.auaha.functionalparenting',
          ],
        },
      };
      return new Response(JSON.stringify(aasa), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    // Android Digital Asset Links — enables Password AutoFill for Threshold and Prior
    // Replace the SHA256 placeholders with your release keystore fingerprints:
    //   keytool -list -v -keystore your.jks -alias your-alias | grep "SHA256:"
    if (url.pathname === '/.well-known/assetlinks.json') {
      const assetLinks = [
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: 'app.auaha.threshold',
            sha256_cert_fingerprints: [
              'REPLACE_WITH_THRESHOLD_RELEASE_KEYSTORE_SHA256',
            ],
          },
        },
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: 'app.auaha.prior',
            sha256_cert_fingerprints: [
              'REPLACE_WITH_PRIOR_RELEASE_KEYSTORE_SHA256',
            ],
          },
        },
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: 'app.auaha.functionalparenting',
            sha256_cert_fingerprints: [
              'E1:86:9C:1F:6F:07:F6:9B:67:41:45:40:F2:21:7A:E8:C3:D9:AD:94:CD:B6:D8:E6:42:02:9F:76:5C:FB:44:27',
            ],
          },
        },
      ];
      return new Response(JSON.stringify(assetLinks), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    // Enforce a trailing slash on page paths with our own 301. Cloudflare's
    // asset layer would do this with a 307, which Search Console reports as a
    // temporary "Page with redirect" and consolidates less cleanly.
    if (
      path !== "/" &&
      !path.endsWith("/") &&
      !path.startsWith("/.well-known/") &&
      !path.startsWith("/api/") &&
      !/\.[a-z0-9]+$/i.test(path)
    ) {
      const slashUrl = new URL(url);
      slashUrl.pathname = path + "/";
      return Response.redirect(slashUrl.toString(), 301);
    }

    return env.ASSETS.fetch(request);
}
