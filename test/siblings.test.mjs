import test from "node:test";
import assert from "node:assert/strict";
import { prune } from "../extension/lib/prune.js";

function row(path, extra = {}) {
  return {
    id: path, path, author: path, status: "ok", links: [], subtree_size: 1,
    depth: path.split(".").length - 1, parent_path: path.split(".").slice(0, -1).join(".") || null,
    text: "A test", downvotes: 0, ...extra,
  };
}
function run(comments, graph = null) {
  prune({ story: { title: "Test" }, comments }, { minWords: 0 }, graph);
  return comments;
}

test("only live siblings influence the HN position bonus, even deep in another branch", () => {
  const [top, only, , deep, dead, last] = run([
    row("1"), row("1.1"), row("1.1.1"), row("1.1.1.1"),
    row("1.1.1.2", { status: "dead" }), row("1.1.1.3"), row("2"),
  ]);
  assert.equal(top.score, 600);
  assert.equal(deep.score, top.score);
  assert.equal(only.score, 500);
  assert.equal(last.score, 400);
  assert.equal(dead.dropped, "unavailable");
  assert.match(deep.verdict.reasons.find(r => r.kind === "hn").label, /1 of 2 replies/);
  for (const c of [only, last]) assert.ok(!c.verdict.reasons.some(r => r.kind === "hn"));
});

test("position shrinks in small samples, never dominates evidence, and respects fading", () => {
  const [first] = run(Array.from({length: 100}, (_, i) => row(String(i + 1))));
  assert.ok(first.score > 600 && first.score < 1000);
  assert.equal(first.verdict.total, 0.06);
  const [faded, linked] = run([row("1", { downvotes: 2 }), row("2", { links: ["https://example.org"] })]);
  assert.equal(faded.verdict.total, 0);
  assert.ok(linked.verdict.total > first.verdict.total);
});

test("Discover rewards deep first-hand evidence with an auditable total", () => {
  const graph = { size: 1, scoreTitles: () => [{contribs: []}], scoreBatch: texts => texts.map(() => ({ tags: [], score: 0 })) };
  const [early, report] = run([
    row("1", { text: "an opinion ".repeat(23) }),
    row("1.1.1.1", { text: "At my hospital we measured 24 " + "patient outcomes ".repeat(20) }),
  ], graph);
  assert.ok(!early.stretch);
  assert.equal(report.firstHand, true);
  assert.equal(report.verdict.bucket, "stretch");
  assert.equal(report.verdict.total, report.verdict.reasons.reduce((n, r) => n + r.points, 0));
});

test("a maker is recognised by what they say of themselves, not by the word alone", async () => {
  const { prune } = await import("../extension/lib/prune.js");
  const say = (text) => {
    const c = { id: 1, path: "1", parent_path: null, depth: 0, author: "a", text, links: [], has_code: false, downvotes: 0, status: "ok", paragraphs: [text], subtree_size: 1 };
    prune({ story: { title: "t", author: "b" }, comments: [c] }, {}, null);
    return !!c.insider;
  };
  for (const t of ["Author of the chromium-fdroid repo here\n\nAhh yes, intentional.", "I'm the maintainer of this.", "Nice. One of the developers here, happy to answer."]) assert.ok(say(t), t);
  for (const t of ["The author is wrong here because of costs.", "Developer tools here are poor.", "I am a developer and I like it."]) assert.ok(!say(t), t);
});
