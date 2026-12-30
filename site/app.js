// The home page: the service fan, the job finder and the playground, which runs the real Need engine.
import { Need } from "./need/core.js";
import { NeedError, TransportError } from "./need/errors.js";

const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const still = matchMedia("(prefers-reduced-motion: reduce)");
const registry = await (await fetch(new URL("./need/registry.json", import.meta.url))).json();
const nameOf = (id) => registry.providers[id].name;

// Moving strip. The second copy makes the loop seamless and is hidden from screen readers and the Tab key.
const track = $("track"), copy = track.firstElementChild.cloneNode(true);
copy.setAttribute("aria-hidden", "true");
for (const a of copy.children) a.tabIndex = -1;
if (!still.matches) track.append(copy);
$("motion").addEventListener("click", (e) => {
  const paused = track.classList.toggle("still");
  e.currentTarget.setAttribute("aria-pressed", String(paused));
  e.currentTarget.querySelector("path").setAttribute("d", paused ? "M7 4l9 6-9 6z" : "M7 4v12M13 4v12");
  if (paused) stopFan(); else playFan();
});

// The fan shows which services can do a job, one job at a time.
const fan = $("fan"), spark = fan.querySelector(".spark"), ask = fan.querySelector(".ask");
const tour = ["message.send", "email.send", "payment.link", "text.generate", "sms.send", "web.search", "text.translate", "weather.now", "issue.create"];
const first = { "message.send": "slack", "email.send": "resend", "payment.link": "razorpay", "text.generate": "openai", "web.search": "brave" };
let at = 0, timer;
function light(need) {
  const ids = Object.keys(registry.providers).filter((id) => registry.providers[id].implements[need]), pick = first[need] ?? ids[0];
  ask.textContent = `need("${need}")`;
  for (const e of fan.querySelectorAll("[data-s]")) { e.classList.toggle("on", ids.includes(e.dataset.s)); e.classList.toggle("pick", e.dataset.s === pick); }
  const path = fan.querySelector(`path[data-s="${pick}"]`);
  spark.setAttribute("d", path.getAttribute("d"));
  spark.style.setProperty("--end", String(-Math.ceil(path.getTotalLength())));
  spark.classList.remove("go");
  void spark.getBoundingClientRect(); // restarts the animation
  if (!still.matches) spark.classList.add("go");
}
function stopFan() { clearInterval(timer); timer = undefined; }
function playFan() { if (!timer && !still.matches && !track.classList.contains("still")) timer = setInterval(() => light(tour[(at = (at + 1) % tour.length)]), 3400); }
new IntersectionObserver(([e]) => (e.isIntersecting ? playFan() : stopFan())).observe(fan);

// Job finder
const cards = [...document.querySelectorAll("#cards [data-find]")];
function filter() {
  const group = document.querySelector("[name=group]:checked").value, words = $("find").value.toLowerCase().split(/\s+/).filter(Boolean);
  let n = 0;
  for (const c of cards) { const on = (group === "all" || c.dataset.group === group) && words.every((w) => c.dataset.find.includes(w)); c.hidden = !on; n += on; }
  $("none").hidden = n > 0;
  $("add").hidden = n === 0;
  $("found").textContent = `${n} ${n === 1 ? "job" : "jobs"} shown`;
}
$("tools").hidden = false;
$("tools").addEventListener("input", filter);
filter();
$("found").textContent = "";

// Playground
const jobs = {
  "message.send": { who: ["slack", "telegram"], input: { to: "Ravi", text: "Order ready" }, good: "The message was delivered", twice: "Ravi could get the message twice" },
  "web.search": { who: ["brave", "tavily"], input: { query: "monsoon forecast" }, good: "The results came", twice: "" },
  "payment.link": { who: ["razorpay"], input: { amount: 50000, currency: "INR", description: "Order 12" }, good: "The payment page was created", twice: "there could be two payments for one order" },
};
const words = { ok: "Done", network: "Offline, so it surely did nothing", auth_failed: "Refused the key, so it did nothing", timeout: "No answer. It may have acted" };
const bands = { ok: "ok", network: "offline", auth_failed: "key refused", timeout: "no answer" };
const example = (id, need) => { const r = registry.providers[id].implements[need].tests[0].response; return { status: r.status, headers: {}, text: JSON.stringify(r.json) }; };
const print = (v) => JSON.stringify(v, null, 2).replace(/\{\s+"provider": ("[^"]+"),\s+"code": ("[^"]+")\s+\}/g, '{ "provider": $1, "code": $2 }');
const brief = (list) => list.map(({ provider, code }) => ({ provider, code }));
let run = 0;

