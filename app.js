const $ = id => document.getElementById(id);
const saved = () => { try { return JSON.parse(localStorage.getItem("lsatlookup") || "{}"); } catch { return {}; } };
const status = (t, err) => { $("status").textContent = t; $("status").className = err ? "err" : ""; };
let busy = false;

/* ---------- input ---------- */
const drop = $("drop");
["dragenter", "dragover"].forEach(e => drop.addEventListener(e, ev => { ev.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(e => drop.addEventListener(e, ev => { ev.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => { const f = [...e.dataTransfer.files].find(f => f.type.startsWith("image/")); if (f) run(f); });
drop.addEventListener("click", e => { if (e.target === drop || e.target.tagName === "P") $("up").click(); });
drop.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("up").click(); } });
for (const id of ["cam", "up"]) $(id).addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; if (f) run(f); });
document.addEventListener("paste", e => {
  const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith("image/"));
  if (it) { e.preventDefault(); run(it.getAsFile()); }
});
$("pasteBtn").addEventListener("click", async () => {
  try {
    for (const item of await navigator.clipboard.read()) {
      const t = item.types.find(t => t.startsWith("image/"));
      if (t) return run(await item.getType(t));
    }
    status("No image on the clipboard. Copy a screenshot first.", true);
  } catch { status("Clipboard access was blocked. Press Ctrl/Cmd+V instead.", true); }
});

/* ---------- settings ---------- */
$("openSettings").onclick = () => { $("proxy").value = saved().proxy || ""; $("dlg").showModal(); };
$("cfgForm").addEventListener("submit", e => {
  if (e.submitter?.value === "save") localStorage.setItem("lsatlookup", JSON.stringify({ proxy: $("proxy").value.trim() }));
});

/* ---------- network ---------- */
// Fetch a page as text through the first proxy that answers.
async function proxied(url) {
  const list = [saved().proxy, ...DEFAULTS.proxies].filter(Boolean);
  for (const p of list) {
    try {
      const r = await fetch(p + encodeURIComponent(url), { signal: AbortSignal.timeout(12000) });
      if (r.ok) return await r.text();
    } catch {}
  }
  throw new Error("proxy");
}
const parseHTML = s => new DOMParser().parseFromString(s, "text/html");

function parseDDG(html) {
  const doc = parseHTML(html), out = [];
  const results = doc.querySelectorAll(".result");
  if (!results.length && /anomaly|captcha/i.test(html)) throw new Error("blocked");
  for (const r of results) {
    const a = r.querySelector("a.result__a"); if (!a) continue;
    let href = a.getAttribute("href") || "";
    try { const u = new URL(href, "https://duckduckgo.com"); href = u.searchParams.get("uddg") || u.href; } catch { continue; }
    out.push({ link: href, title: a.textContent.trim(), snippet: r.querySelector(".result__snippet")?.textContent.trim() || "" });
  }
  return out;
}

function parseBing(html) {
  const doc = parseHTML(html), out = [];
  for (const r of doc.querySelectorAll("li.b_algo")) {
    const a = r.querySelector("h2 a"); if (!a) continue;
    let href = a.getAttribute("href") || "";
    try {
      const u = new URL(href);
      if (/bing\.com$/.test(u.hostname) && u.pathname.startsWith("/ck/a")) {
        const v = (u.searchParams.get("u") || "").slice(2).replace(/-/g, "+").replace(/_/g, "/");
        href = atob(v + "=".repeat((4 - v.length % 4) % 4));
      }
      new URL(href);
    } catch { continue; }
    out.push({ link: href, title: a.textContent.trim(), snippet: r.querySelector(".b_caption p")?.textContent.trim() || "" });
  }
  return out;
}

// Keyless search: a site-restricted query sent to DuckDuckGo, then Bing, via proxy.
async function search(site, q) {
  const engines = [["https://html.duckduckgo.com/html/?q=", parseDDG], ["https://www.bing.com/search?q=", parseBing]];
  let reached = false;
  for (const [base, parse] of engines) {
    try {
      const results = parse(await proxied(base + encodeURIComponent(`site:${site} ${q}`)));
      reached = true;
      const hits = results.filter(x => { try { return new URL(x.link).hostname.endsWith(site); } catch { return false; } });
      if (hits.length) return hits.slice(0, 3);
    } catch {}
  }
  if (!reached) throw new Error("Search is unavailable right now (the public proxies may be busy). Wait a moment and try again, or add your own proxy in Settings.");
  return [];
}

