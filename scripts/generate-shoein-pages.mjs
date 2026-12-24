#!/usr/bin/env node
// Generates the Shoein' guides, the guides hub, the author page, the sitemap
// and robots.txt. Run:  npm run gen:shoein
//
// Each guide is one file in scripts/shoein-guides/<slug>.md: "key: value" lines,
// then ---, then the text. The first paragraph is the direct answer (40-60
// words). Structure is up to each guide: no fixed set of sections, no mandatory
// FAQ. Bump `modified:` (or add it) when the text really changes, because it
// feeds the visible date, the schema and the sitemap.
//
// Text markup: ## / ### headings, "- " and "1. " lists, | tables |, "> " callout,
// **bold**, *italic*, [text](url). [text](@key) uses SOURCES below.

import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const SITE = "https://shoein.app";
const DEFAULT_MODIFIED = "2026-12-24";

const SOURCES = {
  umn: "https://extension.umn.edu/horse-care-and-management/caring-your-horses-hooves",
  usu: "https://extension.usu.edu/equine/research/proper-basic-hoof-care.php",
  nmsu: "https://pubs.nmsu.edu/_b/B707/",
  msstate: "https://extension.msstate.edu/blogs/extension-for-real-life/why-do-horses-wear-shoes",
  plos: "https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0305031",
  lost: "https://mynewhorse.equusmagazine.com/2024/01/13/help-my-horse-lost-a-shoe/",
  loose: "https://equusmagazine.com/horse-care/loose-shoe-what-to-do",
  equusCred: "https://equusmagazine.com/horse-care/farriery-credentials-explained",
  onetCF: "https://www.onetonline.org/link/certinfo/9716-A",
  cornell: "https://www.vet.cornell.edu/education/visitor-professional-programs/farrier-program/programs",
  ukact: "https://www.legislation.gov.uk/ukpga/1975/35",
  afj26: "https://www.americanfarriers.com/articles/15536-what-farriers-are-charging-for-trimming-and-shoeing",
  afjtrim: "https://www.americanfarriers.com/articles/14992-trim-only-charges-outpacing-inflation",
  afjbiz: "https://www.americanfarriers.com/articles/15635-is-your-farrier-business-competitive",
  irsrate: "https://www.irs.gov/tax-professionals/standard-mileage-rates",
  tc510: "https://www.irs.gov/taxtopics/tc510",
  p463: "https://www.irs.gov/publications/p463",
  sba: "https://www.sba.gov/business-guide/launch-your-business/register-your-business",
  fiq: "https://www.farrieriq.com/",
  fiqprice: "https://www.farrieriq.com/pricing",
  fiqold: "https://farrieriq.com/farrier-software-pricing",
  fiqroute: "https://farrieriq.com/help/route-planning",
  hoofy: "https://hoofyapp.com/",
  equineops: "https://equineops.com/blog/equineops-launches-farrier-software",
  iforge: "https://www.farriersoftware.com/",
  gatepost: "https://getgatepost.com/farrier",
  appstore: "https://apps.apple.com/us/app/shoein/id6799500214",
  play: "https://play.google.com/store/apps/details?id=app.auaha.shoein",
};

const CLUSTERS = {
  business: { name: "Running a farrier business", blurb: "Prices, driving, scheduling, records and getting started." },
  hoof: { name: "Hoof care and shoeing", blurb: "For horse owners, and for anyone learning the trade." },
  apps: { name: "Farrier apps", blurb: "What to look for, what they cost, and how Shoein' compares." },
};

// Entities shared by every page. sameAs lists only profiles we actually own.
const ORG = {
  "@type": "Organization",
  "@id": `${SITE}/#organization`,
  name: "Shoein'",
  url: `${SITE}/`,
  logo: { "@type": "ImageObject", url: `${SITE}/icons/shoein-favicon-512.png`, width: 512, height: 512 },
  email: "hello@auaha.app",
  parentOrganization: { "@type": "Organization", name: "Auaha App Development LLC", url: "https://auaha.app/" },
  sameAs: [SOURCES.appstore, SOURCES.play, "https://www.facebook.com/profile.php?id=61593432870096", "https://auaha.app/"],
};
const AUTHOR = {
  "@type": "Person",
  "@id": `${SITE}/author/kyler-davis/#person`,
  name: "Kyler Davis",
  url: `${SITE}/author/kyler-davis/`,
  jobTitle: "Developer of Shoein'",
  worksFor: { "@id": `${SITE}/#organization` },
  sameAs: ["https://github.com/kydav"],
};

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const attr = (s) => esc(s).replace(/"/g, "&quot;");
const niceDate = (d) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric", month: "long", day: "numeric", timeZone: "UTC",
  });

