// Generates the profile README cards (banner, stats, languages) as light + dark SVGs.
// Usage:
//   GITHUB_TOKEN=... node scripts/generate.mjs            -> banner (+ languages from data/languages.json)
//   add --stats to also render the activity card (not shown in the README)
//   GITHUB_TOKEN=... node scripts/generate.mjs --langs    -> also refresh data/languages.json (needs a token that can see private repos)
import { writeFileSync, readFileSync, mkdirSync, existsSync } from "node:fs";

const LOGIN = "ilgazinho";
const OUT = new URL("../assets/", import.meta.url);
const DATA = new URL("../data/languages.json", import.meta.url);
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
if (!TOKEN) throw new Error("GITHUB_TOKEN is required");

async function gql(query, variables = {}) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json", "User-Agent": "profile-cards" },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

// ---------- themes (GitHub surfaces; accent = validated sequential blue) ----------
const THEMES = {
  light: { bg: "#ffffff", border: "#d0d7de", text: "#1f2328", muted: "#59636e", faint: "#eaeef2", accent: "#257de0", accentSoft: "#cce3fd", glow: "#257de0" },
  dark:  { bg: "#0d1117", border: "#30363d", text: "#e6edf3", muted: "#8b949e", faint: "#21262d", accent: "#338ced", accentSoft: "#0f4a96", glow: "#338ced" },
};
const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif`;
const MONO = `ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace`;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fmt = (n) => n.toLocaleString("en-US");

function frame(w, h, t, body, title) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="12" fill="${t.bg}" stroke="${t.border}"/>
${body}
</svg>`;
}

// ---------- banner ----------
function banner(t) {
  const W = 840, H = 190;
  const dots = `<pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.2" fill="${t.border}"/></pattern>`;
  const fade = `<linearGradient id="fade" x1="0" x2="1"><stop offset="0" stop-color="${t.bg}" stop-opacity="1"/><stop offset="0.45" stop-color="${t.bg}" stop-opacity="0.9"/><stop offset="1" stop-color="${t.bg}" stop-opacity="0"/></linearGradient>`;
  const glow = `<radialGradient id="glow" cx="0.85" cy="0.2" r="0.6"><stop offset="0" stop-color="${t.glow}" stop-opacity="0.22"/><stop offset="1" stop-color="${t.glow}" stop-opacity="0"/></radialGradient>`;
  const body = `<defs>${dots}${fade}${glow}<clipPath id="clip"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="11"/></clipPath></defs>
<g clip-path="url(#clip)">
  <rect width="${W}" height="${H}" fill="url(#dots)"/>
  <rect width="${W}" height="${H}" fill="url(#fade)"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
</g>
<text x="40" y="52" font-family="${MONO}" font-size="13" fill="${t.accent}">~/ilgazinho</text>
<text x="40" y="98" font-family="${FONT}" font-size="38" font-weight="700" fill="${t.text}" letter-spacing="-0.5">Muhammed Ilgaz</text>
<text x="40" y="128" font-family="${FONT}" font-size="17" fill="${t.muted}">Full-Stack Developer &amp; DevOps — building products end to end</text>
<rect x="40" y="148" width="40" height="3" rx="1.5" fill="${t.accent}"/>
<text x="92" y="153" font-family="${MONO}" font-size="12" fill="${t.muted}">.NET · Next.js · React Native · Delphi · Docker</text>`;
  return frame(W, H, t, body, "Muhammed Ilgaz — Full-Stack Developer & DevOps");
}

