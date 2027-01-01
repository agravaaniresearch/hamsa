// Hamsa's movement, all of it in this file. Nothing here decides anything: it only animates a change
// that has already been made. If this file is missing, or your system asks for reduced motion, every
// change is instant and nothing else differs.
(() => {
  const H = globalThis.HamsaUI;
  if (!H || H.flow) return;
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !Element.prototype.animate;
  const SPRING = "cubic-bezier(.22, 1.1, .36, 1)"; // settles with a slight overshoot
  const MAX = 14; // items animated per change: what fits on a screen, however long the list is

  // Run change(), which may rebuild the list, then animate from where things were to where they are.
  // Children are matched by data-k. Kept items glide, new ones surface, missing ones dissolve.
  function flow(list, change) {
    if (calm()) return change();
    const near = (r) => r.bottom > -60 && r.top < innerHeight + 60;
    const before = new Map();
    for (const el of list.children) if (el.dataset.k) before.set(el.dataset.k, { el, r: el.getBoundingClientRect() });
    change();
    const base = list.getBoundingClientRect();
    // Read every position first, then animate, so the browser lays the page out only once.
    const now = [...list.children].filter((el) => el.dataset.k).map((el) => ({ el, k: el.dataset.k, r: el.getBoundingClientRect() }));
    const here = new Set(now.map((x) => x.k));
    let moved = 0, entered = 0, left = 0;
    // When something leaves, the rest wait a beat, so the gap is seen before it closes.
    const wait = [...before].some(([k, { r }]) => !here.has(k) && near(r)) ? 170 : 0;
    for (const { el, k, r } of now) {
      const was = before.get(k)?.r;
      if (was && (near(was) || near(r))) {
        const cap = innerHeight * 0.7;
        const dx = was.left - r.left, dy = Math.max(-cap, Math.min(cap, was.top - r.top));
        if ((Math.abs(dx) > 1 || Math.abs(dy) > 1) && moved++ < MAX) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 560, delay: wait, easing: SPRING, fill: "backwards" });
      } else if (!was && near(r) && entered < MAX) {
        el.animate([{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }], { duration: 480, delay: wait + 30 * entered++, easing: SPRING, fill: "backwards" });
      }
    }
    const aside = innerWidth > 900 ? "translateX(56px)" : "translateY(14px)"; // towards Fading away
    for (const [k, { el, r }] of before) {
      if (here.has(k) || !near(r) || left++ >= MAX) continue;
      // The old element, out of the flow and out of reach, fades where it stood.
      delete el.dataset.k;
      el.removeAttribute("id");
      el.inert = true;
      el.classList.add("h-ghost");
      el.style.cssText = `top:${r.top - base.top}px;left:${r.left - base.left}px;width:${r.width}px;height:${r.height}px`;
      list.append(el);
      el.animate([{ opacity: 1, filter: "blur(0)", transform: "none" }, { opacity: 0, filter: "blur(7px)", transform: aside }], { duration: 480, easing: "ease-out", fill: "forwards" }).finished.catch(() => {}).then(() => el.remove());
    }
  }

  // The toast is a drop that opens into a pill, and closes back into one.
  function drop(el, opening) {
    if (calm()) return Promise.resolve();
    const shut = "inset(0 calc(50% - 26px) round 26px)", open = "inset(0 0 round 26px)";
    const frames = [{ transform: "translateY(90px)", clipPath: shut }, { transform: "none", clipPath: shut, offset: 0.45 }, { transform: "none", clipPath: open }];
    return el.animate(opening ? frames : frames.reverse().map(({ offset, ...f }, i) => (i === 1 ? { ...f, offset: 0.5 } : f)), { duration: opening ? 640 : 420, easing: opening ? "cubic-bezier(.2, .8, .3, 1)" : "ease-in", fill: "forwards" }).finished.catch(() => {});
  }

  Object.assign(H, { flow, drop, calm });
})();