const STYLE = `
    *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
    :root{--bg:#1a1613;--surface:#221c17;--card:#2a231c;--accent:#e08521;--accent2:#fbbf24;--text:#f7f4ef;--muted:#b9ab98;--border:#3a3129}
    html{scroll-behavior:smooth}
    body{font-family:'Segoe UI',system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--text);line-height:1.6}
    a{color:var(--accent)}
    nav{position:fixed;top:0;left:0;right:0;z-index:100;display:flex;justify-content:space-between;align-items:center;padding:1rem 2rem;background:rgba(26,22,19,.85);backdrop-filter:blur(12px);border-bottom:1px solid var(--border)}
    .logo{font-size:1.4rem;font-weight:700;letter-spacing:-.5px;color:var(--text);text-decoration:none}
    .logo span{color:var(--accent)}
    .nav-links{display:flex;align-items:center;gap:1.5rem;list-style:none}
    .nav-links a{color:var(--muted);text-decoration:none;font-size:.9rem;transition:color .2s}
    .nav-links a:hover{color:var(--accent)}
    .container{max-width:820px;margin:0 auto;padding:0 1.5rem}
    .breadcrumb{font-size:.82rem;color:var(--muted);padding-top:6.5rem}
    .breadcrumb a{color:var(--muted);text-decoration:none}
    .breadcrumb a:hover{color:var(--accent)}
    .hero{padding:1.5rem 0 2.5rem}
    .badge{display:inline-block;background:rgba(224,133,33,.12);color:var(--accent);border:1px solid rgba(224,133,33,.30);border-radius:99px;padding:.3rem 1rem;font-size:.82rem;font-weight:600;letter-spacing:.5px;text-transform:uppercase;margin-bottom:1.25rem}
    h1{font-size:clamp(2rem,5vw,3rem);font-weight:800;line-height:1.12;letter-spacing:-1px;margin-bottom:1.1rem}
    h1 span{background:linear-gradient(135deg,var(--accent2),var(--accent));-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text}
    .lede{font-size:1.12rem;color:var(--muted);margin-bottom:1.75rem}
    .hero-cta{display:inline-flex;align-items:center;gap:.6rem;background:var(--accent);color:#fff;padding:.7rem 1.3rem;border-radius:10px;font-weight:700;font-size:.95rem;text-decoration:none;transition:all .2s}
    .hero-cta:hover{background:#c9741a;transform:translateY(-1px)}
    section.block{padding:2.5rem 0;border-top:1px solid var(--border)}
    h2{font-size:clamp(1.5rem,3vw,2rem);font-weight:800;letter-spacing:-.5px;margin-bottom:1rem}
    p{color:var(--muted)}
    .block p+p{margin-top:1rem}
    ul.checks{list-style:none;margin-top:1rem}
    ul.checks li{position:relative;padding-left:1.9rem;margin-bottom:.85rem;color:var(--muted)}
    ul.checks li::before{content:'✓';position:absolute;left:0;top:0;color:var(--accent);font-weight:800}
    ul.checks li b{color:var(--text);font-weight:600}
    .faq-item{border:1px solid var(--border);border-radius:12px;padding:1.25rem 1.4rem;margin-bottom:1rem;background:var(--card)}
    .faq-item h3{margin-bottom:.5rem;font-size:1.05rem;font-weight:700}
    .faq-item p{font-size:.97rem}
    .cta{background:var(--card);border:1px solid var(--border);border-radius:20px;padding:2.5rem 2rem;text-align:center;margin:2.5rem 0;position:relative;overflow:hidden}
    .cta::before{content:'';position:absolute;width:400px;height:400px;border-radius:50%;background:radial-gradient(circle,rgba(224,133,33,.10) 0%,transparent 70%);top:50%;left:50%;transform:translate(-50%,-50%);pointer-events:none}
    .cta h2{margin-bottom:.6rem}
    .cta p{max-width:440px;margin:0 auto 1.5rem}
    .cta-btn{display:inline-flex;align-items:center;gap:.5rem;background:var(--accent);color:#fff;padding:.8rem 1.5rem;border-radius:10px;font-weight:700;text-decoration:none;transition:all .2s}
    .cta-btn:hover{background:#c9741a;transform:translateY(-2px)}
    .cta-note{font-size:.8rem;color:var(--muted);margin-top:1rem}
    .related{display:flex;flex-wrap:wrap;gap:.75rem;margin-top:1rem}
    .related a{display:inline-block;padding:.55rem 1.1rem;border:1px solid var(--border);border-radius:10px;color:var(--text);text-decoration:none;font-size:.92rem;font-weight:600;transition:all .2s;background:rgba(255,255,255,.03)}
    .related a:hover{border-color:var(--accent);color:var(--accent)}
    .disclaimer{font-size:.8rem;color:var(--muted);border-top:1px solid var(--border);padding:1.75rem 0;line-height:1.5}
    footer{border-top:1px solid var(--border);padding:2rem 1.5rem;text-align:center;color:var(--muted);font-size:.875rem}
    footer a{color:var(--accent);text-decoration:none}
    footer a:hover{text-decoration:underline}
    .table-wrap{overflow-x:auto;margin-top:1rem}
    table.compare{width:100%;border-collapse:collapse;font-size:.92rem;}
    table.compare.wide{min-width:560px}
    table.compare th,table.compare td{border:1px solid var(--border);padding:.7rem .9rem;text-align:left;vertical-align:top}
    table.compare thead th{background:rgba(224,133,33,.12);color:var(--text);font-weight:700}
    table.compare .rowhead{color:var(--text);font-weight:600;background:rgba(255,255,255,.02)}
    table.compare td{color:var(--muted)}

    .compare-note{margin-top:1rem;font-size:.82rem}
    .note{padding-bottom:2.5rem}
    .byline{font-size:.88rem;color:var(--muted);margin-bottom:1.25rem}
    .block h3{font-size:1.1rem;font-weight:700;margin:1.5rem 0 .5rem}
    .block p+ul,.block p+ol,.block ul+p,.block ol+p,.block .table-wrap+p,.block blockquote+p{margin-top:1rem}
    .block p b,.block li b{color:var(--text)}
    .block ul.plain,.block ol{padding-left:1.3rem;color:var(--muted)}
    .block ul.plain li,.block ol li{margin-bottom:.5rem}
    blockquote{border-left:3px solid var(--accent);background:var(--card);border-radius:0 10px 10px 0;padding:1rem 1.25rem;margin-top:1.25rem;color:var(--text)}
    .next{list-style:none}
    .next li{border-bottom:1px solid var(--border)}
    .next a{display:block;padding:.75rem 0;color:var(--text);text-decoration:none}
    .next a:hover{color:var(--accent)}
    @media(max-width:600px){.nav-links .wide{display:none}.nav-links{gap:.25rem}.nav-links a{display:block;padding:.7rem .6rem}nav{padding:.5rem 1.25rem}footer a{display:inline-block;padding:.45rem 0}}`;

