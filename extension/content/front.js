// Hamsa on HN listing pages: several pages merged into one list, every story scored with no model,
// sorted into keep, maybe, stretch and toss. Tossed stories are hidden but never deleted.
(async () => {
  let T0 = performance.now();
  const H = globalThis.HamsaUI;
  const { h, fill } = H;
  if (!document.getElementById("hnmain")) return H.release();
  // A listing with no stories (an empty page, or a page Hamsa does not know) stays plain HN.
  if (!document.querySelector("tr.athing.submission, tr.athing .titleline")) return H.release();
  let ui;
  try { ui = await H.send({ type: "ui-state" }); } catch (e) { return H.fail(e.message, "ui-state"); }
  if (!ui.layer) return H.release();
  H.applyTheme(ui.theme, ui.font);

  const path = location.pathname.replace(/^\//, "") || "news";
  const NAMES = { news: "Front page", "": "Front page", newest: "New stories", front: "Past front page", ask: "Ask HN", show: "Show HN", best: "Best stories", shownew: "New Show HN" };
  const name = NAMES[path] || "Stories";
  const want = Math.max(1, Math.min(6, ui.scoring?.pages || 5));

  const root = H.mount();
  const status = h("div", { class: "h-loading" }, h("span", { class: "h-spin" }), `Reading page 1 of ${want}…`);
  const main = h("main", { class: "h-main" }, h("h1", { class: "h-h1" }, `${name}, filtered`), status);
  const side = h("aside", { class: "h-side", "aria-label": "Hamsa panels" });
  root.replaceChildren(H.header(ui), h("div", { class: "h-wrap" }, main, side));

  let data;
  try {
    const first = document.documentElement.outerHTML;
    const startMore = document.querySelector("a.morelink")?.getAttribute("href");
    const more = await H.fetchMore(startMore, want - 1, (_, i) => { status.lastChild.textContent = `Reading page ${i + 2} of ${want}…`; }, { cache: true });
    status.lastChild.textContent = "Scoring…";
    T0 = performance.now(); // Health: Hamsa's work from here to drawn (reading HN pages is not counted)
    data = await H.send({ type: "front", pages: [first, ...more], path: location.pathname + location.search });
  } catch (e) {
    return H.fail(e.message, "front");
    return;
  }
  const pagesRead = Math.max(1, new Set(data.stories.map((s) => Math.ceil((s.rank || 1) / 30))).size);

  const show = { keep: true, stretch: true, maybe: true, toss: false };
  let order = ui.order || "hamsa";
  const byId = new Map(data.stories.map((s, i) => [s.id, { s, v: data.verdicts[i] }]));
  const previewSlots = new Map();
  const list = h("div", { class: "h-list h-front-list" });

  // A reading filter, independent of learning, scoring and the bucket controls.
  // Count each merged card once, even if several submissions have the same tag.
  const selected = new Set(ui.focus?.front?.choices || []);
  let only = selected.size > 0 && !!ui.focus?.front?.only;
  const kinds = { ask: "Ask HN", show: "Show HN", tell: "Tell HN", job: "Jobs" };
  const label = (key) => key.startsWith("tag:") ? "#" + key.slice(4) : kinds[key.slice(5)];
  const totals = new Map([...selected].map((key) => [key, 0]));
  for (const item of byId.values()) {
    if (item.v.dupOf) continue;
    const keys = new Set();
    for (const id of [item.s.id, ...(item.v.dups || [])]) {
      const sub = byId.get(id);
      if (!sub) continue;
      if (kinds[sub.s.kind]) keys.add("kind:" + sub.s.kind);
      for (const tag of sub.v.tags || []) if (tag && tag.length <= 252) keys.add("tag:" + tag);
    }
    item.keys = [...keys];
    for (const key of keys) totals.set(key, (totals.get(key) || 0) + 1);
  }
  const matches = (item) => item.keys.some((key) => selected.has(key));
  const matchFlag = (item) => matches(item) ? h("span", { class: "h-flag plain" },
    item.keys.filter((key) => selected.has(key)).map(label).join(" · ")) : null;

  const focusCount = h("span", { class: "h-note", role: "status" });
  const onlyBtn = h("button", { class: "h-chip sub", type: "button", onclick: () => { only = !only; changeFocus(); } }, "Matches only");
  const clearBtn = h("button", { class: "h-btn ghost", type: "button", onclick: () => { selected.clear(); changeFocus(); buttons[0]?.focus(); } }, "Clear");
  // Keep the buttons in place on redraw so keyboard focus stays put.
  const choices = [...totals.keys()].sort((a, b) => Number(selected.has(b)) - Number(selected.has(a)) || totals.get(b) - totals.get(a) || a.localeCompare(b));
  const buttons = choices.map((key) => h("button", { class: "h-chip sub", type: "button", onclick: () => {
    if (selected.has(key)) selected.delete(key);
    else if (selected.size >= 32) return H.toast("Choose up to 32 filters. Remove one to add another.");
    else selected.add(key);
    changeFocus();
  } }));
  const limit = Math.max(8, selected.size);
  const focusTools = h("section", { class: "h-focus-tools", "aria-label": "Story focus", hidden: !choices.length },
    h("div", { class: "h-row" }, h("span", { class: "h-label" }, "Focus"), buttons.slice(0, limit), onlyBtn, clearBtn),
    focusCount,
    choices.length > limit ? h("details", {}, h("summary", {}, `More filters (${choices.length - limit})`), h("div", { class: "h-row" }, buttons.slice(limit))) : null);

  function changeFocus() {
    if (!selected.size) only = false;
    draw();
    H.send({ type: "focus-save", scope: "front", choices: [...selected], only }).catch(() => H.toast("Focus changed for this page only."));
  }

  function updateFocus(items) {
    const counts = new Map();
    for (const item of items) for (const key of item.keys) counts.set(key, (counts.get(key) || 0) + 1);
    buttons.forEach((btn, i) => {
      const key = choices[i];
      btn.textContent = `${label(key)} ${counts.get(key) || 0}`;
      btn.setAttribute("aria-pressed", String(selected.has(key)));
    });
    onlyBtn.disabled = clearBtn.disabled = !selected.size;
    onlyBtn.setAttribute("aria-pressed", String(only));
    focusCount.textContent = selected.size ? `${items.filter(matches).length} of ${items.length} match any of ${selected.size} selected` : "Highlight any selected tag or story type in the open buckets.";
  }

  // ---- letting go, and bringing back ----
  const byScore = (v) => { const sc = data.scoring; return !data.ready ? "maybe" : v.score >= sc.keepAt ? "keep" : v.score >= sc.maybeAt ? "maybe" : "toss"; };
  let gone = 0; // counts up, so the story let go last leads Fading away
  async function setDismissed(item, on) {
    const { s, v } = item;
    const r = await H.send({ type: "dismiss", story: { id: s.id, title: s.title, domain: s.domain }, undo: !on }).catch((e) => ({ error: e.message }));
    if (r.error) return H.toast(r.error);
    v.dismissed = on;
    if (on) { v._was = v.bucket; v._gone = ++gone; v.bucket = "toss"; v.reasons.unshift({ kind: "note", label: "You marked this not for you", points: 0 }); }
    else { v.bucket = v._was || byScore(v); v._gone = 0; v.reasons = v.reasons.filter((x) => x.label !== "You marked this not for you"); }
    data.suggestions = r.suggestions || [];
    if (on) H.toast("Let go", { action: { label: "Undo", run: () => setDismissed(item, false) } }); else H.toast("Brought back");
    draw();
  }
  // A story Hamsa tossed itself comes back for this page only: nothing is taught by rescuing it.
  function bringBack(item) {
    if (item.v.dismissed) return setDismissed(item, false);
    item.v.bucket = "maybe";
    draw();
    H.toast("Brought back to Maybe, on this page only");
  }
  // What was let go or tossed: plain lines beside the list, each fainter than the one above.
  const FADE = 7;
  function fading(part, cls) {
    if (!part.length) return null;
    const rows = part.slice().sort((a, b) => (b.v._gone || 0) - (a.v._gone || 0) || b.v.score - a.v.score).slice(0, FADE);
    return h("section", { class: `h-fading ${cls}`, "aria-label": "Fading away", "data-k": "fading" },
      h("div", { class: "h-label" }, `Fading away · ${part.length}`),
      rows.map((it, i) => h("div", { class: `h-gone${it.v._gone && it.v._gone === gone ? " new" : ""}`, style: `--f:${(0.85 - (i * 0.62) / (FADE - 1)).toFixed(2)}` },
        H.track(h("a", { href: it.s.url, rel: it.s.external ? "noopener noreferrer" : null }, it.s.title), { kind: "story", id: it.s.id, title: it.s.title, url: it.s.url, domain: it.s.domain, tags: it.v.tags, score: it.v.score, bucket: it.v.bucket, page: "front" }, ui),
        h("button", { type: "button", title: "Bring back", "aria-label": `Bring back: ${it.s.title}`, onclick: () => bringBack(it) }, H.icon("up", 14)))),
      h("button", { class: "h-btn ghost", type: "button", onclick: () => { show.toss = true; draw(); } }, part.length > FADE ? `Show all ${part.length}, with reasons` : "Show with reasons"));
  }

  // ---- one story ----
  function storyCard(item) {
    const { s, v } = item;
    const why = h("div", { hidden: true }, H.whyPanel(v, data.scoring));
    // The score line itself opens the reasons: the number is never shown without a way to its why.
    const whyBtn = h("button", { class: "h-why-btn", type: "button", "aria-expanded": "false", title: "Why this score" });
    whyBtn.addEventListener("click", () => { why.hidden = !why.hidden; whyBtn.setAttribute("aria-expanded", String(!why.hidden)); });
    const tags = v.reasons.filter((r) => r.kind === "tag" || r.kind === "near").slice(0, 3);
    const more = v.reasons.length - tags.length;
    const vote = s.voteHref && /auth=/.test(s.voteHref) ? h("button", { class: `h-vote${s.voted ? " on" : ""}`, type: "button", title: "Upvote on HN", "aria-label": "Upvote on HN" }, H.icon("up", 14)) : null;
    vote?.addEventListener("click", async () => {
      if (vote.classList.contains("on")) return;
      try { await fetch(new URL(s.voteHref, location.href).href, { credentials: "include" }); vote.classList.add("on"); s.voted = true; H.dropMore?.(); } catch { return H.toast("The vote did not go through."); }
      // The score stays put: an upvote is one sighting on the trail, not a verdict.
      const r = await H.send({ type: "upvoted", item: { id: s.id, kind: "story", title: s.title, domain: s.domain, url: s.url, threadId: s.id, points: s.points, author: s.by } }).catch(() => ({}));
      const t = r.topic;
      H.toast("Upvoted on HN", { ms: 4200, note: !t ? "Noticed. Nothing moves until a topic gathers a few upvotes." : t.next ? `${t.label}: ${Math.floor(t.evidence)} of ${t.next} towards ${t.nextName}` : `${t.label} now reaches Keep by itself` });
      if (r.trail) { data.trail = r.trail; draw(); }
    });
    const thumbs = H.thumbs({ id: s.id, kind: "story", title: s.title, domain: s.domain, url: s.url, threadId: s.id, points: s.points, author: s.by, tags: v.tags }, v, (next) => {
      const sc = data.scoring;
      if (next === "dislike") { v._was = v._was || v.bucket; v._gone = ++gone; v.bucket = "toss"; }
      else if (next === "like") { v._was = v._was || v.bucket; v.bucket = v.bucket === "stretch" ? "stretch" : "keep"; }
      else v.bucket = v._was || (v.score >= sc.keepAt ? "keep" : v.score >= sc.maybeAt ? "maybe" : "toss");
      draw();
    });
    const dismiss = h("button", { class: "h-ibtn quiet", type: "button", title: v.dismissed ? "Restore this story" : "Not for me: move to toss", "aria-label": v.dismissed ? "Restore this story" : "Not for me" }, H.icon(v.dismissed ? "up" : "hide", 15));
    dismiss.addEventListener("click", () => setDismissed(item, !v.dismissed));
    const entry = (kind) => ({ kind, id: s.id, title: s.title, url: kind === "thread" ? `https://news.ycombinator.com/item?id=${s.id}` : s.url, domain: s.domain, tags: v.tags, score: v.score, bucket: v.bucket, page: "front" });
    const threadUrl = `https://news.ycombinator.com/item?id=${s.id}`;
    const comments = s.kind === "job" ? null : H.track(h("a", { href: `item?id=${s.id}` }, s.comments ? `${s.comments} comments` : "discuss"), entry("thread"), ui);
    const titleA = H.track(h("a", { class: "h-stitle", href: s.url, rel: s.external ? "noopener noreferrer" : null }, s.title), entry("story"), ui);
    const bgStory = h("button", { class: "h-ibtn quiet", type: "button", title: "Open the story in a background tab", "aria-label": "Open the story in a background tab", onclick: () => H.openTab(s.url, false, entry("story")) }, H.icon("bg", 16));
    const bgThread = s.kind === "job" ? null : h("button", { class: "h-ibtn quiet", type: "button", title: "Open the filtered thread in a background tab", "aria-label": "Open the filtered thread in a background tab", onclick: () => H.openTab(threadUrl, false, entry("thread")) }, H.icon("chat", 16));
    const dups = (v.dups || []).map((id) => byId.get(id)).filter(Boolean);
    const also = dups.length ? h("div", { class: "h-also" }, h("span", {}, `Also submitted ${dups.length === 1 ? "once more" : `${dups.length} more times`}:`),
      dups.map(({ s: d }) => h("span", {}, H.track(h("a", { href: `item?id=${d.id}` }, d.title), { kind: "thread", id: d.id, title: d.title, url: `https://news.ycombinator.com/item?id=${d.id}`, domain: d.domain, page: "front" }, ui), ` · ${d.points} points · ${d.comments} comments${d.domain && d.domain !== s.domain ? ` · ${d.domain}` : ""}`))) : null;
    let preview = null;
    if (v.bucket === "stretch" && ui.previews !== false && s.external && s.url) {
      // One slot per story for the life of the page, moved into each redraw (see thread.js).
      const old = previewSlots.get(s.id);
      preview = old ? (old.dataset.dead ? null : old) : H.previewSlot(s.url, { ui, page: "front", title: s.title, threadId: s.id, threadTitle: s.title });
      if (preview) previewSlots.set(s.id, preview);
    }
    const thumbBtns = thumbs;
    for (const b of thumbBtns) b.classList.add("quiet");
    fill(whyBtn,
      H.bar(v.bucket, v.score, data.scoring?.keepAt), h("span", { class: "h-num" }, v.score.toFixed(2)),
      tags.map((r) => h("span", { class: "h-tag", title: r.label }, r.tag)),
      v.blocked ? h("span", { class: "h-flag plain" }, `blocked: ${v.blocked.group}`) : null,
      v.discover ? h("span", { class: "h-flag stretch" }, "new to you") : null,
      v.clusterOf ? h("span", { class: "h-flag plain" }, "same topic as a keep") : null,
      v.flame ? h("span", { class: "h-flag plain", title: "Many comments on few points usually means an argument" }, "flame war") : null,
      v.belowThreshold && !v.flame ? h("span", { class: "h-flag plain" }, "below your threshold") : null,
      v.topic && v.topic.size > 1 && v.topic.status === "returning" ? h("span", { class: "h-flag plain", title: `On the front page for ${v.topic.days} days` }, `returning topic, day ${v.topic.days}`) : null,
      h("span", { class: "h-note" }, why.hidden ? (more > 0 ? `why, and ${more} more signal${more > 1 ? "s" : ""}` : "why") : "hide"));
    whyBtn.addEventListener("click", () => { whyBtn.lastChild.textContent = why.hidden ? (more > 0 ? `why, and ${more} more signal${more > 1 ? "s" : ""}` : "why") : "hide"; });
    // In Hamsa's order the section already names the bucket, so the badge shows only in HN's order.
    return h("article", { class: `h-card${matches(item) ? " h-focus-match" : ""}${v.bucket === "toss" ? " h-dim" : ""}${v.bucket === "stretch" ? " h-stretch-card" : ""}${v.bucket === "maybe" ? " h-maybe-card" : ""}`, id: `hamsa-s-${s.id}`, "data-k": `s${s.id}` },
      h("div", { class: "h-story" },
        h("div", { class: "h-rank", title: "Rank on Hacker News" }, s.rank ? String(s.rank) : ""),
        h("div", { class: "h-sbody" },
          h("div", { class: "h-shead" }, titleA, order === "hn" ? H.badge(v.bucket) : null),
          h("div", { class: "h-meta" },
            matchFlag(item), vote,
            s.domain ? h("a", { href: `from?site=${encodeURIComponent(s.domain)}` }, s.domain) : null,
            s.points ? h("span", {}, `${s.points} points`) : null,
            s.by ? h("span", {}, "by ", h("a", { href: `user?id=${encodeURIComponent(s.by)}` }, s.by)) : null,
            s.ageText ? h("span", {}, s.ageText) : null,
            comments,
            h("span", { class: "h-grow" }),
            h("span", { class: "h-acts" }, bgThread, s.external ? bgStory : null, thumbBtns, dismiss)),
          whyBtn,
          why,
          also,
          preview)));
  }

  // ---- topics: stories on one subject sit together, the best one in full and the rest as rows ----
  function grouped(part) {
    const seen = new Set(), out = [];
    for (const it of part) {
      if (seen.has(it.s.id)) continue;
      const t = it.v.topic;
      const mates = t && t.size > 1 ? part.filter((x) => x.v.topic?.id === t.id && x.s.id !== it.s.id && !seen.has(x.s.id)) : [];
      seen.add(it.s.id);
      if (!mates.length) { out.push(storyCard(it)); continue; }
      for (const m of mates) seen.add(m.s.id);
      const status = t.status === "new" ? "new today" : `returning · day ${t.days}`;
      out.push(h("div", { class: `h-topic${t.status === "new" ? " new" : ""}`, "data-k": `s${it.s.id}` },
        h("div", { class: "h-topic-head" }, h("span", { class: "h-label" }, "Topic"), h("strong", {}, t.label), h("span", { class: "h-note" }, `${mates.length + 1} stories · ${status}`)),
        storyCard(it),
        mates.map(topicRow)));
    }
    return out;
  }
  function topicRow(it) {
    const { s, v } = it;
    const full = h("div", { hidden: true });
    const open = h("button", { class: "h-btn ghost", type: "button", "aria-expanded": "false" }, "Details");
    open.addEventListener("click", () => {
      if (!full.firstChild) full.append(storyCard(it));
      full.hidden = !full.hidden; open.setAttribute("aria-expanded", String(!full.hidden)); open.textContent = full.hidden ? "Details" : "Hide";
    });
    const entry = { kind: "story", id: s.id, title: s.title, url: s.url, domain: s.domain, tags: v.tags, score: v.score, bucket: v.bucket, page: "front" };
    return h("div", { class: `h-trow${matches(it) ? " h-focus-match" : ""}`, id: `hamsa-s-${s.id}` },
      h("div", { class: "h-trow-line" },
        H.bar(v.bucket, v.score, data.scoring?.keepAt),
        matchFlag(it), H.track(h("a", { class: "h-ttitle", href: s.url }, s.title), entry, ui),
        h("span", { class: "h-note" }, [s.domain, s.points ? `${s.points} points` : null].filter(Boolean).join(" · ")),
        s.kind === "job" ? null : H.track(h("a", { class: "h-note", href: `item?id=${s.id}` }, `${s.comments || 0} comments`), { ...entry, kind: "thread", url: `https://news.ycombinator.com/item?id=${s.id}` }, ui),
        open),
      full);
  }

  // ---- list, chips and panels ----
  const RANK = { keep: 0, stretch: 1, maybe: 2, toss: 3 };
  // Every redraw goes through here, so every change moves the same way.
  const past = H.trackPast?.(list, location.pathname, ui.scrollFade !== false);
  const draw = () => (H.flow ? H.flow(list, render) : render());
  let sifting = false;
  function render() {
    const counts = { keep: 0, maybe: 0, stretch: 0, toss: 0 };
    for (const { v } of byId.values()) if (!v.dupOf) counts[v.bucket]++;
    // Duplicate submissions show inside the card that leads them.
    let items = [...byId.values()].filter(({ v }) => !v.dupOf);
    if (order === "hamsa") items.sort((a, b) => RANK[a.v.bucket] - RANK[b.v.bucket] || b.v.score - a.v.score || (b.v.gravity || 0) - (a.v.gravity || 0) || a.s.rank - b.s.rank);
    const enabled = items.filter(({ v }) => show[v.bucket]);
    updateFocus(enabled);
    const visible = only ? enabled.filter(matches) : enabled;
    // In Hamsa's order the page is in sections, Discover first: what you would not have found yourself.
    const SECTION = {
      stretch: ["Discover", "What you would not have known: new to you, and worth a look by HN's own signals."],
      keep: ["Keep", "Matches what you save, open and like."],
      maybe: ["Maybe", "A weaker match. Held, and re-scored when your interests change."],
      toss: ["Toss", "Below the floor, blocked, disliked or dismissed. Logged, and restorable."],
    };
    const out = [];
    if (order === "hamsa") {
      for (const b of ["stretch", "keep", "maybe", "toss"]) {
        const part = visible.filter(({ v }) => v.bucket === b);
        if (!part.length) continue;
        out.push(h("div", { class: `h-section ${b}`, "data-k": `sec-${b}` }, b === "stretch" ? H.icon("compass", 18) : null, h("strong", {}, `${SECTION[b][0]} · ${part.length}`), h("span", {}, SECTION[b][1])));
        out.push(...grouped(part));
      }
    } else out.push(...visible.map(storyCard));
    const faded = order === "hamsa" && !show.toss && !only ? items.filter(({ v }) => v.bucket === "toss") : [];
    if (sifting) out.splice(0, out.length, ...siftRows(items));
    else if (out.length && faded.length) out.push(fading(faded, "below"));
    list.replaceChildren(...(out.length ? out : [h("div", { class: "h-note" }, only ? "No matches in the open buckets. Clear Focus or enable more buckets." : "Nothing in the buckets you chose. Switch on Maybe or Toss above.")]));
    H.pvSweep();
    if (!sifting) past?.sweep();
    const LABEL = { keep: "Keep", stretch: "Discover", maybe: "Maybe", toss: "Toss" };
    chips.replaceChildren(...["stretch", "keep", "maybe", "toss"].map((b) => {
      const c = h("button", { class: `h-chip ${b}`, type: "button", "aria-pressed": String(show[b]) }, `${LABEL[b]} ${counts[b]}`);
      c.addEventListener("click", () => { show[b] = !show[b]; draw(); });
      return c;
    }), h("span", { class: "h-grow" }), pagesSel, orderBtn);
    orderBtn.textContent = order === "hamsa" ? "Order: Hamsa" : "Order: HN";
    drawSide(counts, fading(faded, "beside"));
    drawBanners();
  }
  const orderBtn = h("button", { class: "h-btn", type: "button", title: "Switch between Hamsa's ranking and HN's own order" });
  orderBtn.addEventListener("click", async () => { order = order === "hamsa" ? "hn" : "hamsa"; draw(); await H.send({ type: "set-ui", patch: { order } }).catch(() => {}); });
  const chips = h("div", { class: "h-row" });
  // How many HN pages to merge: more pages, more to choose from.
  const pagesSel = h("select", { class: "h-select", "aria-label": "Pages to merge", title: "How many HN pages to read and merge" },
    [1, 2, 3, 4, 5, 6].map((n) => h("option", { value: String(n) }, `${n} page${n > 1 ? "s" : ""}`)));
  pagesSel.value = String(want);
  pagesSel.addEventListener("change", async () => {
    await H.send({ type: "set-ui", patch: { pages: Number(pagesSel.value) } }).catch(() => {});
    location.reload();
  });
  const banners = h("div", { style: "display:flex;flex-direction:column;gap:10px" });

  function drawBanners() {
    const b = [];
    if (!data.ready) b.push(h("div", { class: "h-banner" }, h("p", {}, "No interests are synced yet, so every story sits in Maybe. Connect Raindrop, your browser bookmarks or your HN favourites in settings."), h("button", { class: "h-btn primary", onclick: () => H.send({ type: "open-settings" }) }, "Open settings")));
    for (const sug of (data.suggestions || []).slice(0, 1)) {
      b.push(h("div", { class: "h-banner" }, h("p", {}, `You dismissed ${sug.count} stories that share "${sug.patterns[0]}". Add a blocklist rule for them?`), h("button", { class: "h-btn", onclick: () => H.send({ type: "open-settings" }) }, "Review in settings")));
    }
    banners.replaceChildren(...b);
  }

  // What your upvotes are teaching Hamsa, and how far along each topic is.
  function trailPanel() {
    if (!data.trail) return null;
    return h("section", { class: "h-panel h-trail" }, h("div", { class: "h-label" }, "Learning from your upvotes"),
      data.trail.map((t) => h("div", { class: "h-trail-row" },
        h("strong", {}, t.label), h("span", { class: "h-note" }, t.next ? `${Math.floor(t.evidence)} of ${t.next}` : "holding"),
        h("button", { type: "button", title: "Forget this topic", "aria-label": `Forget ${t.label}`, onclick: () => H.send({ type: "trail-forget", key: t.key }).then(() => { data.trail = data.trail.filter((x) => x !== t); draw(); H.toast(`Forgot ${t.label}`, { note: "New upvotes on it start from nothing." }); }).catch((e) => H.toast(e.message)) }, H.icon("hide", 12)),
        h("span", { class: "h-steps", role: "img", "aria-label": `Step ${t.step} of 4, ${t.name}` }, [1, 2, 3, 4].map((n) => h("i", { class: n <= t.step ? "on" : null }))),
        h("span", { class: "h-note" }, t.name))),
      h("div", { class: "h-note" }, data.trail.length ? "Each topic climbs as you keep upvoting it, and fades if you stop." : "Upvote stories as usual. A topic starts to count at 3 upvotes and reaches Keep by itself at about 15."));
  }

  function drawSide(counts, faded) {
    const src = (data.sources || []).filter((x) => x.id !== "graph");
    const tagsInUse = (data.sources || []).find((x) => x.id === "graph");
    side.replaceChildren(...[faded, trailPanel(),
      h("section", { class: "h-panel" }, h("div", { class: "h-label" }, "AI usage on this page"), h("div", { class: "h-big" }, "0 tokens"),
        h("div", { class: "h-note" }, `The cheap layer scored all ${data.stories.length} stories on this computer. The model is called only when you press Summarise on a thread.`),
        h("div", { class: "h-sep" }), h("div", { class: "h-kv" }, h("span", {}, "Your keys today"), h("b", {}, H.usageText(data.usage).replace("Today: ", "")))),
      h("section", { class: "h-panel" }, h("div", { class: "h-label" }, "Buckets"),
        h("div", { class: "h-kv" }, h("span", {}, "Keep"), h("b", {}, String(counts.keep))),
        h("div", { class: "h-kv" }, h("span", {}, "Discover (new to you)"), h("b", {}, String(counts.stretch))),
        h("div", { class: "h-kv" }, h("span", {}, "Maybe (held, re-scorable)"), h("b", {}, String(counts.maybe))),
        h("div", { class: "h-kv" }, h("span", {}, "Toss (logged, restorable)"), h("b", {}, String(counts.toss))),
        h("div", { class: "h-sep" }), h("div", { class: "h-note" }, `Scoring rules v${data.rules}. Ceiling ${data.scoring.ceiling} (provisional), keep at ${data.scoring.keepAt}, maybe at ${data.scoring.maybeAt}.`)),
      h("section", { class: "h-panel" }, h("div", { class: "h-label" }, "Interest sources"),
        src.map((x) => h("div", { class: "h-kv" }, h("span", {}, x.name), h("b", { style: `color:var(${x.on ? "--h-keep" : "--h-muted"})` }, x.on ? (x.n != null ? `on · ${H.fmtNum(x.n)}` : "on") : "off"))),
        tagsInUse ? h("div", { class: "h-note" }, `${H.fmtNum(tagsInUse.n)} tags in use for scoring.`) : null,
        h("button", { class: "h-btn", style: "align-self:flex-start", onclick: () => H.send({ type: "open-settings" }) }, "Edit sources and blocklist")),
      h("section", { class: "h-panel" }, h("div", { class: "h-label" }, "More"),
        h("button", { class: "h-btn", style: "align-self:flex-start", onclick: () => H.send({ type: "open-digest" }) }, "Open the daily digest"))].filter(Boolean));
  }

  // The sift, once per tab: the top of Hacker News as it came, for a moment, then what does not matter
  // dissolves and what does rises into place.
  const siftRows = (items) => items.filter(({ s }) => s.rank).sort((a, b) => a.s.rank - b.s.rank).slice(0, 14).map(({ s, v }) =>
    h("div", v.bucket === "toss" ? { class: "h-sift going" } : { class: "h-sift", "data-k": `s${s.id}` }, h("span", { class: "h-rank" }, String(s.rank)), h("span", {}, s.title)));
  function firstDraw() {
    let seen = true;
    try { seen = !!sessionStorage.getItem("hamsa:sifted"); sessionStorage.setItem("hamsa:sifted", "1"); } catch { /* blocked: skip it */ }
    if (seen || !H.flow || H.calm() || order !== "hamsa" || only || scrollY > 200) return render();
    sifting = true;
    render();
    sifting = false;
    setTimeout(draw, 900); // the lines marked "going" have dissolved by then (hamsa.css)
  }

  status.replaceWith(
    h("p", { class: "h-lede" }, `${data.stories.length} stories from ${pagesRead} page${pagesRead > 1 ? "s" : ""} scored on this computer${data.verdicts.some((x) => x.dupOf) ? `, ${data.verdicts.filter((x) => x.dupOf).length} duplicate submissions merged` : ""}. No AI call was made for this view.`),
    banners, chips, focusTools, list);
  firstDraw();
  H.send({ type: "health-page", kind: "front", ms: performance.now() - T0, bgMs: data.bgMs || 0 }).catch(() => {});
  H.watch(ui, (s) => { ui.linkTarget = s.linkTarget; if (s.layer === false) location.reload(); });
})().catch((e) => globalThis.HamsaUI?.fail(e?.message || String(e), "front"));