// ---------- stats ----------
async function fetchStats() {
  const q = `query($login:String!,$from:DateTime,$to:DateTime){user(login:$login){createdAt contributionsCollection(from:$from,to:$to){contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`;
  const last = await gql(q, { login: LOGIN });
  const created = new Date(last.user.createdAt);
  const days = last.user.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
  const lastYear = last.user.contributionsCollection.contributionCalendar.totalContributions;

  // all-time total, one year window at a time
  let allTime = 0;
  const now = new Date();
  for (let y = created.getUTCFullYear(); y <= now.getUTCFullYear(); y++) {
    const from = new Date(Date.UTC(y, 0, 1)).toISOString();
    const to = new Date(Math.min(Date.UTC(y, 11, 31, 23, 59, 59), now.getTime())).toISOString();
    const d = await gql(q, { login: LOGIN, from, to });
    allTime += d.user.contributionsCollection.contributionCalendar.totalContributions;
  }

  // streaks (within the last-year calendar)
  let longest = 0, run = 0;
  for (const d of days) { run = d.contributionCount > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  let current = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].contributionCount > 0) current++;
    else if (i === days.length - 1) continue; // today may still be empty
    else break;
  }

  // last 12 calendar months
  const byMonth = new Map();
  for (const d of days) { const k = d.date.slice(0, 7); byMonth.set(k, (byMonth.get(k) || 0) + d.contributionCount); }
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const k = dt.toISOString().slice(0, 7);
    months.push({ key: k, label: dt.toLocaleString("en-US", { month: "short", timeZone: "UTC" }), value: byMonth.get(k) || 0 });
  }
  return { lastYear, allTime, longest, current, months, since: created.getUTCFullYear() };
}

function statsCard(t, s) {
  const W = 840, H = 340;
  const tiles = [
    [fmt(s.lastYear), "Contributions", "last 12 months"],
    [fmt(s.allTime), "All-time", `since ${s.since}`],
    [`${s.current} days`, "Current streak", "and counting"],
    [`${s.longest} days`, "Longest streak", "last 12 months"],
  ];
  const tw = (W - 64) / 4;
  const tileSvg = tiles.map(([v, l, sub], i) => {
    const x = 32 + i * tw;
    const sep = i ? `<line x1="${x - 1}" x2="${x - 1}" y1="74" y2="128" stroke="${t.faint}"/>` : "";
    const px = i ? x + 20 : x;
    return `${sep}<text x="${px}" y="102" font-family="${FONT}" font-size="28" font-weight="700" fill="${t.text}" letter-spacing="-0.5">${esc(v)}</text>
<text x="${px}" y="124" font-family="${FONT}" font-size="12" fill="${t.text}">${esc(l)}<tspan fill="${t.muted}"> · ${esc(sub)}</tspan></text>`;
  }).join("\n");

  // monthly bar chart: single series, thin marks, rounded data-end anchored on the baseline
  const cx = 32, cw = W - 64, top = 196, base = 296;
  const max = Math.max(1, ...s.months.map((m) => m.value));
  const slot = cw / s.months.length, bw = Math.min(28, slot - 22);
  const grid = [0.5, 1].map((f) => { const y = base - (base - top) * f; return `<line x1="${cx}" x2="${cx + cw}" y1="${y}" y2="${y}" stroke="${t.faint}" stroke-dasharray="2 4"/>`; }).join("");
  const maxIdx = s.months.findIndex((m) => m.value === max);
  const bars = s.months.map((m, i) => {
    const h = m.value ? Math.max(4, ((base - top) * m.value) / max) : 0;
    const x = cx + i * slot + (slot - bw) / 2, y = base - h, r = Math.min(4, bw / 2, h);
    const path = h ? `<path d="M${x},${base} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${base} Z" fill="${t.accent}"><title>${m.label} ${m.key.slice(0, 4)}: ${fmt(m.value)} contributions</title></path>` : "";
    const lbl = `<text x="${x + bw / 2}" y="${base + 18}" text-anchor="middle" font-family="${FONT}" font-size="11" fill="${t.muted}">${m.label}</text>`;
    const showVal = i === maxIdx || i === s.months.length - 1;
    const val = showVal ? `<text x="${x + bw / 2}" y="${y - 7}" text-anchor="middle" font-family="${FONT}" font-size="11" font-weight="600" fill="${t.text}">${fmt(m.value)}</text>` : "";
    return path + lbl + val;
  }).join("\n");

  const body = `<text x="32" y="38" font-family="${FONT}" font-size="15" font-weight="600" fill="${t.text}">GitHub activity</text>
<text x="${W - 32}" y="38" text-anchor="end" font-family="${FONT}" font-size="12" fill="${t.muted}">incl. private repositories · updated daily</text>
<line x1="32" x2="${W - 32}" y1="54" y2="54" stroke="${t.faint}"/>
${tileSvg}
<text x="32" y="170" font-family="${FONT}" font-size="12" fill="${t.muted}">Contributions per month</text>
${grid}
<line x1="${cx}" x2="${cx + cw}" y1="${base}" y2="${base}" stroke="${t.border}"/>
${bars}`;
  return frame(W, H, t, body, `GitHub activity: ${fmt(s.lastYear)} contributions in the last 12 months, ${fmt(s.allTime)} all-time`);
}