// ── markup ──────────────────────────────────────────────────────────────────
function inline(text, slug) {
  return esc(text)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
      let url = href.replace(/&amp;/g, "&");
      if (url.startsWith("@")) {
        url = SOURCES[url.slice(1)];
        if (!url) throw new Error(`${slug}: unknown source ${href}`);
      }
      return `<a href="${attr(url)}">${label}</a>`;
    })
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|\s)\*([^*]+)\*(?=\s|$)/g, "$1<em>$2</em>")
    .replace(/hello@auaha\.app/g, '<a href="mailto:hello@auaha.app">hello@auaha.app</a>');
}

function render(md, slug) {
  const t = (x) => inline(x, slug);
  const lines = md.split("\n");
  const out = [];
  let open = false;
  for (let i = 0; i < lines.length; ) {
    const l = lines[i];
    const take = (re) => {
      const got = [];
      while (i < lines.length && re.test(lines[i])) got.push(lines[i++].replace(re, ""));
      return got;
    };
    if (!l.trim()) i++;
    else if (l.startsWith("## ")) {
      if (open) out.push("    </section>");
      out.push(`    <section class="block">\n      <h2>${t(l.slice(3))}</h2>`);
      open = true;
      i++;
    } else if (l.startsWith("### ")) {
      out.push(`      <h3>${t(l.slice(4))}</h3>`);
      i++;
    } else if (l.startsWith("- "))
      out.push(`      <ul class="plain">\n${take(/^- /).map((x) => `        <li>${t(x)}</li>`).join("\n")}\n      </ul>`);
    else if (/^\d+\. /.test(l))
      out.push(`      <ol>\n${take(/^\d+\. /).map((x) => `        <li>${t(x)}</li>`).join("\n")}\n      </ol>`);
    else if (l.startsWith("> "))
      out.push(`      <blockquote>${take(/^> /).map(t).join(" ")}</blockquote>`);
    else if (l.startsWith("|")) {
      const rows = take(/^\|/).map((r) => r.replace(/\|\s*$/, "").split("|").map((c) => t(c.trim())));
      const [head, ...body] = rows;
      out.push(
        `      <div class="table-wrap"><table class="compare${head.length > 3 ? " wide" : ""}">\n        <thead><tr>${head.map((c) => `<th>${c}</th>`).join("")}</tr></thead>\n        <tbody>\n` +
          body.map((r) => `          <tr><th class="rowhead">${r[0]}</th>${r.slice(1).map((c) => `<td>${c}</td>`).join("")}</tr>`).join("\n") +
          `\n        </tbody>\n      </table></div>`
      );
    } else out.push(`      <p>${t(lines[i++])}</p>`);
  }
  if (open) out.push("    </section>");
  // Text before the first heading gets its own block, without the top rule.
  const first = out.findIndex((x) => x.startsWith("    <section"));
  if (first > 0) {
    out.splice(first, 0, "    </div>");
    out.unshift('    <div class="note">');
  }
  return out.join("\n");
}

