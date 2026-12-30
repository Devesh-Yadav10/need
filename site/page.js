// Tabs, copy buttons and the menu. Every page works without this file; it only makes them handier.
const menu = document.getElementById("menu");
menu?.addEventListener("click", () => menu.setAttribute("aria-expanded", String(menu.getAttribute("aria-expanded") !== "true")));
menu?.nextElementSibling.addEventListener("click", () => menu.setAttribute("aria-expanded", "false"));
addEventListener("keydown", (e) => { if (e.key === "Escape" && menu?.getAttribute("aria-expanded") === "true") { menu.setAttribute("aria-expanded", "false"); menu.focus(); } });

// On a phone the list of pages starts closed, so the page itself comes first.
if (matchMedia("(max-width: 800px)").matches) document.querySelector(".side")?.removeAttribute("open");

for (const tabs of document.querySelectorAll(".tabs")) {
  const bar = tabs.querySelector(".tabbar"), panels = [...tabs.querySelectorAll(".panel")];
  if (!bar) continue;
  const show = () => { const on = bar.querySelector("input:checked").value; for (const p of panels) p.hidden = p.dataset.tab !== on; };
  bar.hidden = false;
  bar.addEventListener("change", show);
  show();
}

const said = document.getElementById("copied");
for (const box of document.querySelectorAll(".code")) {
  const b = document.createElement("button"), code = box.querySelector("pre");
  b.type = "button";
  b.textContent = "Copy";
  b.setAttribute("aria-label", `Copy: ${code.textContent.trim().split("\n")[0]}`);
  b.addEventListener("click", async () => {
    let word = "Copied";
    try { await navigator.clipboard.writeText(code.textContent.trimEnd()); } catch { getSelection().selectAllChildren(code); word = "Press Ctrl+C"; }
    b.textContent = word;
    if (said) said.textContent = word;
    setTimeout(() => { b.textContent = "Copy"; if (said) said.textContent = ""; }, 1800);
  });
  box.append(b);
}
