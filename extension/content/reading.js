// Two reading aids, shared by the front page and threads. Both only change how things look.
(() => {
  const H = globalThis.HamsaUI;
  if (!H || H.trackPast) return;

  // ---- what you have scrolled past fades ----
  // It happens while the item is still in view, so you see it settle behind you.
  // An item counts as passed when its end rises past a line a little above the middle of the window, after at least 0.6 s on
  // screen, so a jump over forty comments does not mark them as read. It stays faded for this tab, which
  // shows where you had got to when you scroll back or return from a thread. One observer, no scroll events.
  const LINE = 0.42, DWELL = 600, KEEP = 600;
  function trackPast(list, name, on = true) {
    const key = `hamsa:past:${name}`;
    let past = new Set();
    try { past = new Set(JSON.parse(sessionStorage.getItem(key) || "[]")); } catch { /* blocked: this page only */ }
    addEventListener("pagehide", () => { try { sessionStorage.setItem(key, JSON.stringify([...past].slice(-KEEP))); } catch { /* full or blocked */ } });
    let io = null;
    const since = new Map();
    const seen = (entries) => {
      for (const e of entries) {
        const k = e.target.dataset.k;
        if (e.isIntersecting) { if (!since.has(k)) since.set(k, e.time); continue; }
        const from = since.get(k);
        since.delete(k);
        if (from != null && e.rootBounds && e.boundingClientRect.bottom <= e.rootBounds.top + 1 && e.time - from >= DWELL) { past.add(k); e.target.classList.add("h-past"); }
      }
    };
    return {
      // After each redraw: the new elements are watched, and the ones already passed fade at once.
      sweep() {
        io?.disconnect();
        since.clear();
        if (!on || typeof IntersectionObserver === "undefined") return;
        io = new IntersectionObserver(seen, { rootMargin: `-${LINE * 100}% 0px 0px 0px` });
        for (const el of list.children) if (/^[sc]\d/.test(el.dataset.k || "")) { el.classList.toggle("h-past", past.has(el.dataset.k)); io.observe(el); }
      },
    };
  }

  // ---- bionic reading: the first part of each word in bold (as in Pravaha) ----
  // strength 1 to 5. Code, links and quoted addresses are left alone, and so are scripts without letters
  // a to z. The words themselves never change, so copying and searching work as before.
  const SHARE = [0, 0.3, 0.4, 0.5, 0.6, 0.7];
  const WORD = /[A-Za-z\u00c0-\u024f]+(?:['\u2019][A-Za-z]+)?/g;
  const boldLength = (n, strength) => (n <= 3 ? 1 : Math.min(n - 1, Math.round(n * (SHARE[strength] || 0.5))));
  function bionic(node, strength) {
    if (!SHARE[strength] || node.dataset.bionic) return;
    node.dataset.bionic = strength;
    const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, { acceptNode: (t) => (t.parentElement?.closest("pre, code, a, .h-q-who") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    const texts = [];
    while (walk.nextNode()) if (/[A-Za-z]/.test(walk.currentNode.nodeValue)) texts.push(walk.currentNode);
    for (const t of texts) {
      const out = document.createDocumentFragment(), s = t.nodeValue;
      let at = 0;
      for (const m of s.matchAll(WORD)) {
        const n = boldLength(m[0].length, strength);
        if (m.index > at) out.append(s.slice(at, m.index));
        const b = document.createElement("b");
        b.textContent = m[0].slice(0, n);
        out.append(b);
        at = m.index + n;
      }
      out.append(s.slice(at));
      t.replaceWith(out);
    }
  }
  // Only comments near the window are worked on, so a 700-comment thread costs no more than a short one.
  let near = null;
  function bionicSweep(root, strength) {
    near?.disconnect();
    near = null;
    if (!SHARE[strength] || typeof IntersectionObserver === "undefined") return;
    near = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { near.unobserve(e.target); bionic(e.target, strength); } }, { rootMargin: "800px 0px" });
    for (const el of root.querySelectorAll(".h-cbody")) near.observe(el);
  }

  Object.assign(H, { trackPast, bionic, bionicSweep, boldLength });
})();