// ── load + check ────────────────────────────────────────────────────────────
const dir = resolve(__dirname, "shoein-guides");
const guides = readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((f) => {
  const slug = f.replace(/\.md$/, "");
  const [head, ...rest] = readFileSync(resolve(dir, f), "utf8").split("\n---\n");
  const g = { slug, modified: DEFAULT_MODIFIED };
  for (const l of head.split("\n")) g[l.slice(0, l.indexOf(":"))] = l.slice(l.indexOf(":") + 1).trim();
  const body = rest.join("\n---\n").trim();
  const cut = body.indexOf("\n");
  g.answer = body.slice(0, cut);
  g.body = body.slice(cut).trim();
  g.related = g.related.split(";").map((r) => r.trim().split("="));
  g.fullTitle = `${g.title} | Shoein'`;
  return g;
});
const bySlug = Object.fromEntries(guides.map((g) => [g.slug, g]));
const problems = [];
for (const g of guides) {
  const words = g.answer.split(/\s+/).length;
  if (g.fullTitle.length < 30 || g.fullTitle.length > 60) problems.push(`${g.slug}: title is ${g.fullTitle.length} characters (30-60)`);
  if (g.desc.length < 110 || g.desc.length > 160) problems.push(`${g.slug}: description is ${g.desc.length} characters (110-160)`);
  if (words < 40 || words > 62) problems.push(`${g.slug}: opening answer is ${words} words (40-60)`);
  for (const [s] of g.related) if (!bySlug[s]) problems.push(`${g.slug}: related guide "${s}" doesn't exist`);
  if (!guides.some((o) => o !== g && o.related.some(([s]) => s === g.slug))) problems.push(`${g.slug}: no other guide links to it`);
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

// ── page shell ──────────────────────────────────────────────────────────────
function shell({ url, title, desc, type = "article", graph, main }) {
  return `<!DOCTYPE html>
<html lang="en">

<head>
  <meta charset="UTF-8" />
  <link rel="icon" type="image/x-icon" href="/icons/shoein-favicon.ico" />
  <link rel="icon" type="image/png" sizes="32x32" href="/icons/shoein-favicon-32.png" />
  <link rel="icon" type="image/png" sizes="16x16" href="/icons/shoein-favicon-16.png" />
  <link rel="apple-touch-icon" sizes="180x180" href="/icons/shoein-apple-touch.png" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="apple-itunes-app" content="app-id=6799500214" />
  <meta name="description" content="${attr(desc)}" />
  <link rel="canonical" href="${url}" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
  <meta property="og:type" content="${type}" />
  <meta property="og:title" content="${attr(title)}" />
  <meta property="og:description" content="${attr(desc)}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:site_name" content="Shoein'" />
  <meta property="og:image" content="${SITE}/icons/shoein-shots/share.png" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${attr(title)}" />
  <meta name="twitter:description" content="${attr(desc)}" />
  <script type="application/ld+json">
${JSON.stringify({ "@context": "https://schema.org", "@graph": graph }, null, 2)}
  </script>
  <style>${STYLE}
  </style>
  <!-- HeyCatch analytics (pageviews and clicks are automatic) -->
  <script type="module">
    import { analytics } from 'https://esm.sh/@heycatch/sdk@0.8.5';
    analytics.init({
      projectKey: 'hck_pk_O7yKkKLI17VNKwlshCjbDQS013P7PgAP',
      site: 'landing',
      requestBatching: false,
      install: { framework: 'web', agent: 'claude-code' },
    });
  </script>
</head>

<body>

  <nav>
    <a href="/" class="logo">Shoein<span>'</span></a>
    <ul class="nav-links">
      <li><a href="/guides/">Guides</a></li>
      <li><a href="/pricing/">Pricing</a></li>
      <li class="wide"><a href="/support/">Support</a></li>
    </ul>
  </nav>

  <main class="container">
${main}
  </main>

  <footer>
    <p>
      &copy; 2026 Auaha App Development LLC &nbsp;·&nbsp;
      <a href="https://auaha.app/">Auaha.app</a> &nbsp;·&nbsp;
      <a href="/support/">Support</a> &nbsp;·&nbsp;
      <a href="https://www.facebook.com/profile.php?id=61593432870096">Facebook</a> &nbsp;·&nbsp;
      <a href="/privacy/">Privacy Policy</a> &nbsp;·&nbsp;
      <a href="/terms/">Terms of Service</a>
    </p>
  </footer>

</body>

</html>
`;
}

const crumbs = (items) => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })),
});

