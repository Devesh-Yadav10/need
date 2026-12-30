// Builds the website in site/ from website/home.html, the guides in docs/ and the registry. Run by build-docs.mjs.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Need } from "../packages/js/src/core.js";
import { bundleFolder } from "../packages/js/src/node.js";
import { normalize, validate } from "../packages/js/src/schema.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const site = join(root, "site");
const URL_BASE = "https://uniqueopensource.github.io/need/";
const REPO = "https://github.com/uniqueopensource/need";
const { needs, providers } = bundleFolder(join(root, "registry"));
const { version } = JSON.parse(readFileSync(join(root, "packages/js/package.json"), "utf8"));
const { version: pyVersion } = /^version = "(?<version>[^"]+)"/m.exec(readFileSync(join(root, "packages/python/pyproject.toml"), "utf8")).groups;

const esc = (s) => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const icon = (d) => `<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="${d}"/></svg>`;
const right = icon("M3 10h14M11 4l6 6-6 6"), down = icon("M10 3v14M4 11l6 6 6-6"), out = icon("M5 15 15 5M5 5h10v10");
const slug = (id) => id.replaceAll(".", "-");
const doing = (id) => Object.entries(providers).filter(([, p]) => p.implements[id]);

/* ---------- What the pages say about each job ---------- */
const groups = { messages: "Messages", ai: "AI", data: "Data", money: "Payments", work: "Issues" };
const jobs = {
  "message.send": { group: "messages", use: ["slack", "telegram"], input: { to: "Ravi", text: "Order ready" }, art: ["to: Ravi", "Order ready", "delivered"] },
  "email.send": { group: "messages", use: ["resend", "postmark"], input: { from: "orders@example.com", to: "ravi@example.com", subject: "Order 12", text: "It is on the way" }, art: ["To: ravi@example.com", "Subject: Order 12", "accepted"] },
  "sms.send": { group: "messages", use: ["twilio", "vonage"], input: { from: "+12025550100", to: "+12025550123", text: "Your code is 4821" }, art: ["+1 202 555 0123", "Your code is 4821", "accepted"] },
  "push.send": { group: "messages", use: ["ntfy", "pushover"], input: { title: "Backup", text: "Backup finished" }, art: ["Backup", "Backup finished", "on your phone"] },
  "payment.link": { group: "money", use: ["razorpay"], input: { amount: 50000, currency: "INR", description: "Order 12" }, art: ["Order 12", "INR 500.00", "payment page ready"] },
  "text.generate": { group: "ai", use: ["openai", "anthropic"], input: { prompt: "Write a one-line thank-you note" }, art: ["> thank-you note", "Thank you for your", "order, Ravi!"] },
  "text.translate": { group: "ai", use: ["deepl", "google-translate"], input: { text: "Your order is ready", to: "hi" }, art: ["en: Your order is ready", "↓", "hi: आपका ऑर्डर तैयार है"] },
  "text.embed": { group: "ai", use: ["openai", "mistral"], input: { texts: ["red shoes", "blue shirt"] }, art: ["red shoes", "blue shirt", "[0.12, -0.48, 0.07, …]"] },
  "web.search": { group: "data", use: ["brave", "tavily"], input: { query: "monsoon forecast", limit: 3 }, art: ["monsoon forecast", "1  title, url, snippet", "2  title, url, snippet"] },
  "weather.now": { group: "data", use: ["open-meteo", "openweather"], input: { latitude: 17.38, longitude: 78.48 }, art: ["17.38, 78.48", "24.5 °C", "humidity 60%"] },
  "place.find": { group: "data", use: ["open-meteo", "nominatim"], input: { query: "Hyderabad" }, art: ["Hyderabad", "latitude 17.38", "longitude 78.46"] },
  "currency.rate": { group: "data", use: ["frankfurter", "exchangerate-api"], input: { from: "USD", to: "INR" }, art: ["from: USD", "to: INR", "rate and date"] },
  "issue.create": { group: "work", use: ["github", "gitlab"], input: { project: "acme/shop", title: "Checkout is slow", labels: ["bug"] }, art: ["acme/shop", "Checkout is slow", "issue opened"] },
};
for (const id of Object.keys(needs)) if (!jobs[id]) throw new Error(`scripts/build-site.mjs has no example for ${id}`);
// The need.json for each example, with the settings that its services cannot do without.
const sample = { topic: "a-long-random-name", contact: "MyShop, you@example.com" };
for (const [id, j] of Object.entries(jobs)) {
  const wrong = validate(needs[id].input, normalize(needs[id].input, j.input)), settings = {};
  if (wrong.length) throw new Error(`the example for ${id} is wrong: ${wrong.join("; ")}`);
  for (const p of j.use) for (const [k, s] of Object.entries(providers[p].settings ?? {})) if (s.required) (settings[p] ??= { settings: {} }).settings[k] = sample[k];
  j.config = { use: { [id]: needs[id].effect === "money" ? j.use[0] : j.use }, ...(Object.keys(settings).length ? { providers: settings } : {}) };
  // Every example must really build a request with every service it names.
  const aliases = { contacts: { Ravi: { slack: "C1", telegram: "1" } } };
  const plan = await new Need({ registry: { needs, providers }, config: { ...j.config, aliases }, secret: () => "example" }).plan(id, j.input);
  for (const p of plan) if (p.problem) throw new Error(`the example for ${id} does not work with ${p.provider}: ${p.problem}`);
}
const effects = {
  read: ["Read", "This job only reads. If a service fails for any reason, Need asks the next one."],
  write: ["Send or create", "If a service surely did nothing, Need tries the next one. If it may have acted, Need stops and tells you, because a second try could do the job twice."],
  money: ["Money", "Need uses exactly one service for this job and never moves a payment to another. If the result is unclear, it stops and tells you."],
};

