// Hamsa on an HN thread: the comment tree, cleaned and scored with no model. Removed comments fold
// into one line that says why; rebuttals deep in a chain stay, with the comment they answer.
// The model is called only when you press Summarise, and the page shows what it was sent and cost.
(async () => {
  let T0 = performance.now();
  const H = globalThis.HamsaUI;
  const { h } = H;
  const id = Number(new URLSearchParams(location.search).get("id"));
  const fat = document.querySelector("table.fatitem");
  if (!id || !fat || !document.getElementById("hnmain")) return H.release();
  // A comment permalink (item?id= of a comment) has no story title: leave it as plain HN.
  if (!fat.querySelector(".titleline")) return H.release();
  let ui;
  try { ui = await H.send({ type: "ui-state" }); } catch (e) { return H.fail(e.message, "ui-state"); }
  if (!ui.layer) return H.release();
  H.applyTheme(ui.theme, ui.font);

  const RULES = {
    unavailable: "Dead, flagged or deleted", downvoted: "Heavily downvoted", abusive: "Insults or swearing",
    flame_chain: "Flame chain, same two people", meta: "About the site, title or paywall", quote_only: "Only quotes its parent",
    short: "Short, no evidence", duplicate: "Near-duplicate of a kept comment", below_floor: "Below your interest floor", budget: "Over the token budget",
  };

  const HELD = ["below_floor", "budget"];
  const root = H.mount();
  const status = h("div", { class: "h-loading" }, h("span", { class: "h-spin" }), "Reading the thread…");
  const main = h("main", { class: "h-main" }, status);
  const side = h("aside", { class: "h-side", "aria-label": "Hamsa panels" });
  root.replaceChildren(H.header(ui, { active: "" }), h("div", { class: "h-wrap" }, main, side));

  // ---- read every page of the thread ----
  const docs = [document];
  let pagesHtml = null; // kept so Summarise never reads the thread from HN again
  let data;
  try {
    const first = document.documentElement.outerHTML;
    const more = await H.fetchMore(document.querySelector("a.morelink")?.getAttribute("href"), 9, (doc) => docs.push(doc));
    status.lastChild.textContent = "Cleaning and scoring…";
    pagesHtml = [first, ...more];
    T0 = performance.now(); // Health: Hamsa's work from here to drawn (reading HN pages is not counted)
    data = await H.send({ type: "thread", id, pages: pagesHtml });
  } catch (e) {
    return H.fail(e.message, "thread");
    return;
  }
  const V = data.verdicts;
  const rows = [];
  const seen = new Set();
  for (const d of docs) {
    for (const row of d.querySelectorAll("tr.athing.comtr")) {
      const cid = Number(row.getAttribute("id"));
      if (seen.has(cid) || !V[cid]) continue;
      seen.add(cid);
      rows.push({ id: cid, row, v: V[cid] });
    }
  }
  const byPath = new Map(rows.map((r) => [r.v.path, r]));
  // One preview slot per link for the life of the page: redraws move it into the new card instead of
  // building and fetching a new one each time (0.5 grew ~0.6 MB of page memory per redraw).
  const slots = new Map();
  const slotFor = (u, make) => {
    const el = slots.get(u);
    if (el && !el.dataset.dead) return el;
    if (el) return null;
    const fresh = make();
    if (fresh) slots.set(u, fresh);
    return fresh;
  };
  // Replies under each comment, counted once (0.5 counted them for every card on every redraw).
  const replyCount = new Map();
  for (const r of rows) {
    const parts = String(r.v.path || "").split(".");
    for (let i = 1; i < parts.length; i++) { const anc = parts.slice(0, i).join("."); replyCount.set(anc, (replyCount.get(anc) || 0) + 1); }
  }

  // ---- story head ----
  const titleA = fat.querySelector(".titleline > a");
  const sub = fat.querySelector(".subline, .subtext");
  const top = fat.querySelector(".toptext");
  const form = fat.querySelector('form[action="comment"]');
  const storyVote = fat.querySelector(`a#up_${id}`);
  const storyHref = titleA?.href || "";
  const head = h("section", { class: "h-card h-story-head", style: "display:flex;flex-direction:column;gap:8px" },
    H.track(h("a", { class: "h-stitle", href: titleA?.getAttribute("href") || `item?id=${id}`, rel: "noopener noreferrer" }, data.title), { kind: "story", id, title: data.title, domain: data.domain, tags: data.context?.tags || [], page: "thread" }, ui),
    h("div", { class: "h-meta" },
      voteBtn(storyVote),
      data.domain ? h("a", { href: `from?site=${encodeURIComponent(data.domain)}` }, data.domain) : null,
      h("span", {}, `${data.points} points`),
      data.author ? h("span", {}, "by ", h("a", { href: `user?id=${encodeURIComponent(data.author)}` }, data.author)) : null,
      sub?.querySelector(".age") ? h("span", {}, `${sub.querySelector(".age").textContent.trim()}`) : null,
      h("span", {}, `${data.funnel.comments} comments`),
      h("span", {}, `thread relevance ${data.threadRelevance.toFixed(2)}`)),
    top ? h("div", { class: "h-toptext" }, top.cloneNode(true)) : null,
    h("div", { class: "h-row" }, h("span", { class: "h-note" }, "This story:"), H.thumbs({ id, kind: "story", title: data.title, domain: data.domain, url: storyHref, threadId: id, points: data.points, author: data.author, excerpt: top?.textContent?.trim().slice(0, 300), tags: data.context?.tags || [] }, { pref: data.storyPref || null })),
    ui.previews !== false && /^https?:/i.test(storyHref) && !/news\.ycombinator\.com/.test(storyHref) ? H.previewSlot(storyHref, { ui, page: "thread", title: data.title, threadId: id, threadTitle: data.title }) : null);
  if (form) {
    const box = h("details", { class: "h-addc" }, h("summary", { class: "h-note", style: "cursor:pointer" }, "Add a comment"));
    box.append(form);
    head.append(box);
  }

  function voteBtn(a) {
    const href = a?.getAttribute("href");
    if (!href || !/auth=/.test(href)) return null;
    const b = h("button", { class: `h-vote${a.classList.contains("nosee") ? " on" : ""}`, type: "button", title: "Upvote on HN", "aria-label": "Upvote on HN" }, H.icon("up", 14));
    b.addEventListener("click", async () => {
      if (b.classList.contains("on")) return;
      try { await fetch(new URL(href, location.href).href, { credentials: "include" }); b.classList.add("on"); H.toast("Upvoted on HN"); } catch { H.toast("The vote did not go through."); }
    });
    return b;
  }

  // ---- summary card ----
  const sumCard = h("section", { class: "h-card h-sum", style: "display:flex;flex-direction:column;gap:10px" });
  const money = (c) => (!c || !c.known ? "price unknown" : c.usd === 0 ? "free (local)" : `$${c.usd < 0.01 ? c.usd.toFixed(4) : c.usd.toFixed(3)} · Rs ${c.inr < 1 ? c.inr.toFixed(2) : c.inr.toFixed(1)}`);
  let current = data.cached;

  function drawSumIdle(err) {
    const sel = h("select", { class: "h-select", "aria-label": "Model for this summary" });
    for (const m of ui.models || []) sel.append(h("option", { value: `${m.providerId}|${m.model}` }, `${m.provider} · ${m.model}`));
    if (ui.model) sel.value = `${ui.model.providerId}|${ui.model.model}`;
    sel.addEventListener("change", async () => {
      const [providerId, ...rest] = sel.value.split("|");
      ui.model = { providerId, model: rest.join("|") };
      await H.send({ type: "set-ui", patch: { active: { providerId, model: rest.join("|") } } }).catch(() => {});
    });
    const est = data.estimate;
    H.fill(sumCard, 
      h("div", { class: "h-row", style: "justify-content:space-between" }, h("div", { class: "h-label" }, "Summary, on request"),
        h("div", { class: "h-row" },
          h("span", { class: "h-tok", title: "Estimated at about four characters per token" }, `about ${H.fmtNum(est?.input ?? data.tokens)} tokens to send`),
          est ? h("span", { class: "h-tok" }, `up to ${H.fmtNum(est.output)} back`) : null,
          est ? h("span", { class: "h-tok" }, `est. ${money(est)}`) : null)),
      h("p", { class: "h-note", style: "margin:0" }, `Only the ${data.funnel.sent} comments that passed cleaning${data.graphReady ? " and your interest floor" : ""} are sent, out of ${data.funnel.comments}.`),
      err ? h("div", { class: "h-err" }, err) : null,
      (ui.models || []).length
        ? h("div", { class: "h-row" }, h("button", { class: "h-btn primary", type: "button", onclick: () => run(false) }, "Summarise"), sel)
        : h("div", { class: "h-row" }, h("span", { class: "h-note" }, "Add a provider and key in settings to summarise."), h("button", { class: "h-btn", onclick: () => H.send({ type: "open-settings" }) }, "Open settings")));
  }

  let busy = false;
  async function run(force) {
    if (busy) return;
    busy = true;
    H.fill(sumCard, h("div", { class: "h-loading", style: "padding:6px 0" }, h("span", { class: "h-spin" }), `Summarising with ${ui.model?.model || "your model"}…`));
    try {
      const r = await H.send({ type: "summarise", id, pages: pagesHtml, providerId: ui.model?.providerId, model: ui.model?.model, force });
      current = r;
      if (r.today) H.setUsage(r.today);
      drawSumResult();
    } catch (e) {
      drawSumIdle(e.message);
    } finally { busy = false; }
  }

  function refsRow(refs) {
    if (!refs?.length) return null;
    return h("div", { class: "h-refs h-note" }, "Comments ", refs.map((r, i) => [i ? ", " : "", h("button", { type: "button", title: "Show this comment", onclick: () => jump(current.ids[r]) }, r)]));
  }
  function tagButtons(tags) {
    return (tags || []).map((t) => {
      const b = h("button", { class: "h-tag", type: "button", "data-s": "0", title: "Tap to boost this tag, again to mute it, again to reset" }, t);
      b.addEventListener("click", async () => {
        const s = (+b.dataset.s + 1) % 3;
        b.dataset.s = String(s);
        const o = await H.send({ type: "feedback", kind: "tag", tag: t, action: ["reset", "boost", "mute"][s] }).catch((x) => ({ note: x.message }));
        H.toast(o.note || t);
      });
      return b;
    });
  }
  function toMarkdown(r) {
    const s = r.summary, L = [`# ${r.title}`, "", s.gist, "", `*Relevance: ${s.relevance_note}*`, ""];
    const link = (refs) => refs.map((x) => `[${x}](https://news.ycombinator.com/item?id=${r.ids[x]})`).join(", ");
    if (s.points.length) { L.push("## Points", ""); for (const p of s.points) L.push(`- **${p.basis.replace("_", " ")}:** ${p.claim} (${link(p.refs)})`, `  - *Why it matters to you:* ${p.why_relevant}`); L.push(""); }
    if (s.disagreements.length) { L.push("## Real disagreements", ""); for (const d of s.disagreements) { L.push(`- **${d.question}**`); for (const x of d.sides) L.push(`  - ${x.position}: ${x.best_case} (${link(x.refs)})`); } L.push(""); }
    if (s.corrections.length) { L.push("## Corrections", ""); for (const c of s.corrections) L.push(`- ${c.claim} → ${c.correction} (${link(c.refs)})`); L.push(""); }
    if (s.links.length) { L.push("## Links that carry evidence", ""); for (const l of s.links) L.push(`- ${l.url}: ${l.why}`); }
    return L.join("\n");
  }
  function drawSumResult() {
    const r = current, s = r.summary;
    const relB = (x) => (x >= 0.55 ? "keep" : x >= 0.2 ? "maybe" : "toss");
    H.fill(sumCard, 
      h("div", { class: "h-row", style: "justify-content:space-between" }, h("div", { class: "h-label" }, `${r.strandLabel ? `Summary of the strand "${r.strandLabel}"` : "Summary"}${r.fromCache ? " (saved copy, no new tokens used)" : ""}`),
        h("div", { class: "h-row" },
          h("span", { class: "h-tok", title: `Hamsa estimated ${H.fmtNum(r.estimateIn)} before the call` }, `sent ${H.fmtNum(r.usage.input)} tokens`),
          h("span", { class: "h-tok", title: "Reported by the provider" }, `received ${H.fmtNum(r.usage.output)} tokens`),
          h("span", { class: "h-tok" }, money(r.cost)))),
      h("p", { class: "h-gist" }, s.gist),
      h("p", { class: "h-note", style: "margin:0" }, `Why it matters to you: ${s.relevance_note}`),
      s.points.map((p) => h("div", { class: "h-point" },
        h("div", { class: "h-row" }, H.badge(relB(p.rel ?? 0), p.rel ?? 0), h("span", { class: "h-flag plain" }, (p.basis || "").replace("_", " "))),
        h("p", {}, p.claim),
        h("p", { class: "why" }, "Why it matters to you: ", p.why_relevant),
        refsRow(p.refs),
        p.tags?.length ? h("div", { class: "h-row" }, h("span", { class: "h-note" }, "Matched on"), tagButtons(p.tags),
          h("button", { class: "h-btn ghost", type: "button", onclick: async (e) => { const o = await H.send({ type: "save-point", id, title: r.title, tags: p.tags, point: p.claim }).catch((x) => ({ note: x.message })); e.target.textContent = o.saved ? "Saved" : "Counted"; H.toast(o.note); } }, "Save to Raindrop")) : null)),
      s.disagreements.length ? h("div", {}, h("h3", {}, "Real disagreements"), s.disagreements.map((d) => h("div", { class: "h-point" }, h("strong", {}, d.question), d.sides.map((x) => h("div", {}, h("strong", {}, x.position.replace(/[.:;,\s]+$/, "")), ": ", x.best_case, " ", refsRow(x.refs)))))) : null,
      s.corrections.length ? h("div", {}, h("h3", {}, "Corrections"), s.corrections.map((c) => h("div", { class: "h-point" }, h("span", {}, c.claim, " → ", c.correction), refsRow(c.refs)))) : null,
      s.links.length ? h("div", {}, h("h3", {}, "Links that carry evidence"), s.links.map((l) => h("div", { class: "h-point" }, H.track(h("a", { href: l.url, rel: "noopener noreferrer", target: "_blank" }, l.url), { kind: "link", id, title: data.title, page: "summary" }, ui), h("span", { class: "h-note" }, l.why)))) : null,
      h("div", { class: "h-row" },
        h("button", { class: "h-btn", type: "button", onclick: async (e) => { await navigator.clipboard.writeText(toMarkdown(r)); e.target.textContent = "Copied"; } }, "Copy as Markdown"),
        h("button", { class: "h-btn", type: "button", onclick: () => run(true) }, "Summarise again"),
        h("span", { class: "h-note" }, `${r.provider} · ${r.model}`)));
  }

  // ---- comments ----
  // Two views. Survivors (the default): one scroll of what survived, best first, each rebuttal placed
  // under the comment it answers. Tree: the thread in place, with folds that say what was hidden and why.
  const show = { keep: true, stretch: true, maybe: true, toss: false, removed: false };
  const forced = new Set();     // comments opened from a fold or a summary reference
  const collapsed = new Set();  // tree: paths whose replies are hidden
  const shut = new Set();       // comments folded to one line
  const openDups = new Set();
  let view = ui.threadView === "tree" ? "tree" : "survivors";
  let sort = ui.threadSort || "best";
  let hideTossed = !!ui.collapseTossed;
  const bodies = new Map();
  const list = h("div", { class: "h-comments" });
  const chips = h("div", { class: "h-row" });
  const controls = h("div", { class: "h-row" });
  const byId = new Map(rows.map((r) => [r.id, r]));
  // Strands (lib/strands.js): the conversations inside the thread, each with a kind and a colour.
  const SUB = data.strands || { groups: [], byBranch: {} };
  const subOf = (r) => SUB.byBranch[r.v.path.split(".")[0]] || null;
  const strandOf = new Map(SUB.groups.map((g) => [g.id, g]));
  const KIND = { debate: "Debate", experience: "Experience", explainer: "Explainer", alternatives: "Alternatives", stance: "Stance", meta: "Meta", discussion: "Discussion" };
  // New since your last visit: HN comment ids only grow, so anything above the highest id you saw is new.
  const lastMax = data.lastVisit?.max || 0;
  const isNew = (r) => !!lastMax && r.id > lastMax;
  let topic = null; // a strand id, "new", or null for everything
  const inTopic = (r) => !topic || (topic === "new" ? isNew(r) : subOf(r) === topic);
  const reading = () => topic && topic !== "other"; // the strand reader is open
  const subChips = h("div", { class: "h-row h-subs" });
  const discStrip = h("div");

  const ancestors = (path) => { const out = []; const p = path.split("."); while (p.length > 1) { p.pop(); out.push(p.join(".")); } return out; };
  const isProtected = (v) => (v.rebuttal || v.answered) && v.bucket !== "removed";
  const baseVisible = (r) => show[r.v.bucket] || isProtected(r.v) || forced.has(r.id);
  const textOf = (r) => (r.row.querySelector(".commtext")?.textContent || "").replace(/\s+/g, " ").trim();
  const clip = (t, n = 170) => (t.length > n ? `${t.slice(0, n).trimEnd()}…` : t);
  const whoOf = (r) => r.row.querySelector('a.hnuser, .comhead a[href^="user?id="]')?.textContent || r.v.author || "[deleted]";


  // Focus is a reading filter over the existing verdicts. Never change the
  // thread, the survivor set used for summaries, or the strand export.
  const categories = [
    ["tags", "My tags", (r) => r.v.tags.length > 0, "Matches a tag in your interests"],
    ["evidence", "Evidence", (r) => r.v.evidence, "Contains a link, code or number. These are clues, not verification."],
    ["rebuttal", "Rebuttals", (r) => r.v.rebuttal, "Challenges its parent and adds detail"],
    ["firstHand", "First-hand", (r) => r.v.firstHand, "Uses language suggesting personal experience"],
    ["op", "Submitter", (r) => r.v.op, "Written by the story submitter"],
  ];
  const saved = ui.focus?.thread;
  const choices = new Set(categories.map(([key]) => key).filter((k) => saved?.choices?.includes(k)));
  let only = !!saved?.only && choices.size > 0;
  let focusJump = null; // allow an explicit jump from a quote or summary
  const matches = (r) => choices.size && categories.some(([key, , test]) => choices.has(key) && test(r));
  const included = (r) => !only || matches(r) || r.id === focusJump;
  const focusNote = h("div", { class: "h-note", role: "status" });
  const focusButtons = categories.map(([key, , , title]) =>
    h("button", { type: "button", class: "h-chip sub", title, onclick: () => {
      choices.has(key) ? choices.delete(key) : choices.add(key);
      updateFocus();
    } }));
  const onlyBtn = h("button", { class: "h-chip sub", type: "button", onclick: () => { only = !only; updateFocus(); } }, "Matches only");
  const clearBtn = h("button", { class: "h-btn ghost", type: "button", onclick: () => {
    choices.clear(); updateFocus(); focusButtons[0].focus();
  } }, "Clear");
  const focusTools = h("section", { class: "h-focus-tools", "aria-label": "Comment focus" },
    h("div", { class: "h-row" }, h("span", { class: "h-label" }, "Focus"), focusButtons, onlyBtn, clearBtn), focusNote);
  function updateFocus() {
    if (!choices.size) only = false;
    focusJump = null;
    cursor = -1;
    draw();
    H.send({ type: "focus-save", scope: "thread", choices: [...choices], only }).catch(() => H.toast("Could not save comment focus"));
  }
  function drawFocus() {
    const pool = rows.filter((r) => inTopic(r) && (reading() ? r.v.bucket !== "removed" :
      baseVisible(r) && (view === "tree" || (!r.v.dupOf && r.v.bucket !== "removed"))));
    categories.forEach(([key, label, test], i) => {
      focusButtons[i].textContent = `${label} ${pool.filter(test).length}`;
      focusButtons[i].setAttribute("aria-pressed", String(choices.has(key)));
    });
    onlyBtn.disabled = clearBtn.disabled = !choices.size;
    onlyBtn.setAttribute("aria-pressed", String(only));
    const count = pool.filter(matches).length;
    focusNote.textContent = choices.size
      ? `${count} of ${pool.length} match any selection. ${!count ? "Clear Focus or change the selection. " : ""}Focus affects reading only. Summaries and exports stay unchanged.`
      : "Select one or more categories to highlight comments.";
  }

  // ---- people's colours, quotes and typography ----
  // Each person gets one bright colour for the whole thread, on their name, on quotes of their words and
  // on the line that says a reply answers them.
  const COLOURS = 8;
  const colourOf = (name) => { let x = 0; for (const ch of String(name || "")) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x % COLOURS; };
  const qvar = (name) => `--q:var(--h-q${colourOf(name)})`;
  const norm = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const topText = norm(top?.textContent || "");
  const titleText = norm(data.title);
  const normMemo = new Map();
  const normOf = (r) => { if (!normMemo.has(r.id)) normMemo.set(r.id, norm(textOf(r))); return normMemo.get(r.id); };
  // Whose words a quote is: the nearest comment above it that contains them, else the story.
  function quotedFrom(r, text) {
    const n = norm(text);
    if (n.length < 8) return null;
    const needle = n.length > 60 ? n.slice(0, 60) : n;
    for (const a of ancestors(r.v.path)) { const p = byPath.get(a); if (p && normOf(p).includes(needle)) return { who: whoOf(p), id: p.id }; }
    if (topText.includes(needle) || titleText.includes(needle)) return { who: data.author || "the story", story: true };
    return null;
  }
  const SMART = [
    [/(^|[\s([{\u2014\u2013-])"/g, "$1\u201c"], [/"/g, "\u201d"],
    [/(\w)'(\w)/g, "$1\u2019$2"], [/(^|[\s([{\u2014\u2013-])'/g, "$1\u2018"], [/'/g, "\u2019"],
    [/\s--\s/g, " \u2013 "], [/(\d)-(\d)/g, "$1\u2013$2"], [/\.\.\./g, "\u2026"],
  ];
  function smarten(node) {
    const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, { acceptNode: (t) => (t.parentElement?.closest("pre, code, a") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    const texts = [];
    while (walk.nextNode()) texts.push(walk.currentNode);
    for (const t of texts) { let v = t.nodeValue; for (const [re, to] of SMART) v = v.replace(re, to); if (v !== t.nodeValue) t.nodeValue = v; }
  }
  // Lines that start with ">" become quote blocks, in the colour of the person quoted, with their name.
  function quoteify(node, r) {
    if (!node.querySelector) return node;
    const kids = [...node.childNodes];
    const firstP = kids.findIndex((n) => n.nodeName === "P" || n.nodeName === "PRE");
    const lead = firstP < 0 ? kids : kids.slice(0, firstP);
    if (lead.some((n) => n.textContent.trim())) { const p = document.createElement("p"); for (const n of lead) p.appendChild(n); node.insertBefore(p, node.firstChild); }
    let prev = null;
    for (const p of [...node.children]) {
      if (p.nodeName !== "P" || !/^\s*(>|&gt;)/.test(p.textContent)) { prev = null; continue; }
      const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) { const t = walk.currentNode; if (t.nodeValue.trim()) { t.nodeValue = t.nodeValue.replace(/^\s*(>\s*)+/, ""); break; } }
      const text = p.textContent;
      const src = quotedFrom(r, text);
      if (prev && prev._src === (src?.who || null)) { const more = document.createElement("p"); while (p.firstChild) more.appendChild(p.firstChild); prev.querySelector(".h-q-text").appendChild(more); p.remove(); continue; }
      const inner = document.createElement("p");
      while (p.firstChild) inner.appendChild(p.firstChild);
      const bq = h("blockquote", { class: `h-q${src ? "" : " anon"}`, style: src ? qvar(src.who) : null },
        h("div", { class: "h-q-who" }, src ? (src.story ? `${src.who}, in the story` : `@${src.who}`) : "Quoted"),
        h("div", { class: "h-q-text" }, inner));
      if (src?.id) { bq.classList.add("link"); bq.title = "Show the comment this quotes"; bq.dataset.jump = String(src.id); }
      bq._src = src?.who || null;
      p.replaceWith(bq);
      prev = bq;
    }
    return node;
  }
  const externalLinks = (r) => [...(r.row.querySelectorAll(".commtext a[href]") || [])].map((a) => a.href).filter((u) => /^https?:/i.test(u) && !/^https?:\/\/news\.ycombinator\.com\//i.test(u));
  // Each linked page gets one preview on the page: in the first comment that links it.
  const previewOwner = new Map();
  if (ui.previews !== false) for (const r of rows) for (const u of externalLinks(r).slice(0, 2)) if (!previewOwner.has(u)) previewOwner.set(u, r.id);

  function body(r) {
    if (!bodies.has(r.id)) {
      const t = r.row.querySelector(".commtext");
      const node = t ? t.cloneNode(true) : h("span", { class: "h-note" }, r.v.bucket === "removed" ? "[dead or deleted]" : "");
      if (t) { quoteify(node, r); smarten(node); }
      bodies.set(r.id, node);
    }
    const node = bodies.get(r.id).cloneNode(true);
    // Links people open from comments are part of the reading log.
    for (const a of node.querySelectorAll?.("a[href]") || []) {
      if (/^https?:/i.test(a.href)) H.track(a, { kind: "link", id: r.id, title: data.title, page: "thread", tags: r.v.tags, score: r.v.score, bucket: r.v.bucket }, ui);
    }
    for (const q of node.querySelectorAll?.("blockquote[data-jump]") || []) q.addEventListener("click", (e) => { if (!e.target.closest("a")) jump(Number(q.dataset.jump)); });
    return node;
  }

  function toggle(r, el) {
    const now = !shut.has(r.id);
    now ? shut.add(r.id) : shut.delete(r.id);
    el.classList.toggle("h-collapsed", now);
    const b = el.querySelector(".h-tog");
    if (b) { b.textContent = now ? "+" : "−"; b.setAttribute("aria-expanded", String(!now)); }
  }

  // A parent in full, above the reply that answers it, with a way one step further up.
  function parentBox(p) {
    const text = h("div", { class: "h-cbody" }, body(p));
    if (ui.bionic) H.bionic?.(text, Number(ui.bionicStrength));
    const g = p.v.parent ? byPath.get(p.v.parent) : null;
    const box = h("div", { class: "h-parent", style: qvar(whoOf(p)) },
      h("div", { class: "h-row" }, h("span", { class: "h-q-who" }, `@${whoOf(p)}`), h("span", { class: "h-note" }, p.row.querySelector(".age")?.textContent?.trim() || ""),
        p.v.bucket === "removed" ? h("span", { class: "h-note" }, `filtered out: ${RULES[p.v.rule]?.toLowerCase() || p.v.rule}`) : null),
      text);
    const wrap = h("div", { class: "h-parents" }, box);
    if (g) {
      const more = h("button", { type: "button", class: "h-up" }, `↑ It answers @${whoOf(g)}`);
      more.addEventListener("click", () => more.replaceWith(parentBox(g)));
      wrap.prepend(more);
    }
    return wrap;
  }

  function card(r, mode, opts = {}) {
    const v = r.v;
    const who = whoOf(r);
    const age = r.row.querySelector(".age")?.textContent?.trim() || "";
    const why = h("div", { hidden: true }, H.whyPanel(v, ui.scoring));
    const whyBtn = h("button", { type: "button" }, "why this score");
    whyBtn.addEventListener("click", () => { why.hidden = !why.hidden; whyBtn.textContent = why.hidden ? "why this score" : "hide reasons"; });
    const kids = opts.flat ? 0 : replyCount.get(v.path) || 0;
    const fold = kids ? h("button", { type: "button" }, collapsed.has(v.path) ? `show replies (${kids})` : `hide replies (${kids})`) : null;
    fold?.addEventListener("click", () => { collapsed.has(v.path) ? collapsed.delete(v.path) : collapsed.add(v.path); draw(); });
    const flags = [
      v.rebuttal ? h("span", { class: "h-flag" }, opts.rebut ? `rebuts @${whoOf(opts.replyTo)}` : "rebuttal, protected") : null,
      v.answered && !v.rebuttal ? h("span", { class: "h-flag plain" }, "answered by a rebuttal") : null,
      (v.reasons || []).some((x) => x.kind === "insider") ? h("span", { class: "h-flag insider", title: "Their own claim, not verified" }, "speaks as its maker") : null,
      v.stretch ? h("span", { class: "h-flag stretch" }, "discover: outside your tags") : null,
      v.rule && v.bucket !== "removed" ? h("span", { class: "h-flag plain" }, `not sent: ${RULES[v.rule]?.toLowerCase() || v.rule}`) : null,
      v.bucket === "removed" ? h("span", { class: "h-flag plain" }, `removed: ${RULES[v.rule]?.toLowerCase() || v.rule}`) : null,
      mode === "context" ? h("span", { class: "h-flag plain" }, "shown for context") : null,
      matches(r) ? h("span", { class: "h-flag" }, categories.filter(([k, , test]) => choices.has(k) && test(r)).map(([, label]) => label).join(" · ")) : null,
      isNew(r) ? h("span", { class: "h-flag new" }, "new since your last visit") : null,
    ];
    const reply = r.row.querySelector('a[href^="reply?"]')?.getAttribute("href") || `reply?id=${r.id}&goto=${encodeURIComponent(`item?id=${id}#${r.id}`)}`;
    // A reply says what it answers, and can open it in full, then the one above that, up to the top.
    let replyTo = null;
    const answers = opts.flat ? (opts.rebut ? null : opts.replyTo) : v.parent && byPath.get(v.parent);
    if (answers) {
      const p = answers;
      const ups = h("div", { class: "h-ups", hidden: true });
      const line = h("span", { class: "h-clip" }, clip(textOf(p), 140));
      const b = h("button", { type: "button", class: "h-up", "aria-expanded": "false" }, "Expand parent");
      b.addEventListener("click", () => {
        if (!ups.firstChild) ups.append(parentBox(p));
        ups.hidden = !ups.hidden;
        line.hidden = !ups.hidden;
        b.textContent = ups.hidden ? "Expand parent" : "Hide parent";
        b.setAttribute("aria-expanded", String(!ups.hidden));
      });
      replyTo = [h("div", { class: "h-replyto", style: qvar(whoOf(p)) }, h("span", { class: "h-q-who" }, `↳ @${whoOf(p)}`), line, b), ups];
    }
    const dups = (v.dups || []).map((x) => byId.get(x)).filter(Boolean);
    const dupBox = dups.length && openDups.has(r.id) ? h("div", { class: "h-dups" }, dups.map((d) => card(d, "removed", { flat: true }))) : null;
    const dupBtn = dups.length ? h("button", { type: "button", onclick: () => { openDups.has(r.id) ? openDups.delete(r.id) : openDups.add(r.id); draw(); } }, openDups.has(r.id) ? "hide similar" : `+${dups.length} similar ${dups.length > 1 ? "comments" : "comment"}`) : null;
    const isShut = shut.has(r.id);
    const tog = h("button", { class: "h-tog", type: "button", title: "Collapse or expand this comment (c)", "aria-expanded": String(!isShut) }, isShut ? "+" : "−");
    const indent = opts.flat ? 0 : Math.min(v.depth, 8) * 20;
    const sk = strandOf.get(subOf(r))?.kind;
    const cls = ["h-c", sk && sk !== "other" ? `k-${sk}` : "", v.stretch ? "h-cdisc" : "", !opts.flat && v.depth ? "h-indent" : "", opts.rebut ? "h-rebut" : "", mode === "context" ? "h-context" : "", mode === "removed" || v.bucket === "removed" ? "h-removed" : "", isShut ? "h-collapsed" : ""].join(" ");
    const el = h("div", { class: cls, "data-k": `c${r.id}`, id: `hamsa-c-${r.id}`, "data-cid": String(r.id), style: `margin-left:${indent}px;padding-left:${!opts.flat && v.depth ? 10 : opts.rebut ? 10 : 0}px` },
      h("div", { class: matches(r) ? "h-card h-focus-match" : "h-card" },
        h("div", { class: "h-chead" },
          h("div", { class: "who" }, tog, voteBtn(r.row.querySelector(`a#up_${r.id}`)), h("a", { class: "h-who", href: `user?id=${encodeURIComponent(who)}`, style: qvar(who) }, h("strong", {}, who)), who === data.author ? h("span", { class: "h-op" }, "OP") : null, h("span", { class: "when" }, age), flags),
          H.badge(v.bucket, v.score)),
        replyTo,
        h("div", { class: "h-preview", title: "Expand" }, clip(textOf(r), 200)),
        h("div", { class: "h-cwrap" }, h("div", {},
          h("div", { class: "h-cbody" }, body(r)),
          mode === "removed" || v.bucket === "removed" ? null : externalLinks(r).filter((u) => previewOwner.get(u) === r.id).slice(0, 2).map((u) => slotFor(u, () => H.previewSlot(u, { ui, page: "thread", threadId: id, threadTitle: data.title, author: who }))),
          v.tags.length ? h("div", { class: "h-row", style: "margin-bottom:6px" }, tagButtons(v.tags)) : null,
          why,
          h("div", { class: "h-cfoot" }, whyBtn, h("a", { href: reply }, "reply"), h("a", { href: `item?id=${r.id}` }, "link"), fold, dupBtn, h("span", { class: "h-grow" }),
            H.thumbs({ id: r.id, kind: "comment", title: clip(textOf(r), 160), excerpt: textOf(r).slice(0, 300), author: who, threadId: id, threadTitle: data.title, url: `https://news.ycombinator.com/item?id=${r.id}`, links: externalLinks(r), tags: v.tags }, prefState(r.id))),
          dupBox))));
    tog.addEventListener("click", () => toggle(r, el));
    el.querySelector(".h-preview").addEventListener("click", () => toggle(r, el));
    return el;
  }

  function foldRow(group) {
    const counts = new Map();
    for (const r of group) { const k = r.v.rule || r.v.bucket; counts.set(k, (counts.get(k) || 0) + 1); }
    const label = [...counts].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${(RULES[k] || (k === "toss" ? "below your interest floor" : k)).toLowerCase()}`).join(", ");
    const minDepth = Math.min(...group.map((r) => r.v.depth));
    const b = h("button", { class: "h-btn", type: "button" }, "Show");
    b.addEventListener("click", () => { for (const r of group) forced.add(r.id); draw(); });
    return h("div", { class: "h-fold", style: `margin-left:${Math.min(minDepth, 8) * 20}px` }, h("span", {}, `${group.length} hidden: ${label}`), b);
  }

  const prefStates = new Map();
  const prefState = (cid) => { if (!prefStates.has(cid)) prefStates.set(cid, { pref: data.prefs?.[cid] || null }); return prefStates.get(cid); };
  const bestKey = (r) => 0.7 * r.v.score + 0.3 * (r.v.quality || 0);
  function survivors() {
    return rows.filter((r) => !r.v.dupOf && r.v.bucket !== "removed" && inTopic(r) && (show[r.v.bucket] || isProtected(r.v) || forced.has(r.id)));
  }
  function survivorsList() {
    const pool = survivors();
    const surv = pool.filter(included);
    const ordered = sort === "thread" ? surv : surv.slice().sort(sort === "relevance" ? (a, b) => b.v.score - a.v.score : (a, b) => bestKey(b) - bestKey(a));
    const inView = new Set(surv.map((r) => r.id));
    const rebutsOf = new Map();
    for (const r of surv) {
      if (!r.v.rebuttal || !r.v.parent) continue;
      const p = byPath.get(r.v.parent);
      if (p && inView.has(p.id)) { if (!rebutsOf.has(p.id)) rebutsOf.set(p.id, []); rebutsOf.get(p.id).push(r); }
    }
    const placed = new Set([...rebutsOf.values()].flat().map((r) => r.id));
    const out = [];
    for (const r of ordered) {
      if (placed.has(r.id)) continue;
      out.push(card(r, "normal", { flat: true, replyTo: r.v.parent ? byPath.get(r.v.parent) : null }));
      // Keep the whole chain when one rebuttal answers another.
      const replies = (rebutsOf.get(r.id) || []).slice().reverse();
      while (replies.length) {
        const rb = replies.pop();
        out.push(card(rb, "normal", { flat: true, rebut: true, replyTo: byPath.get(rb.v.parent) }));
        if (rebutsOf.has(rb.id)) replies.push(...rebutsOf.get(rb.id).slice().reverse());
      }
    }
    if (only) return out;
    const rest = rows.filter(inTopic).length - pool.length;
    if (rest) out.push(h("div", { class: "h-fold" }, h("span", {}, `${rest} more ${rest === 1 ? "comment is" : "comments are"} not in this view: below your interest floor, removed, or near-duplicates folded under the comment they repeat.`), h("button", { class: "h-btn", type: "button", onclick: () => setView("tree") }, "See them in the tree")));
    return out.length ? out : [h("div", { class: "h-note" }, "No comments yet.")];
  }
  function treeList() {
    const visible = new Set(rows.filter((r) => baseVisible(r) && included(r)).map((r) => r.v.path));
    const context = new Set();
    for (const p of visible) for (const a of ancestors(p)) if (!visible.has(a) && byPath.has(a)) context.add(a);
    const hiddenByCollapse = (p) => ancestors(p).some((a) => collapsed.has(a));
    const out = [];
    let group = [];
    let tossedHidden = 0;
    const flush = () => { if (group.length) { if (hideTossed) tossedHidden += group.length; else out.push(foldRow(group)); } group = []; };
    let lastSub = null;
    for (const r of rows) {
      const p = r.v.path;
      if (!inTopic(r) || (only && !visible.has(p) && !context.has(p))) continue;
      if (hiddenByCollapse(p)) continue;
      if (r.v.depth === 0 && !topic && SUB.groups.length) {
        const g = subOf(r);
        if (g && g !== lastSub && g !== "other") { const sg = strandOf.get(g); flush(); out.push(h("div", { class: `h-branch k-${sg.kind}` }, h("span", { class: "h-label" }, KIND[sg.kind] || "Strand"), h("strong", {}, sg.label))); }
        lastSub = g;
      }
      if (visible.has(p)) { flush(); out.push(card(r, forced.has(r.id) && !show[r.v.bucket] && !isProtected(r.v) ? "removed" : "normal")); }
      else if (context.has(p)) { flush(); out.push(card(r, "context")); }
      else group.push(r);
    }
    flush();
    if (only) return out;
    if (hideTossed && tossedHidden) out.push(h("div", { class: "h-fold" }, h("span", {}, `${tossedHidden} tossed or removed comments are collapsed out of the tree.`), h("button", { class: "h-btn", type: "button", onclick: () => setTossed(false) }, "Show their folds")));
    return out.length ? out : [h("div", { class: "h-note" }, "No comments yet.")];
  }

  async function setView(v) { view = v; cursor = -1; draw(); await H.send({ type: "set-ui", patch: { threadView: v } }).catch(() => {}); }
  async function setTossed(on) { hideTossed = on; draw(); await H.send({ type: "set-ui", patch: { collapseTossed: on } }).catch(() => {}); }

  // Comments Discover found: off your usual topics, and worth reading by HN's own signals.
  function drawStrip() {
    const picks = rows.filter((r) => r.v.stretch && inTopic(r) && included(r));
    if (!picks.length) { discStrip.replaceChildren(); return; }
    discStrip.replaceChildren(h("section", { class: "h-dstrip" },
      h("div", { class: "h-dstrip-head" }, H.icon("compass", 16), h("strong", {}, "You wouldn't have found these"), h("span", { class: "h-note" }, "Outside your usual topics, and worth reading by HN's own signals.")),
      picks.map((r) => h("button", { class: "h-dpick", type: "button", onclick: () => jump(r.id) },
        h("span", { class: "h-who", style: qvar(whoOf(r)) }, whoOf(r)),
        h("span", { class: "h-dtext" }, clip(textOf(r), 220)),
        h("span", { class: "h-note" }, (r.v.reasons || []).filter((x) => x.kind === "discover" && x.points).map((x) => x.label).slice(0, 2).join(" · "))))));
  }
  function drawSubs() {
    const newCount = lastMax ? rows.filter((r) => isNew(r) && r.v.bucket !== "removed").length : 0;
    if (!SUB.groups.length && !newCount) { subChips.replaceChildren(); return; }
    const chip = (gid, text, kind) => {
      const c = h("button", { class: `h-chip strand${kind ? ` k-${kind}` : ""}`, type: "button", "aria-pressed": String(topic === gid) }, text);
      c.addEventListener("click", () => openStrand(gid));
      return c;
    };
    subChips.replaceChildren(h("span", { class: "h-label" }, "Strands"), chip(null, "All"),
      ...(newCount ? [chip("new", `New since your last visit · ${newCount}`, "new")] : []),
      ...SUB.groups.map((g) => chip(g.id, g.id === "other" ? `Everything else · ${g.count}` : `${KIND[g.kind] || "Strand"} · ${g.label} · ${g.count}`, g.id === "other" ? null : g.kind)));
  }
  let logTimer = null;
  const loggedStrands = new Set();
  function openStrand(gid) {
    topic = gid; cursor = -1; draw();
    const g = strandOf.get(gid);
    // Which strands you read is a sharper signal than "opened the thread": it goes in the reading log,
    // once per strand per page and only if it stays open for three seconds (stepping through is not reading).
    clearTimeout(logTimer);
    if (g && gid !== "other" && !loggedStrands.has(gid)) logTimer = setTimeout(() => { if (topic !== gid) return; loggedStrands.add(gid); H.send({ type: "opened", entry: { kind: "strand", id, title: data.title, tags: [], strand: { kind: g.kind, label: g.label, terms: g.terms } } }).catch(() => {}); }, 3000);
    window.scrollTo({ top: subChips.getBoundingClientRect().top + window.scrollY - 70, behavior: "auto" });
  }
  // The strand reader: every comment of one strand (or every new one) in thread order, each saying what it answers.
  function readerList() {
    const g = topic === "new" ? null : strandOf.get(topic);
    const items = rows.filter((r) => inTopic(r) && r.v.bucket !== "removed");
    const people = new Set(items.map(whoOf)).size;
    const order = SUB.groups.filter((x) => x.id !== "other").map((x) => x.id);
    const next = g ? order[(order.indexOf(g.id) + 1) % order.length] : order[0];
    const earlier = h("div");
    const btn = (text, fn) => h("button", { class: "h-btn", type: "button", onclick: fn }, text);
    const head = h("section", { class: `h-strand${g ? ` k-${g.kind}` : " k-new"}` },
      h("div", { class: "h-row" },
        h("strong", { class: "h-strand-title" }, g ? `${KIND[g.kind] || "Strand"}: ${g.label}` : "New since your last visit"),
        h("span", { class: "h-note" }, `${items.length} comments from ${people} people, in thread order`),
        h("span", { class: "h-grow" }),
        g ? H.badge(g.relevance >= (ui.scoring?.keepAt ?? 0.55) ? "keep" : g.relevance >= (ui.scoring?.maybeAt ?? 0.2) ? "maybe" : "toss", g.relevance) : null),
      g ? h("div", { class: "h-note" }, `Why a strand: ${g.why.join("; ")}. Its words: ${g.terms.join(", ")}.`) : null,
      h("div", { class: "h-row" },
        g ? btn("Summarise this strand", () => summariseStrand(g)) : null,
        btn("Copy as Markdown", async () => { await navigator.clipboard.writeText(strandMarkdown(g, items)); H.toast("Strand copied as Markdown"); }),
        g ? btn("Earlier on HN", async (e) => { e.target.disabled = true; await drawEarlier(earlier, g); e.target.disabled = false; }) : null,
        next && next !== topic ? btn("Next strand", () => openStrand(next)) : null,
        btn("Back to all comments", () => openStrand(null)),
        h("span", { class: "h-keys" }, h("kbd", {}, "["), " ", h("kbd", {}, "]"), " strands")),
      earlier);
    return [head, ...(items.length ? items.filter(included).map((r) => card(r, "normal", { flat: true, replyTo: r.v.parent ? byPath.get(r.v.parent) : null })) : [h("div", { class: "h-note" }, "Nothing here.")])];
  }
  function strandMarkdown(g, items) {
    const L = [`# ${data.title}`, "", `## ${g ? `${KIND[g.kind] || "Strand"}: ${g.label}` : "New since my last visit"}`, "", `Source: https://news.ycombinator.com/item?id=${id}`, ""];
    for (const r of items) {
      const p = r.v.parent ? byPath.get(r.v.parent) : null;
      L.push(`**${whoOf(r)}**${p ? ` answering ${whoOf(p)}` : ""} ([link](https://news.ycombinator.com/item?id=${r.id}))`, "", textOf(r), "");
    }
    return L.join("\n");
  }
  async function summariseStrand(g) {
    H.fill(sumCard, h("div", { class: "h-loading" }, h("span", { class: "h-spin" }), `Summarising the strand "${g.label}"…`));
    sumCard.scrollIntoView({ block: "start" });
    try {
      const r = await H.send({ type: "summarise", id, pages: pagesHtml, providerId: ui.model?.providerId, model: ui.model?.model, strand: g.id });
      if (r.error) throw new Error(r.error);
      current = { ...r, strandLabel: g.label };
      drawSumResult();
    } catch (e) { drawSumIdle(e.message); }
  }
  async function drawEarlier(box, g) {
    const r = await H.send({ type: "history-strand", id, strand: g.id, terms: g.terms }).catch((e) => ({ error: e.message }));
    if (r.off) return H.fill(box, h("div", { class: "h-note" }, "Turn on HN history in settings (Threads) to see earlier comments on this strand."));
    if (r.error) return H.fill(box, h("div", { class: "h-note" }, r.error));
    H.fill(box, r.items.length ? r.items.map((c) => h("div", { class: "h-earlier" },
      h("div", { class: "h-note" }, h("strong", {}, c.author || "someone"), ` on "${c.storyTitle}", ${new Date(c.at * 1000).toLocaleDateString()}`),
      h("div", {}, c.excerpt),
      h("a", { href: `item?id=${c.id}` }, "Open the comment"))) : h("div", { class: "h-note" }, "Nothing on this strand's words came close enough in earlier HN comments."));
  }
  const past = H.trackPast?.(list, String(id), ui.scrollFade !== false);
  async function setBionic(on) { ui.bionic = on; draw(); H.toast(on ? "Bionic reading on" : "Bionic reading off"); await H.send({ type: "set-ui", patch: { bionic: on } }).catch(() => {}); }
  function draw() {
    drawFocus();
    drawSubs();
    drawStrip();
    const paint = () => list.replaceChildren(...(reading() ? readerList() : view === "survivors" ? survivorsList() : treeList()));
    if (H.flow && list.firstChild) H.flow(list, paint); else paint();
    H.pvSweep();
    past?.sweep();
    H.bionicSweep?.(list, ui.bionic ? Number(ui.bionicStrength) : 0);
    const counts = { keep: 0, stretch: 0, maybe: 0, toss: 0, removed: 0 };
    for (const r of rows) counts[r.v.bucket]++;
    const label = { keep: "Keep", stretch: "Discover", maybe: "Maybe", toss: "Below floor", removed: "Removed" };
    chips.replaceChildren(...Object.keys(counts).filter((b) => counts[b] || b === "keep").map((b) => {
      const c = h("button", { class: `h-chip ${b}`, type: "button", "aria-pressed": String(show[b]) }, `${label[b]} ${counts[b]}`);
      c.addEventListener("click", () => { show[b] = !show[b]; if (!show[b]) forced.clear(); draw(); });
      return c;
    }), h("span", { class: "h-grow" }), h("button", { class: "h-btn", type: "button", onclick: H.showOriginal }, "Show original thread"));
    const seg = h("div", { class: "h-seg", role: "group", "aria-label": "Comment view" },
      [["survivors", "Survivors"], ["tree", "Tree"]].map(([k, t]) => h("button", { type: "button", "aria-pressed": String(view === k), onclick: () => setView(k) }, t)));
    const sortSel = h("select", { class: "h-select", "aria-label": "Order of surviving comments" },
      [["best", "Best: relevance and quality"], ["relevance", "Relevance only"], ["thread", "Thread order"]].map(([k, t]) => h("option", { value: k }, t)));
    sortSel.value = sort;
    sortSel.addEventListener("change", async () => { sort = sortSel.value; draw(); await H.send({ type: "set-ui", patch: { threadSort: sort } }).catch(() => {}); });
    const tossBtn = h("button", { class: "h-btn", type: "button", "aria-pressed": String(hideTossed), onclick: () => setTossed(!hideTossed) }, hideTossed ? "Show tossed folds" : "Collapse tossed threads");
    const all = (on) => { for (const el of list.querySelectorAll(".h-c[data-cid]")) { const r = byId.get(Number(el.dataset.cid)); if (r && shut.has(r.id) !== on) toggle(r, el); } };
    controls.hidden = reading(); // Survivors, Tree and sorting do not apply inside the strand reader
    controls.replaceChildren(seg, view === "survivors" ? sortSel : tossBtn,
      h("button", { class: "h-btn ghost", type: "button", onclick: () => all(true) }, "Collapse all"),
      h("button", { class: "h-btn ghost", type: "button", onclick: () => all(false) }, "Expand all"),
      h("button", { class: "h-btn", type: "button", "aria-pressed": String(!!ui.bionic), title: "Bold the first part of each word (b)", onclick: () => setBionic(!ui.bionic) }, "Bionic reading"),
      h("span", { class: "h-grow" }),
      h("span", { class: "h-keys" }, h("kbd", {}, "j"), " ", h("kbd", {}, "k"), " move · ", h("kbd", {}, "c"), " collapse · ", h("kbd", {}, "p"), " parent · ", h("kbd", {}, "b"), " bionic · ", h("kbd", {}, "["), " ", h("kbd", {}, "]"), " strands"));
  }

  // j / k move between comments, c collapses the current one. Ignored while typing.
  let cursor = -1;
  document.addEventListener("keydown", (e) => {
    if (!document.documentElement.classList.contains("hamsa-on") || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("textarea, input, select, [contenteditable]")) return;
    if (e.key === "[" || e.key === "]") {
      const order = [null, ...SUB.groups.filter((g) => g.id !== "other").map((g) => g.id)];
      if (order.length < 2) return;
      e.preventDefault();
      const i = Math.max(0, order.indexOf(topic));
      return openStrand(order[(i + (e.key === "]" ? 1 : order.length - 1)) % order.length]);
    }
    if (e.key === "b") { e.preventDefault(); return setBionic(!ui.bionic); }
    const cards = [...list.querySelectorAll(":scope > .h-c:not(.h-ghost)")];
    if (!cards.length || !["j", "k", "c", "p"].includes(e.key)) return;
    e.preventDefault();
    // p opens the parent, then the parent above it, one press at a time.
    if (e.key === "p") { const el = cards[cursor]; (el?.querySelector(".h-ups:not([hidden]) .h-up") || el?.querySelector(".h-replyto .h-up"))?.click(); return; }
    if (e.key === "c") { const el = cards[cursor]; const r = el && byId.get(Number(el.dataset.cid)); if (r) toggle(r, el); return; }
    cards[cursor]?.classList.remove("h-current");
    cards[cursor]?.removeAttribute("aria-current");
    cursor = Math.max(0, Math.min(cards.length - 1, cursor + (e.key === "j" ? 1 : -1)));
    const el = cards[cursor];
    el.classList.add("h-current");
    el.setAttribute("aria-current", "true");
    // Focus follows the highlight, so Tab continues from here and screen readers announce the comment.
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
    el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  });

  function jump(cid) {
    if (!cid || !V[cid]) return;
    if (topic && byId.get(cid) && !inTopic(byId.get(cid))) topic = null;
    forced.add(cid);
    focusJump = cid;
    if (view === "survivors" && (V[cid].bucket === "removed" || V[cid].dupOf)) view = "tree";
    for (const a of ancestors(V[cid].path || "")) collapsed.delete(a);
    shut.delete(cid);
    draw();
    const el = document.getElementById(`hamsa-c-${cid}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("h-flash");
    setTimeout(() => el.classList.remove("h-flash"), 2200);
  }

  // ---- side panels ----
  function drawSide() {
    const f = data.funnel, pct = (n) => `${Math.round((n / Math.max(1, f.comments)) * 100)}%`;
    const stage = (label, n, cls) => { const b = h("span", { class: `h-bar ${cls}` }, h("i")); b.firstChild.style.width = pct(n); return h("div", { class: "h-funnel" }, h("div", { class: "h-kv" }, h("span", {}, label), h("b", {}, String(n))), b); };
    const d = data.dropped;
    side.replaceChildren(...[
      h("section", { class: "h-panel" }, h("div", { class: "h-label" }, "What reaches the model"),
        stage("Comments in thread", f.comments, ""), stage("After crust removal", f.afterCrust, ""), stage("After tag match", f.afterTags, "tags"), stage("Sent to the model", f.sent, "sent"),
        h("div", { class: "h-note" }, data.graphReady ? "Comments below your interest floor stay on the page but are not sent." : "No interests synced, so nothing is held back by relevance.")),
      h("section", { class: "h-panel" }, h("div", { class: "h-label" }, "Removed, by rule"),
        Object.entries(RULES).filter(([k]) => d[k] && !HELD.includes(k)).map(([k, label]) => h("div", { class: "h-kv" }, h("span", {}, label), h("b", {}, String(d[k])))),
        Object.keys(RULES).some((k) => d[k] && !HELD.includes(k)) ? null : h("div", { class: "h-note" }, "Nothing was removed."),
        HELD.some((k) => d[k]) ? [h("div", { class: "h-sep" }), h("div", { class: "h-label" }, "Held back from the model, still shown"),
          HELD.filter((k) => d[k]).map((k) => h("div", { class: "h-kv" }, h("span", {}, RULES[k]), h("b", {}, String(d[k]))))] : null,
        h("div", { class: "h-sep" }), h("div", { class: "h-note" }, "Rebuttals, and the comments they answer, are never cut. Every cut is logged and can be shown from the fold where it happened.")),
      ui.previews !== false && !ui.previewAllowed ? h("section", { class: "h-panel" }, h("div", { class: "h-label" }, "Link previews"),
        h("div", { class: "h-note" }, "See a card with the title, picture and summary of every linked page. It needs your permission to read the pages links point to."),
        h("button", { class: "h-btn primary", style: "align-self:flex-start", onclick: () => H.send({ type: "open-settings", section: "s-look" }) }, "Turn on in settings")) : null,
      h("section", { class: "h-panel" }, h("div", { class: "h-label" }, "Score on every comment"),
        h("div", { class: "h-note" }, `Each comment carries its 0 to 1 score, the reasons behind it, its bucket and the rules version (v${data.rules}), so a re-score later needs no new fetching. Depth never lowers a score.`))].filter(Boolean));
  }

  // Before this thread (HN history, settings: Threads). Off by default; the panel stays away until it has something.
  async function drawHistory() {
    const r = await H.send({ type: "history", id }).catch(() => null);
    if (!r || r.off || r.error || (!r.same.length && !r.similar.length)) return;
    const row = (x) => h("div", { class: "h-hist" },
      h("a", { href: `item?id=${x.id}` }, x.title),
      h("div", { class: "h-note" }, `${x.year}, ${x.comments} comments${x.shared?.length ? `; shares ${x.shared.join(", ")}` : ""}${x.tags?.length ? `; your tags ${x.tags.join(", ")}` : ""}`));
    side.prepend(h("section", { class: "h-panel" }, h("div", { class: "h-label" }, "Before this thread"),
      r.same.length ? [h("div", { class: "h-note" }, "Same link"), r.same.map(row)] : null,
      r.similar.length ? [h("div", { class: "h-note" }, "Similar threads"), r.similar.map(row)] : null,
      h("div", { class: "h-note" }, "From the Algolia HN search, re-scored against this thread and your tags.")));
  }

  status.replaceWith(head, sumCard, chips, subChips, focusTools, controls, discStrip, list);
  current ? drawSumResult() : drawSumIdle();
  draw();
  drawSide();
  drawHistory();
  H.send({ type: "health-page", kind: "thread", ms: performance.now() - T0 - (data.waitMs || 0), bgMs: data.bgMs || 0 }).catch(() => {});
  if (location.hash && /^#\d+$/.test(location.hash)) jump(Number(location.hash.slice(1)));
  H.watch(ui, (s) => { ui.linkTarget = s.linkTarget; if (s.layer === false) location.reload(); });
})().catch((e) => globalThis.HamsaUI?.fail(e?.message || String(e), "thread"));
