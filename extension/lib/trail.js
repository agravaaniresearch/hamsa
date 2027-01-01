// The trail: what your Hacker News upvotes say you are exploring, learnt step by step.
//
// One upvote changes no score. Upvotes gather on a topic (one of your tags, or a title word that turns
// up in your upvotes far more often than on Hacker News), and the topic climbs four steps:
//
//   evidence = sum over upvotes of 2^(-age / 90 days), counting at most 2 upvotes a day per topic
//   score    = the points of the step reached; a story takes its best topic only, never a sum
//
// The points are set against the 0 to 1 score (squash, ceiling 0.9): the first step alone just reaches
// Maybe (0.2) and the last alone just reaches Keep (0.55). Leave a topic and it fades down the same steps.
// Nothing is stored here: the trail is worked out from the upvotes each time, so it can always be checked.
import { tokenize, words } from "./tokenize.js";

export const STEPS = [
  { at: 3, points: 0.11, name: "Exploring" },
  { at: 6, points: 0.2, name: "Growing" },
  { at: 10, points: 0.28, name: "Settled" },
  { at: 15, points: 0.36, name: "Keep" },
];
export const HALF_LIFE = 90; // days
export const PER_DAY = 2;    // upvotes that count per topic per day, so one evening cannot leap a topic to Keep
const LIFT = 3;              // a plain word must be this many times commoner in your upvotes than on HN
const DAY = 864e5;
const r1 = (x) => Math.round(x * 10) / 10;
const dayOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
const titleOf = (x) => (x.kind === "comment" ? x.threadTitle : x.title) || "";
const wordKeys = (title) => [...new Set(tokenize(title).filter((w) => w.length > 3))].map((w) => "word:" + w);

// shown: titles Hamsa has shown you, the yardstick for what is common on HN.
// forgot: { key: time }, upvotes before that time no longer count for that topic.
export function buildTrail(prefs, { shown = [], forgot = {}, now = Date.now() } = {}) {
  const ups = Object.values(prefs?.items || {}).filter((x) => x.source === "hn" && x.v === "like").sort((a, b) => b.at - a.at);
  const topics = new Map();
  for (const x of ups) {
    const spoken = new Map(words(titleOf(x)).map((w) => ["word:" + tokenize(w)[0], w]));
    for (const key of [...(x.tags || []).map((t) => "tag:" + t), ...wordKeys(titleOf(x))]) {
      if (x.at <= (forgot[key] || 0)) continue;
      const t = topics.get(key) || topics.set(key, { key, label: key.startsWith("tag:") ? key.slice(4) : spoken.get(key) || key.slice(5), count: 0, raw: 0, days: {} }).get(key);
      t.count++;
      const day = dayOf(x.at);
      if ((t.days[day] = (t.days[day] || 0) + 1) > PER_DAY) continue;
      t.raw += 2 ** (-Math.max(0, now - x.at) / DAY / HALF_LIFE);
    }
  }
  const common = new Map();
  for (const title of shown) for (const k of wordKeys(title)) if (topics.has(k)) common.set(k, (common.get(k) || 0) + 1);
  const out = new Map();
  for (const t of topics.values()) {
    if (t.key.startsWith("word:")) {
      const mine = t.count / ups.length, theirs = ((common.get(t.key) || 0) + 1) / (shown.length + 20);
      if (t.count < 2 || mine < LIFT * theirs) continue;
    }
    const evidence = r1(t.raw);
    const step = STEPS.filter((s) => evidence >= s.at).length;
    out.set(t.key, { key: t.key, label: t.label, count: t.count, evidence, step, name: step ? STEPS[step - 1].name : "Noticed", next: STEPS[step]?.at || null, nextName: STEPS[step]?.name || null });
  }
  return out;
}

// The furthest-along topic a story touches, or null.
export function onTrail(trail, title, tags = []) {
  let best = null;
  for (const k of [...tags.map((t) => "tag:" + t), ...wordKeys(title)]) {
    const t = trail?.get(k);
    if (t && (!best || t.evidence > best.evidence)) best = t;
  }
  return best;
}

export function trailReason(t) {
  return t?.step ? { kind: "trail", label: `Your upvotes: ${t.label}, step ${t.step} of ${STEPS.length} (${t.name})`, points: STEPS[t.step - 1].points } : null;
}

// For the panel: the furthest along first, and no word that only repeats a tag already listed.
export function trailList(trail, max = 6) {
  const out = [];
  for (const t of [...trail.values()].sort((a, b) => b.evidence - a.evidence || a.key.localeCompare(b.key))) {
    if (out.length >= max) break;
    const mine = new Set(tokenize(t.label));
    if (!out.some((o) => tokenize(o.label).some((w) => mine.has(w)))) out.push(t);
  }
  return out;
}