/* ---------- Page frame ---------- */
const nav = [["#try", "Try it"], ["#jobs", "Services"], ["#start", "Install"], ["docs/", "Docs"]];
function page({ path = "", title, description, body, light = true, base = "../".repeat(path.split("/").length - 1), noindex = false }) {
  const url = URL_BASE + path;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://api.frankfurter.dev https://open.er-api.com; base-uri 'none'; form-action 'none'">
<meta name="theme-color" content="${light ? "#ffffff" : "#111111"}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="UniqueOSS"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${URL_BASE}media/social.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">`}
<link rel="icon" href="${base}media/need.svg" type="image/svg+xml">
<link rel="stylesheet" href="${base}style.css">
</head>
<body${light ? ' class="light"' : ""}>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap bar"><div class="brand"><a href="https://uniqueoss.com/" aria-label="Unique home"><img src="${base}media/unique.png" width="480" height="145" alt="Unique"></a><i></i><a href="${base || "./"}" aria-label="Need home">need</a></div><button id="menu" type="button" aria-expanded="false" aria-controls="nav">Menu ${icon("M3 5h14M3 10h14M3 15h14")}</button><nav id="nav" aria-label="Need">${nav.map(([h, t]) => `<a href="${h.startsWith("#") ? (base ? `${base}${h}` : h) : base + h}">${t}</a>`).join("")}<a class="small" href="${REPO}">GitHub ${out}</a></nav><a class="pill" href="${REPO}">GitHub ${out}</a></div></header>
<main id="main">
${body}
</main>
<footer class="foot"><div class="wrap"><a href="https://uniqueoss.com/"><img src="${base}media/unique.png" width="480" height="145" alt="Unique home" loading="lazy"></a><nav aria-label="Footer"><a href="https://uniqueoss.com/#projects">All projects</a><a href="${base}docs/">Docs</a><a href="${base}docs/security/">Security</a><a href="${REPO}/blob/main/LICENSE">Apache 2.0</a><a href="${REPO}">GitHub ${out}</a></nav><small>© Unique</small></div></footer>
<p class="sr" id="copied" role="status"></p>
<script type="module" src="${base}page.js"></script>
</body>
</html>
`;
}

/* ---------- Code boxes and tabs ---------- */
const code = (text) => `<div class="code"><pre tabindex="0">${esc(text)}</pre></div>`;
let tabId = 0;
function tabs(list, label) {
  if (list.length < 2) return `<div class="tabs">${code(list[0][1])}</div>`;
  const name = `t${++tabId}`;
  return `<div class="tabs"><div class="tabbar" role="group" aria-label="${esc(label)}" hidden>${list.map(([t], i) => `<label><input type="radio" name="${name}" value="${esc(t)}"${i ? "" : " checked"}><span>${esc(t)}</span></label>`).join("")}</div>${list.map(([t, c]) => `<div class="panel" data-tab="${esc(t)}">${code(c)}</div>`).join("")}</div>`;
}

/* ---------- The small part of Markdown that docs/ uses ---------- */
const languages = { js: "JavaScript", python: "Python", sh: "Terminal", json: "JSON" };
const guides = [
  ["start", "docs/start.md", "docs/", "Get started"], ["how", "docs/how-it-works.md", "docs/how-it-works/", "How it works"],
  ["settings", "docs/settings.md", "docs/settings/", "Settings"], ["agents", "docs/ai-agents.md", "docs/ai-agents/", "AI agents"],
  ["files", "docs/provider-format.md", "docs/provider-files/", "Service files"], ["security", "SECURITY.md", "docs/security/", "Security"],
  ["contributing", "CONTRIBUTING.md", "docs/contributing/", "Contributing"], ["changes", "CHANGELOG.md", "docs/changelog/", "Changes"],
];
function link(href, from, base) {
  if (/^https?:/.test(href)) return href;
  const [file, hash = ""] = href.split("#"), full = join(dirname(from), file).replaceAll("\\", "/"), g = guides.find(([, src]) => src === full);
  return g ? `${base}${g[2]}${hash ? `#${hash}` : ""}` : `${REPO}/blob/main/${full}`;
}
function inline(text, from, base) {
  return text.split(/(`[^`]+`)/).map((part) => part.startsWith("`") ? `<code>${esc(part.slice(1, -1))}</code>` : part.split(/(\*\*[^*]+\*\*)/).map((p) => p.startsWith("**") ? `<strong>${esc(p.slice(2, -2))}</strong>` : esc(p)).join(""))
    .join("").replace(/\[((?:[^[\]]|<code>[^<]*<\/code>)+)\]\(([^()\s]+)\)/g, (_, t, h) => `<a href="${link(h, from, base)}">${t}</a>`);
}
const anchor = (t) => t.toLowerCase().replace(/[^a-z0-9 -]/g, "").trim().replaceAll(" ", "-");
const cells = (row) => row.trim().slice(1, -1).split("|").map((c) => c.trim());
function markdown(src, from, base) {
  const lines = src.replaceAll("\r\n", "\n").split("\n"), html = [];
  const md = (t) => inline(t, from, base);
  for (let i = 0; i < lines.length;) {
    const l = lines[i], h = /^(#{1,3}) (.+)$/.exec(l);
    if (!l.trim()) { i++; continue; }
    if (h) { html.push(`<h${h[1].length}${h[1].length > 1 ? ` id="${anchor(h[2])}"` : ""}>${md(h[2])}</h${h[1].length}>`); i++; continue; }
    if (l.startsWith("```")) {
      const blocks = [];
      while (lines[i]?.startsWith("```")) {
        const lang = lines[i++].slice(3), text = [];
        while (!lines[i].startsWith("```")) text.push(lines[i++]);
        blocks.push([languages[lang] ?? "Text", text.join("\n")]);
        let next = i + 1;
        while (lines[next] === "") next++;
        i = lines[next]?.startsWith("```") ? next : i + 1;
      }
      // Blocks that follow each other show the same thing in two languages.
      const same = new Set(blocks.map(([t]) => t)).size === blocks.length;
      html.push(same ? tabs(blocks, "Language") : blocks.map(([, t]) => code(t)).join("\n"));
      continue;
    }
    if (l.startsWith("|")) {
      const rows = [];
      while (lines[i]?.startsWith("|")) rows.push(cells(lines[i++]));
      const [head, , ...body] = rows;
      html.push(`<div class="scroll"><table><thead><tr>${head.map((c) => c ? `<th scope="col">${md(c)}</th>` : "<td></td>").join("")}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${md(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    const li = /^(-|\d+\.) /.exec(l);
    if (li) {
      const tag = li[1] === "-" ? "ul" : "ol", re = tag === "ul" ? /^- / : /^\d+\. /, items = [];
      while (lines[i] && re.test(lines[i])) items.push(md(lines[i++].replace(re, "")));
      html.push(`<${tag}>${items.map((t) => `<li>${t}</li>`).join("")}</${tag}>`);
      continue;
    }
    const p = [];
    while (lines[i]?.trim() && !/^(#{1,3} |```|\||- |\d+\. )/.test(lines[i])) p.push(lines[i++]);
    html.push(`<p>${md(p.join(" "))}</p>`);
  }
  return html.join("\n");
}

/* ---------- Guides and job pages ---------- */
const side = (here, base) => {
  const li = (path, name) => `<li><a href="${base}${path}"${path === here ? ' aria-current="page"' : ""}>${esc(name)}</a></li>`;
  return `<details class="side" open><summary>All pages</summary><nav aria-label="Documentation"><strong>Guides</strong><ul>${guides.map(([, , p, n]) => li(p, n)).join("")}</ul><strong>Jobs</strong><ul>${Object.keys(jobs).map((id) => li(`services/${slug(id)}/`, needs[id].title)).join("")}</ul></nav></details>`;
};
const files = new Map();
const add = (path, html) => files.set(path, html);
const doc = (path, title, description, article) => {
  const base = "../".repeat(path.split("/").length - 1);
  add(`${path}index.html`, page({ path, title, description, body: `<div class="wrap guide">${side(path, base)}<article class="doc">${article}</article></div>` }));
};
const plain = (md) => md.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*`]/g, "");
guides.forEach(([, file, path, name], n) => {
  const base = "../".repeat(path.split("/").length - 1), src = readFileSync(join(root, file), "utf8").replaceAll("\r\n", "\n");
  const about = plain(/^# .+\n+(?:## .+\n+)?([^#\n].+)/.exec(src)?.[1] ?? name), next = guides[n + 1];
  doc(path, `${name} | Need`, about, `${markdown(src, file, base)}
<p class="pager"><a href="${REPO}/edit/main/${file}">Edit this page ${out}</a>${next ? `<a href="${base}${next[2]}">${next[3]} ${right}</a>` : ""}</p>`);
});

// Pretty JSON that keeps short lists on one line.
const json = (v) => JSON.stringify(v, null, 2).replace(/\[\s+([^\]]+?)\s+\]/g, (_, x) => `[${x.replace(/\s*\n\s*/g, " ")}]`);
const typeName = (s) => (s.type === "array" ? `list of ${s.items.type === "object" ? "objects" : s.items.type === "array" ? "lists" : `${s.items.type}s`}` : s.type);
const fields = (schema) => `<div class="scroll"><table><thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Notes</th></tr></thead><tbody>${Object.entries(schema.properties).map(([k, s]) => {
  const notes = [schema.required?.includes(k) ? "<strong>Required.</strong>" : "", esc(s.description ? s.description.replace(/([^.])$/, "$1.") : "")].filter(Boolean).join(" ");
  return `<tr><td><code>${esc(k)}</code></td><td>${esc(typeName(s))}</td><td>${notes}</td></tr>`;
}).join("")}</tbody></table></div>`;
const value = (v) => JSON.stringify(v).replaceAll('","', '", "');
// One line when it fits, otherwise one field on each line.
const block = (pairs, [open, close]) => (pairs.join(", ").length < 48 ? `${open}${pairs.join(", ")}${close}` : `{\n${pairs.map((p) => `  ${p},`).join("\n")}\n}`);
const jsObject = (o) => block(Object.entries(o).map(([k, v]) => `${k}: ${value(v)}`), ["{ ", " }"]);
const pyObject = (o) => block(Object.entries(o).map(([k, v]) => `"${k}": ${value(v)}`), ["{", "}"]);
const shell = (o) => Object.values(o).some(Array.isArray) ? `--json '${JSON.stringify(o)}'` : Object.entries(o).map(([k, v]) => `${k}=${/^[\w.@+/-]+$/.test(v) ? v : `"${v}"`}`).join(" ");
const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
for (const [id, j] of Object.entries(jobs)) {
  const def = needs[id], list = doing(id), [effect, rule] = effects[def.effect], read = def.effect === "read";
  const either = def.input.anyOf?.map((o) => o.required.map((r) => `<code>${r}</code>`).join(" and ")).join(" or ");
  doc(`services/${slug(id)}/`, `${def.title} | Need`, `${def.title} with one call, through ${list.map(([, p]) => p.name).join(", ")}. Inputs, outputs, keys and examples.`, `<h1>${esc(def.title)}</h1>
<p>One call for ${count(list.length, "service")}. You choose which one does the job in <code>need.json</code>.</p>
<p class="badges"><span><span>Job</span><b>${id}</b></span><span><span>Effect</span><b>${effect}</b></span><span><span>Services</span><b>${list.length}</b></span></p>
<h2 id="example">Example</h2>
${tabs([["JavaScript", `import need from "@uniqueoss/needkit";\n\nconst result = await need("${id}", ${jsObject(j.input)});`], ["Python", `from needkit import need\n\nresult = need("${id}", ${pyObject(j.input)})`], ["Terminal", `npx @uniqueoss/needkit ${read ? "call" : "plan"} ${id} ${shell(j.input)}`], ["need.json", json(j.config)]], "Example in")}
${read ? "" : "<p>In the terminal, <code>plan</code> shows the exact request and sends nothing. Use <code>call</code> to send it.</p>"}
<h2 id="inputs">Inputs</h2>
${fields(def.input)}${either ? `\n<p>Give ${either}, or both.</p>` : ""}
<h2 id="output">Output</h2>
${fields(def.output)}
<h2 id="services">Services</h2>
<div class="scroll"><table><thead><tr><th scope="col">Service</th><th scope="col">Name in need.json</th><th scope="col">Keys and settings</th><th scope="col">Checked with</th></tr></thead><tbody>${list.map(([pid, p]) => {
  const keys = Object.entries(p.secrets ?? {}).map(([k, s]) => `<code>${k}</code>${s.optional ? " (optional)" : ""}`), sets = Object.entries(p.settings ?? {}).filter(([, s]) => s.required).map(([k]) => `setting <code>${k}</code>`);
  return `<tr><td><a href="${esc(p.docs)}">${esc(p.name)}</a></td><td><code>${pid}</code></td><td>${[...keys, ...sets].join("<br>") || "None"}</td><td>${["example replies", p.checked?.docs && "current docs", p.checked?.live && "a live reply"].filter(Boolean).join(", ")}</td></tr>`;
}).join("")}</tbody></table></div>
<h2 id="failure">If a service fails</h2>
<p>${rule} Read <a href="../../docs/how-it-works/">how Need decides</a>.</p>
<p class="pager"><a href="${REPO}/blob/main/registry/needs/${id}.json">See the definition ${out}</a><a href="../../docs/provider-files/">Add a service ${right}</a></p>`);
}

/* ---------- Home page ---------- */
function fan() {
  const order = [...new Set(Object.keys(jobs).flatMap((id) => doing(id).map(([p]) => p)))], per = 4, n = (order.length - 1) * per + 1, top = 14, gap = (600 - 2 * top) / (n - 1);
  const f = (x) => Number(x.toFixed(1));
  const path = (i) => { const y = top + i * gap, start = f(300 - (y - 300) * 0.2); return `M0 ${start}C210 ${start} 190 ${f(y)} 432 ${f(y)}`; };
  // Light falls across the lines the way it does on brushed metal.
  const shade = (i) => { const t = i / (n - 1), v = Math.round(48 + 150 * (0.5 + 0.5 * Math.sin(t * 13 + 0.9)) ** 1.6); return `rgb(${v},${v},${v})`; };
  const start = new Set(doing("message.send").map(([p]) => p)), cls = (p) => `${start.has(p) ? " on" : ""}${p === "slack" ? " pick" : ""}`;
  let s = "";
  for (let i = 0; i < n; i++) s += `<path class="s" stroke="${shade(i)}" d="${path(i)}"/>`;
  s += '<path class="s" stroke="#555" d="M.5 366V528"/>';
  order.forEach((p, k) => { const y = f(top + k * per * gap); s += `<path class="p${cls(p)}" data-s="${p}" d="${path(k * per)}"/><circle class="${cls(p).trim()}" data-s="${p}" cx="433" cy="${y}" r="2.6"/><text class="lab${cls(p)}" data-s="${p}" x="445" y="${f(y + 4.5)}">${esc(providers[p].name.replace(/ \(.*\)$/, ""))}</text>`; });
  return `<svg class="fan" id="fan" viewBox="0 0 640 600" aria-hidden="true">${s}<path class="spark" d=""/><text class="ask" x="0" y="556">need("message.send")</text></svg>`;
}
const cards = Object.entries(jobs).map(([id, j]) => {
  const names = doing(id).map(([, p]) => p.name.replace(/ \((?!open).*\)$/, "")), title = needs[id].title;
  return `<article class="card" data-group="${j.group}" data-find="${esc(`${id} ${title} ${names.join(" ")}`.toLowerCase())}"><div class="art g-${j.group}" aria-hidden="true"><div>${j.art.map((t) => `<span>${esc(t)}</span>`).join("")}</div></div><span class="tag">${id}</span><h3><a href="services/${slug(id)}/">${esc(title)}</a></h3><p>${esc(names.join(", "))}</p><footer><span>${count(names.length, "service")}</span>${right}</footer></article>`;
}).join("\n    ");
const mcpJson = json({ mcpServers: { need: { command: "npx", args: ["-y", "@uniqueoss/needkit", "mcp"], env: { NEED_CONFIG: "/path/to/need.json" } } } });
const installs = [
  [`npm · ${version} · Node.js 20+`, "JavaScript", "Types are included. No dependencies.", [["npm", "npm install @uniqueoss/needkit"], ["pnpm", "pnpm add @uniqueoss/needkit"], ["Yarn", "yarn add @uniqueoss/needkit"], ["Bun", "bun add @uniqueoss/needkit"]]],
  [`PyPI · ${pyVersion} · Python 3.10+`, "Python", "Works with and without async. No dependencies.", [["pip", "python -m pip install needkit"], ["uv", "uv add needkit"]]],
  ["Terminal · Node.js 20+", "Command line", "The demo needs no account and no key.", [["Demo", "npx @uniqueoss/needkit demo"], ["Set up", "npx @uniqueoss/needkit init message.send"], ["Check keys", "npx @uniqueoss/needkit doctor"], ["Preview", 'npx @uniqueoss/needkit plan message.send to=Ravi text="Order ready"']]],
  ["MCP server", "AI agents", "One tool for each job you set up. Payments stay off.", [["Claude Code", "claude mcp add --env NEED_CONFIG=/path/to/need.json --transport stdio need -- npx -y @uniqueoss/needkit mcp"], ["Other clients", mcpJson]]],
].map(([tag, name, note, list]) => `<div class="pkg"><div><span class="tag">${esc(tag)}</span><h3>${name}</h3><p>${note}</p></div>${tabs(list, `${name} with`)}</div>`).join("\n  ");
const slots = {
  version, right, down, out, cards, install: installs, fan: fan(), jobs: Object.keys(needs).length, services: Object.keys(providers).length,
  strip: Object.entries(providers).sort(([, a], [, b]) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1)).map(([, p]) => `<a href="services/${slug(Object.keys(p.implements)[0])}/">${esc(p.name.replace(/ \(.*\)$/, ""))}</a>`).join(""),
  filters: [["all", "All jobs"], ...Object.entries(groups)].map(([v, t], i) => `<label><input type="radio" name="group" value="${v}"${i ? "" : " checked"}><span>${t}</span></label>`).join(""),
};
const home = readFileSync(join(root, "website/home.html"), "utf8").replaceAll("\r\n", "\n").trimEnd().replace(/\{\{(\w+)\}\}/g, (_, k) => { if (slots[k] === undefined) throw new Error(`website/home.html asks for ${k}`); return slots[k]; });
const [body, script] = home.split(/\n(?=<script )/);
add("index.html", page({ path: "", title: "Need: ask for a result, not an API", description: `One call for messages, email, payment links, AI text and more. ${Object.keys(needs).length} jobs, ${Object.keys(providers).length} services, for JavaScript, Python and AI agents.`, body, light: false }).replace("</body>", () => `${script}\n</body>`));
add("404.html", page({ path: "404", base: "/need/", noindex: true, title: "Page not found | Need", description: "This page does not exist.", body: '<div class="wrap section"><h1 style="font-size:clamp(48px,7vw,96px);letter-spacing:-.07em;line-height:1">Not <em>here.</em></h1><p class="lead">This page does not exist, or it has moved.</p><div class="acts"><a class="btn" href="/need/">Go to Need</a><a class="more" href="/need/docs/">Read the docs</a></div></div>' }));
const paths = [...files.keys()].filter((f) => f.endsWith("index.html")).map((f) => f.slice(0, -10)).sort();
add("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `<url><loc>${URL_BASE}${p}</loc></url>`).join("\n")}\n</urlset>\n`);

for (const dir of ["docs", "services"]) rmSync(join(site, dir), { recursive: true, force: true });
for (const [file, text] of files) { mkdirSync(dirname(join(site, file)), { recursive: true }); writeFileSync(join(site, file), text); }
writeFileSync(join(site, "media/need.svg"), readFileSync(join(root, "docs/need.svg"), "utf8"));