// ---------- languages ----------
async function fetchLanguages() {
  const q = `query($after:String){viewer{repositories(first:100,after:$after,ownerAffiliations:OWNER,isFork:false){pageInfo{hasNextPage endCursor} nodes{primaryLanguage{name}}}}}`;
  const counts = {};
  let after = null, total = 0;
  do {
    const d = await gql(q, { after });
    const r = d.viewer.repositories;
    for (const n of r.nodes) if (n.primaryLanguage) { counts[n.primaryLanguage.name] = (counts[n.primaryLanguage.name] || 0) + 1; total++; }
    after = r.pageInfo.hasNextPage ? r.pageInfo.endCursor : null;
  } while (after);
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 4).map(([name, count]) => ({ name, count }));
  const other = sorted.slice(4).reduce((s, [, c]) => s + c, 0);
  if (other) top.push({ name: "Other", count: other });
  return { total, items: top, updated: new Date().toISOString().slice(0, 10) };
}

function langCard(t, L) {
  const W = 840, rowH = 30, top = 76, H = top + L.items.length * rowH + 20;
  const max = Math.max(...L.items.map((i) => i.count));
  const bx = 150, bwMax = 540;
  const rows = L.items.map((it, i) => {
    const y = top + i * rowH, w = Math.max(6, (bwMax * it.count) / max), pct = Math.round((it.count / L.total) * 100);
    const fill = it.name === "Other" ? t.muted : t.accent;
    return `<text x="32" y="${y + 13}" font-family="${FONT}" font-size="13" fill="${t.text}">${esc(it.name)}</text>
<rect x="${bx}" y="${y}" width="${bwMax}" height="16" rx="4" fill="${t.faint}"/>
<rect x="${bx}" y="${y}" width="${w}" height="16" rx="4" fill="${fill}" opacity="${it.name === "Other" ? 0.55 : 1}"><title>${esc(it.name)}: ${it.count} repositories</title></rect>
<text x="${W - 32}" y="${y + 13}" text-anchor="end" font-family="${FONT}" font-size="13" fill="${t.text}"><tspan font-weight="600">${pct}%</tspan><tspan fill="${t.muted}">  ${it.count} repos</tspan></text>`;
  }).join("\n");
  const body = `<text x="32" y="38" font-family="${FONT}" font-size="15" font-weight="600" fill="${t.text}">Primary languages</text>
<text x="${W - 32}" y="38" text-anchor="end" font-family="${FONT}" font-size="12" fill="${t.muted}">by repository · ${L.total} repos incl. private</text>
<line x1="32" x2="${W - 32}" y1="52" y2="52" stroke="${t.faint}"/>
${rows}`;
  return frame(W, H, t, body, `Primary languages by repository: ${L.items.map((i) => `${i.name} ${i.count}`).join(", ")}`);
}

// ---------- main ----------
mkdirSync(OUT, { recursive: true });
const write = (name, svg) => writeFileSync(new URL(name, OUT), svg + "\n");

for (const [mode, t] of Object.entries(THEMES)) write(`banner-${mode}.svg`, banner(t));

const stats = process.argv.includes("--stats") ? await fetchStats() : null;
if (stats) for (const [mode, t] of Object.entries(THEMES)) write(`stats-${mode}.svg`, statsCard(t, stats));

if (process.argv.includes("--langs")) {
  mkdirSync(new URL("../data/", import.meta.url), { recursive: true });
  writeFileSync(DATA, JSON.stringify(await fetchLanguages(), null, 2) + "\n");
}
if (existsSync(DATA)) {
  const L = JSON.parse(readFileSync(DATA, "utf8"));
  for (const [mode, t] of Object.entries(THEMES)) write(`languages-${mode}.svg`, langCard(t, L));
}
if (stats) console.log(JSON.stringify({ ...stats, months: stats.months.map((m) => `${m.key}:${m.value}`).join(" ") }));
