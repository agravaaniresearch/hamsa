// The trail: HN upvotes count towards Keep gradually. Synthetic data, for illustrative purposes only.
import test from "node:test";
import assert from "node:assert/strict";
import { buildTrail, onTrail, STEPS } from "../extension/lib/trail.js";
import { squash, scoreStories, SCORING_DEFAULTS as S } from "../extension/lib/score.js";
import { derivePrefs, emptyPrefs, setPref } from "../extension/lib/prefs.js";
import { TagGraph, buildState } from "../extension/lib/graph.js";

const DAY = 864e5, NOW = new Date(2027, 0, 2, 12).getTime();
const up = (i, daysAgo, title, tags = []) => [String(i), { v: "like", source: "hn", kind: "story", title, tags, at: NOW - daysAgo * DAY }];
const trailOf = (items, o = {}) => buildTrail({ items: Object.fromEntries(items) }, { now: NOW, ...o });
const daily = (n, tags = ["rust"]) => Array.from({ length: n }, (_, i) => up(i, i, `Story ${i}`, tags));

test("the steps are set against the score: the first just reaches Maybe, the last just reaches Keep", () => {
  const alone = STEPS.map((s) => squash(s.points, S.ceiling));
  assert.ok(alone[0] >= S.maybeAt && alone[0] < S.maybeAt + 0.05);
  assert.ok(alone[2] < S.keepAt);
  assert.ok(alone[3] >= S.keepAt && alone[3] < S.keepAt + 0.05);
});

test("one or two upvotes move nothing, and each step is climbed in turn", () => {
  const step = (n) => onTrail(trailOf(daily(n)), "x", ["rust"])?.step;
  assert.deepEqual([1, 2, 4, 7, 11, 17].map(step), [0, 0, 1, 2, 3, 4]);
});

test("one evening of upvotes cannot leap to Keep", () => {
  const burst = Array.from({ length: 30 }, (_, i) => up(i, i / 1000, `Story ${i}`, ["rust"]));
  assert.equal(trailOf(burst).get("tag:rust").step, 0);
});

test("a topic you leave fades down the same steps", () => {
  const items = Object.fromEntries(daily(17));
  const at = (d) => buildTrail({ items }, { now: NOW + d * DAY }).get("tag:rust").step;
  assert.deepEqual([at(0), at(45), at(90), at(300)], [4, 3, 2, 0]);
});

test("a new subject is learnt from titles, a word common on HN is not, and a topic can be forgotten", () => {
  const items = Array.from({ length: 5 }, (_, i) => up(i, i, `Open lighthouse lens restoration ${i}`));
  const shown = Array.from({ length: 100 }, (_, i) => `Open plumbing ${i}`);
  const t = trailOf(items, { shown });
  assert.equal(onTrail(t, "The last lighthouse keeper").step, 1);
  assert.equal(t.has("word:open"), false);
  assert.equal(trailOf(items, { shown, forgot: { [onTrail(t, "lighthouse").key]: NOW } }).has(onTrail(t, "lighthouse").key), false);
});

test("an HN upvote never forces a story into Keep; your own thumb still does", () => {
  const graph = new TagGraph(buildState([{ title: "rust notes", tags: ["rust"], link: "https://a.org" }], { params: { minTagCount: 1, minTermDocs: 1 } }));
  const st = [{ id: 1, title: "Gardening under glass", points: 5, comments: 1 }];
  const score = (source) => scoreStories(st, { graph, prefs: derivePrefs(setPref(emptyPrefs(), { id: 1, kind: "story", title: st[0].title }, "like", source)) })[0];
  const plain = scoreStories(st, { graph })[0];
  assert.equal(score("hn").bucket, plain.bucket);
  assert.equal(score("hn").score, plain.score);
  assert.equal(score("you").bucket, "keep");
});
