// Draws the GitHub streak card (streak-light.svg + streak-dark.svg) from my public contribution
// graph, in the same colours and type as the cards above it. Runs once a day from the workflow.
// If GitHub can't be read, the last cards are kept.
import { readFileSync, writeFileSync } from "node:fs";

const USER = "RJoshi141";
const root = new URL("../", import.meta.url);
const font = (w) => readFileSync(new URL(`fonts/inter-${w}.woff2`, import.meta.url)).toString("base64");

const THEMES = {
  light: { bg: "#fcfcfa", ink: "#141413", muted: "#7a7975", line: "rgba(20,20,19,0.12)", gh: ["#ecebe8", "#cfcec9", "#a3a29d", "#62615c", "#141413"] },
  dark:  { bg: "#121211", ink: "#f3f2ee", muted: "#8d8c87", line: "rgba(255,255,255,0.12)", gh: ["#1f1f1d", "#3a3a37", "#6b6a65", "#a9a8a2", "#f3f2ee"] },
};

async function readGraph() {
  const res = await fetch(`https://github.com/users/${USER}/contributions`, { headers: { "User-Agent": "profile-streak" } });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const html = await res.text();
  const counts = {};
  for (const [, id, text] of html.matchAll(/<tool-tip[^>]*\bfor="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
    const n = text.match(/^([\d,]+) contribution/);
    counts[id] = n ? Number(n[1].replace(/,/g, "")) : 0;
  }
  const days = [];
  for (const [td] of html.matchAll(/<td[^>]*ContributionCalendar-day[^>]*>/g)) {
    const date = td.match(/data-date="([^"]+)"/)?.[1];
    const level = Number(td.match(/data-level="(\d)"/)?.[1] ?? 0);
    const id = td.match(/\bid="([^"]+)"/)?.[1];
    if (date) days.push({ date, level, count: counts[id] ?? 0 });
  }
  days.sort((a, b) => (a.date < b.date ? -1 : 1));
  if (days.length < 300) throw new Error("couldn't read the graph");
  return days;
}

function stats(days) {
  const total = days.reduce((s, d) => s + d.count, 0);
  // the graph ends today; a quiet today doesn't break the streak until it's over
  let i = days.length - 1;
  if (days[i].count === 0) i--;
  let current = 0;
  while (i >= 0 && days[i].count > 0) { current++; i--; }
  let longest = 0, run = 0;
  for (const d of days) { run = d.count > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  const best = days.reduce((a, d) => (d.count > a.count ? d : a), days[0]);
  return { total, current, longest, best };
}

const fmtDate = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function card(t, days, s) {
  const c = THEMES[t];
  const W = 880, P = 44, cell = 11, gap = 4, step = cell + gap;
  // pad the front so the first column starts on a Sunday, then lay the weeks out left to right
  const pad = new Date(days[0].date + "T12:00:00Z").getUTCDay();
  const weeks = Math.ceil((pad + days.length) / 7);
  const gridW = weeks * step - gap;
  const gx = P + Math.max(0, (W - 2 * P - gridW) / 2), gy = 196;
  const H = gy + 7 * step - gap + 44;
  const live = s.current > 0;

  const out = [];
  out.push(`<g class="up" style="animation-delay:.05s"><text x="${P}" y="58" class="h">On GitHub</text><text x="${P}" y="78" class="m">Last 12 months · updated ${fmtDate(days.at(-1).date)}</text></g>`);
  out.push(`<g class="up" style="animation-delay:.12s"><text x="${W - P}" y="67" text-anchor="end" class="m" style="fill:${c.ink}">@${USER}</text></g>`);

  const cols = [
    { n: s.current, label: `${s.current === 1 ? "day" : "days"} current streak`, dot: live },
    { n: s.longest, label: "days longest streak" },
    { n: s.total.toLocaleString("en-US"), label: "contributions" },
  ];
  const colW = (W - 2 * P) / 3;
  cols.forEach((col, k) => {
    const x = P + k * colW;
    const d = 0.25 + k * 0.1;
    out.push(`<g class="up" style="animation-delay:${d.toFixed(2)}s">` +
      `<text x="${x}" y="146" class="n">${col.n}</text>` +
      `<text x="${x}" y="170" class="m">${col.label}</text>` +
      (col.dot ? `<circle cx="${x + String(col.n).length * 26 + 16}" cy="128" r="7" fill="#34c759" class="ring"/><circle cx="${x + String(col.n).length * 26 + 16}" cy="128" r="3.5" fill="#34c759"/>` : "") +
      `</g>`);
  });

  // the graph, in the site's greys, sweeping in a column at a time
  days.forEach((d, i) => {
    const p = i + pad, wk = Math.floor(p / 7), dow = p % 7;
    const x = gx + wk * step, y = gy + dow * step;
    const today = i === days.length - 1;
    out.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${c.gh[d.level]}" class="c${today ? " today" : ""}" style="animation-delay:${(0.5 + wk * 0.018).toFixed(3)}s"><title>${d.count} on ${fmtDate(d.date)}</title></rect>`);
  });

  const css =
    `@font-face{font-family:I;font-weight:500;src:url(data:font/woff2;base64,${font(500)}) format('woff2')}` +
    `@font-face{font-family:I;font-weight:600;src:url(data:font/woff2;base64,${font(600)}) format('woff2')}` +
    `text{font-family:I,Inter,-apple-system,'Helvetica Neue',sans-serif;font-weight:500}` +
    `.h{font-size:15.5px;font-weight:600;fill:${c.ink}}.m{font-size:14px;fill:${c.muted}}` +
    `.n{font-size:44px;font-weight:600;letter-spacing:-.03em;fill:${c.ink};font-variant-numeric:tabular-nums}` +
    `.up{opacity:0;animation:up .8s cubic-bezier(.22,1,.36,1) forwards}@keyframes up{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}` +
    `.c{opacity:0;animation:c .5s ease-out forwards}@keyframes c{to{opacity:1}}` +
    `.today{stroke:#34c759;stroke-width:1.5}` +
    `.ring{transform-box:fill-box;transform-origin:center;animation:ping 2.4s ease-out infinite}@keyframes ping{0%{transform:scale(.6);opacity:.35}80%,100%{transform:scale(1.5);opacity:0}}` +
    `@media (prefers-reduced-motion:reduce){*{animation:none!important;opacity:1!important;transform:none!important}}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${s.current} day current streak, ${s.longest} day longest streak, ${s.total} contributions in the last year">` +
    `<style>${css}</style><rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="22" fill="${c.bg}" stroke="${c.line}"/>` +
    out.join("") + `</svg>\n`;
}

try {
  const days = await readGraph();
  const s = stats(days);
  for (const t of Object.keys(THEMES)) writeFileSync(new URL(`streak-${t}.svg`, root), card(t, days, s));
  console.log(`streak: ${s.current} current, ${s.longest} longest, ${s.total} total`);
} catch (e) {
  console.warn(`streak: kept the last cards (${e.message})`);
}
