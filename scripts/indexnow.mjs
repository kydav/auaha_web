#!/usr/bin/env node
// Tells IndexNow (Bing, Yandex and others) which shoein.app pages changed.
// Run after a deploy is live:  npm run indexnow            (pages changed on the newest date)
//                              npm run indexnow -- --all   (every page in the sitemap)
// The key is public by design: it only proves we control the site.
const KEY = "fc1878314b907be19ff9764ad1a39130";
const HOST = "shoein.app";
const xml = await (await fetch(`https://${HOST}/sitemap.xml`)).text();
const pages = [...xml.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)</g)].map((m) => ({ url: m[1], date: m[2] }));
const newest = pages.map((p) => p.date).sort().at(-1);
const urlList = pages.filter((p) => process.argv.includes("--all") || p.date === newest).map((p) => p.url);
const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }),
});
console.log(`IndexNow ${res.status}: ${urlList.length} URLs`);
if (!res.ok) process.exit(1);
