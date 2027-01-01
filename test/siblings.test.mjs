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