function guidePage(g) {
  const url = `${SITE}/${g.slug}/`;
  const graph = [
    {
      "@type": "Article",
      headline: g.title,
      description: g.desc,
      mainEntityOfPage: url,
      image: `${SITE}/icons/shoein-shots/share.png`,
      author: { "@id": AUTHOR["@id"] },
      publisher: { "@id": ORG["@id"] },
      datePublished: g.published,
      dateModified: g.modified,
    },
    AUTHOR,
    ORG,
    crumbs([["Home", `${SITE}/`], ["Guides", `${SITE}/guides/`], [g.title, url]]),
  ];
  const cta = g.cta
    ? `
    <div class="cta">
      <p>${inline(g.cta, g.slug)}</p>
      <a class="cta-btn" href="/">See how it works &nbsp;→</a>
    </div>
`
    : "";
  const main = `    <p class="breadcrumb"><a href="/">Home</a> &nbsp;›&nbsp; <a href="/guides/">Guides</a> &nbsp;›&nbsp; ${esc(g.title)}</p>

    <section class="hero">
      <div class="badge">${esc(g.badge)}</div>
      <h1>${esc(g.h1)} <span>${esc(g.h1span)}</span></h1>
      <p class="byline">By <a href="/author/kyler-davis/" rel="author">Kyler Davis</a> &nbsp;·&nbsp; Updated <time datetime="${g.modified}">${niceDate(g.modified)}</time></p>
      <p class="lede">${inline(g.answer, g.slug)}</p>
    </section>

${render(g.body, g.slug)}
${cta}
    <section class="block">
      <h2>${esc(g.relhead)}</h2>
      <ul class="next">
${g.related.map(([s, label]) => `        <li><a href="/${s}/">${esc(label)}</a></li>`).join("\n")}
      </ul>
    </section>`;
  return shell({ url, title: g.fullTitle, desc: g.desc, graph, main });
}

function hubPage() {
  const url = `${SITE}/guides/`;
  const lists = Object.entries(CLUSTERS).map(([key, c]) => `    <section class="block">
      <h2>${esc(c.name)}</h2>
      <p>${esc(c.blurb)}</p>
      <ul class="next">
${guides.filter((g) => g.cluster === key).map((g) => `        <li><a href="/${g.slug}/">${esc(g.title)}</a></li>`).join("\n")}
      </ul>
    </section>`).join("\n\n");
  return shell({
    url,
    title: "Farrier Guides: Business, Hoof Care, Apps | Shoein'",
    desc: "Farrier guides on pricing, scheduling, driving costs, records, hoof care, horseshoes and farrier apps, with sources linked and dates on every page.",
    type: "website",
    graph: [
      { "@type": "CollectionPage", name: "Farrier guides", url, publisher: { "@id": ORG["@id"] } },
      ORG,
      crumbs([["Home", `${SITE}/`], ["Guides", url]]),
    ],
    main: `    <p class="breadcrumb"><a href="/">Home</a> &nbsp;›&nbsp; Guides</p>

    <section class="hero">
      <h1>Farrier <span>guides</span></h1>
      <p class="lede">Guides for working farriers, people learning the trade, and horse owners. Every one links to its sources and shows when it was last updated.</p>
    </section>

${lists}`,
  });
}