/* ---------- pipeline ---------- */
async function run(file) {
  if (busy) return;
  busy = true; $("out").replaceChildren();
  const img = $("preview"); img.src = URL.createObjectURL(file); img.style.display = "block";
  try {
    status("Reading the question…");
    const { data } = await Tesseract.recognize(file, "eng", { logger: m => { if (m.status === "recognizing text") status(`Reading the question… ${Math.round(m.progress * 100)}%`); } });
    const q = buildQuery(data.text);
    if (!q) throw new Error("Couldn't read any text. Try a sharper, straighter image.");
    status("Finding matches…");
    const [hacks, sage] = await Promise.all([search("lsathacks.com", q), search("7sage.com", q)]);
    status("");
    await showHacks(hacks[0]);
    showSage(sage[0]);
  } catch (e) { status(e.message || "Something went wrong.", true); }
  busy = false;
}

// Stem plus up to 20 characters of each answer choice. Never shown to the user.
function buildQuery(raw) {
  const lines = raw.replace(/-\n(?=[a-z])/g, "").split("\n").map(s => s.replace(/\s+/g, " ").trim()).filter(Boolean);
  const mark = /^[\(\[]?[A-E][\)\]\.]\s*\S/;
  const idx = lines.map((l, i) => mark.test(l) ? i : -1).filter(i => i >= 0);
  let stemLines, choices;
  if (idx.length >= 3) { stemLines = lines.slice(0, idx[0]); choices = idx.map(i => lines[i].replace(/^[\(\[]?[A-E][\)\]\.]\s*/, "")); }
  else { stemLines = lines.slice(0, -5); choices = lines.slice(-5).map(l => l.replace(/^[^A-Za-z0-9]+/, "")); }
  let stem = stemLines.join(" ");
  if (stem.length > 200) stem = stem.slice(0, 120) + " " + stem.slice(-80);
  return (stem + " " + choices.map(c => c.slice(0, 20)).join(" ")).replace(/[“”"]/g, "").replace(/\s+/g, " ").trim();
}

/* ---------- rendering ---------- */
function card(title, source) {
  const s = document.createElement("section"); s.className = "res";
  const h = document.createElement("h2"); h.textContent = title;
  const p = document.createElement("p"); p.className = "src"; p.append(source);
  s.append(h, p); $("out").append(s); return s;
}
function linkTo(href, text) { const a = document.createElement("a"); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = text; return a; }

async function showHacks(hit) {
  if (!hit) { card("LSAT Hacks", "No matching explanation found."); return; }
  const s = card("LSAT Hacks", linkTo(hit.link, hit.title || hit.link));
  const body = document.createElement("div"); body.className = "body"; s.append(body);
  try {
    const doc = parseHTML(await proxied(hit.link));
    const root = doc.querySelector(".entry-content, article, main") || doc.body;
    const frag = clean(root, hit.link, { n: 6000 });
    if (!frag.textContent.trim()) throw 0;
    body.append(frag);
    const more = document.createElement("p"); more.append(linkTo(hit.link, "Read the full page on LSAT Hacks")); body.append(more);
  } catch {
    body.textContent = hit.snippet || "Couldn't load the explanation here.";
    const p = document.createElement("p"); p.append(linkTo(hit.link, "Open the explanation on LSAT Hacks")); body.append(p);
  }
}

function showSage(hit) {
  const s = card("7Sage", hit ? linkTo(hit.link, hit.title || hit.link) : "No matching page found.");
  if (hit && hit.snippet) { const p = document.createElement("p"); p.textContent = hit.snippet; s.append(p); }
}

// Whitelist sanitizer for fetched HTML
const KEEP = new Set(["P", "UL", "OL", "LI", "STRONG", "B", "EM", "I", "H2", "H3", "H4", "BLOCKQUOTE", "BR", "A"]);
const DROP = new Set(["SCRIPT", "STYLE", "NAV", "FORM", "IFRAME", "SVG", "NOSCRIPT", "BUTTON", "ASIDE", "FOOTER", "HEADER", "INPUT", "SELECT", "TEXTAREA", "IMG", "PICTURE", "VIDEO", "FIGURE"]);
function clean(node, base, budget) {
  const out = document.createDocumentFragment();
  for (const c of node.childNodes) {
    if (budget.n <= 0) break;
    if (c.nodeType === 3) { const t = c.textContent; if (t.trim() || out.childNodes.length) { out.append(t); budget.n -= t.length; } continue; }
    if (c.nodeType !== 1 || DROP.has(c.tagName)) continue;
    const inner = clean(c, base, budget);
    if (KEEP.has(c.tagName)) {
      const el = document.createElement(c.tagName.toLowerCase());
      if (c.tagName === "A") {
        try { const u = new URL(c.getAttribute("href"), base); if (/^https?:$/.test(u.protocol)) { el.href = u.href; el.target = "_blank"; el.rel = "noopener noreferrer"; } } catch {}
      }
      el.append(inner); out.append(el);
    } else out.append(inner);
  }
  return out;
}