async function play() {
  const mine = ++run, need = document.querySelector("[name=job]:checked").value, fault = document.querySelector("[name=fault]:checked").value, job = jobs[need];
  const engine = new Need({ registry, config: { use: { [need]: job.who }, policy: { retries: 0 }, aliases: { contacts: { Ravi: { slack: "U1", telegram: "77" } } } },
    secret: (name) => (/WEBHOOK/.test(name) ? "" : "example"),
    transports: { http: async ({ url }) => {
      const id = job.who.find((w) => registry.providers[w].hosts.includes(new URL(url).host));
      if (id === job.who[0]) {
        if (fault === "down") throw new TransportError("network", "could not reach the provider", false);
        if (fault === "lost") throw new TransportError("timeout", "no full reply in time", true);
        if (fault === "key") return { status: 401, headers: {}, text: "{}" };
      }
      return example(id, need);
    } } });
  let result, error;
  try { result = await engine.call(need, job.input); } catch (e) { if (!(e instanceof NeedError)) throw e; error = e; }
  if (mine !== run) return;
  const tries = (result ?? error).attempts;
  const hop = (id, band, name, text, cls) => { const e = $(id); e.className = `hop ${cls}`; e.replaceChildren(el("div", band, "band"), el("b", name), el("small", text)); };
  hop("n0", "need()", "Your app", need, "");
  [0, 1].forEach((i) => {
    const id = job.who[i], t = tries.find((x) => x.provider === id);
    if (!id) hop("n2", "none", "No second service", "Money never moves to another service", "idle");
    else if (!t) hop(`n${i + 1}`, "not asked", nameOf(id), error ? "Need stopped before this" : "Not needed", "idle");
    else hop(`n${i + 1}`, bands[t.code], nameOf(id), words[t.code], t.code === "ok" ? "good" : "bad");
  });
  const say = $("say");
  if (result) {
    const why = tries.length < 2 ? "" : need === "web.search" ? " Asking again is always safe for a search." : ` ${nameOf(job.who[0])} surely did nothing, so trying the second service was safe.`;
    say.replaceChildren(el("b", "Done. ", "fine"), `${job.good} by ${nameOf(result.provider)}.${why}`);
    $("got").textContent = print({ output: result.output, provider: result.provider, attempts: brief(result.attempts) });
  } else {
    say.replaceChildren(el("b", "Stopped. "), error.outcome === "unknown" ? `It may have worked, so ${job.twice} if Need tried again. Your code can check first.` : "Nothing happened, so your code can safely try again later.");
    $("got").textContent = print({ code: error.code, outcome: error.outcome, provider: error.provider, attempts: brief(error.attempts) });
  }
}
$("try").addEventListener("change", (e) => { if (e.target.name === "job" || e.target.name === "fault") play(); });
play();

// A real request. Both services are free, need no key and allow calls from a browser.
$("live").addEventListener("submit", async (e) => {
  e.preventDefault();
  const out = $("rate"), button = e.target.querySelector("button"), { from, to } = Object.fromEntries(new FormData(e.target));
  if (from === to) { out.textContent = "Choose two different currencies."; return; }
  const engine = new Need({ registry, config: { use: { "currency.rate": ["frankfurter", "exchangerate-api"] }, policy: { retries: 0, timeoutMs: 8000 } }, secret: () => undefined,
    transports: { http: async ({ method, url, timeoutMs }) => {
      try { const r = await fetch(url, { method, signal: AbortSignal.timeout(timeoutMs), referrerPolicy: "no-referrer" }); return { status: r.status, headers: Object.fromEntries(r.headers), text: await r.text() }; }
      catch (err) { throw new TransportError(err.name === "TimeoutError" ? "timeout" : "network", "no reply", true); }
    } } });
  button.disabled = true;
  out.textContent = "Asking…";
  try {
    const r = await engine.call("currency.rate", { from, to });
    out.textContent = `1 ${from} = ${r.output.rate} ${to}, by ${nameOf(r.provider)} in ${Math.round(r.durationMs)} ms${r.attempts.length > 1 ? ". The first service failed" : ""}`;
  } catch (err) { out.textContent = err instanceof NeedError ? "Neither service answered. Please try again in a moment." : "Something went wrong on this page."; }
  button.disabled = false;
});