function authorPage() {
  const url = AUTHOR.url;
  return shell({
    url,
    title: "Kyler Davis, Developer of Shoein' | Shoein'",
    desc: "Kyler Davis builds Shoein', the client and horse app for farriers. Who he is, how the Shoein' guides are put together, and how to send a correction.",
    type: "profile",
    graph: [{ "@type": "ProfilePage", url, mainEntity: { "@id": AUTHOR["@id"] } }, AUTHOR, ORG, crumbs([["Home", `${SITE}/`], ["Kyler Davis", url]])],
    main: `    <p class="breadcrumb"><a href="/">Home</a> &nbsp;›&nbsp; Kyler Davis</p>

    <section class="hero">
      <h1>Kyler <span>Davis</span></h1>
      <p class="lede">Kyler Davis is a software developer in Utah and the maker of Shoein', an app that keeps a farrier's clients, horses, schedule, routes and invoices in one place.</p>
    </section>

    <section class="block">
      <h2>Why a developer writes about farriery</h2>
      <p>Kyler isn't a farrier. His brother is, and the idea for Shoein' came from him.</p>
      <p>Kyler runs Auaha App Development LLC, the company behind Shoein'. The app has been on the App Store and Google Play since August 2026.</p>
    </section>

    <section class="block">
      <h2>How the guides are put together</h2>
      <p>Hoof care advice comes from university extension services and published studies. Prices come from trade surveys and tax figures come from the IRS. The source is linked where the fact appears. Worked examples are labeled as examples.</p>
      <p>AI tools help with research and drafting. Shoein' appears in some guides, and the comparison pages say plainly that we make it.</p>
      <p>Nothing here replaces your own farrier or vet. If you spot a mistake, email <a href="mailto:hello@auaha.app">hello@auaha.app</a> and it will be fixed.</p>
    </section>

    <section class="block">
      <h2>Elsewhere</h2>
      <ul class="next">
        <li><a href="https://github.com/kydav" rel="me">GitHub: kydav</a></li>
        <li><a href="https://auaha.app/">Auaha App Development</a></li>
      </ul>
    </section>

    <section class="block">
      <h2>Guides by Kyler</h2>
      <ul class="next">
${guides.map((g) => `        <li><a href="/${g.slug}/">${esc(g.title)}</a></li>`).join("\n")}
      </ul>
    </section>`,
  });
}

const write = (path, html) => {
  const d = resolve(root, "shoein", path);
  mkdirSync(d, { recursive: true });
  writeFileSync(resolve(d, "index.html"), html);
};
for (const g of guides) write(g.slug, guidePage(g));
write("guides", hubPage());
write("author/kyler-davis", authorPage());

// ── sitemap.xml + robots.txt for shoein.app (served from the /shoein/ tree) ──
// lastmod is the date the content really changed. Update STATIC_PAGES by hand
// when one of those pages changes.
const newest = guides.map((g) => g.modified).sort().at(-1);
const STATIC_PAGES = {
  "": "2026-12-24",
  "guides/": newest,
  "pricing/": "2026-12-24",
  "support/": "2026-12-24",
  "author/kyler-davis/": newest,
  "delete-account/": "2026-12-24",
  "privacy/": "2026-12-08",
  "terms/": "2026-11-30",
};
const entries = [...Object.entries(STATIC_PAGES), ...guides.map((g) => [`${g.slug}/`, g.modified])];
writeFileSync(
  resolve(root, "shoein", "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(([p, d]) => `  <url>\n    <loc>${SITE}/${p}</loc>\n    <lastmod>${d}</lastmod>\n  </url>`).join("\n")}
</urlset>
`
);
writeFileSync(
  resolve(root, "shoein", "robots.txt"),
  `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`
);
console.log(`Done: ${guides.length} guides, hub, author page, sitemap (${entries.length} URLs).`);
