import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { parseHTML, NodeFilter } from "linkedom";

const script = (name) => readFileSync(new URL(`../extension/content/${name}.js`, import.meta.url), "utf8");

async function mount(threadView, saved, nested = false) {
  const { document, window } = parseHTML(`<html><body><div id="hnmain"><table class="fatitem">
    <tr><td class="titleline"><a>Title</a></td></tr></table><table>
    ${[1, 2, 3, 4].map((id) => `<tr class="athing comtr" id="${id}"><td class="commtext">Comment ${id}</td></tr>`).join("")}
    </table></div><div id="root"></div></body></html>`);
  // linkedom models HTMLSelectElement.value as read-only.
  Object.defineProperty(window.HTMLSelectElement.prototype, "value", { configurable: true, writable: true });
  const ctx = { document, window, NodeFilter, location: { search: "?id=10" }, performance, URLSearchParams };
  runInNewContext(script("common"), ctx);
  const row = (path, flags) => ({ path, depth: path.split(".").length - 1, bucket: "keep", score: 0.8, reasons: [], tags: [], ...flags });
  const verdicts = {
    1: row("1", { answered: true }), 2: row("1.1", { parent: "1", rebuttal: true, evidence: true }),
    3: nested ? row("1.1.1", { parent: "1.1", rebuttal: true }) : row("2", { firstHand: true }), 4: row("3", { op: true }),
  };
  const messages = [];
  Object.assign(ctx.HamsaUI, {
    applyTheme() {}, mount: () => document.getElementById("root"), header() {}, track: (a) => a,
    thumbs() {}, watch() {}, pvSweep() {}, whyPanel() {}, fetchMore: async () => [],
    fail: (error) => assert.fail(error), send: async (msg) => {
      messages.push(msg);
      if (msg.type === "ui-state") return { layer: true, previews: false, threadView, focus: { thread: saved } };
      if (msg.type === "thread") return { verdicts, title: "Title", threadRelevance: 0, funnel: { comments: 4, sent: 4 }, dropped: {} };
    },
  });
  await runInNewContext(script("thread"), ctx);
  const click = (label) => [...document.querySelectorAll(".h-focus-tools button")].find((el) => el.textContent.startsWith(label)).click();
  const ids = (selector = ".h-c") => [...document.querySelectorAll(selector)].map((el) => el.closest(".h-c").dataset.cid);
  return { click, ids, messages, document };
}

test("Focus highlights the union, filters on request and leaves summaries alone", async () => {
  const { click, ids, messages, document } = await mount("survivors");
  click("Evidence");
  click("Rebuttals");
  click("First-hand");
  assert.deepEqual(ids(".h-focus-match"), ["2", "3"]);
  assert.equal(ids().length, 4);
  click("Matches only");
  assert.deepEqual(ids(), ["2", "3"]);
  assert.ok(document.querySelector("#hamsa-c-2 .h-replyto").textContent.includes("Comment 1"));
  assert.equal(messages.at(-1).only, true);
  click("Clear");
  assert.equal(ids().length, 4);
  assert.equal(ids(".h-focus-match").length, 0);
  assert.equal(messages.at(-1).only, false);
  assert.equal(messages.at(-1).scope, "thread");
  assert.ok(!messages.some((m) => m.type === "summarise"));
});

test("Restored focus retains ancestors in the tree and empty selections are recoverable", async () => {
  const { click, ids, document } = await mount("tree", { choices: ["rebuttal"], only: true });
  assert.deepEqual(ids(), ["1", "2"]);
  assert.deepEqual(ids(".h-context"), ["1"]);
  assert.deepEqual(ids(".h-focus-match"), ["2"]);
  click("My tags");
  click("Rebuttals");
  assert.deepEqual(ids(), []);
  assert.match(document.querySelector(".h-focus-tools").textContent, /0 of 4/);
  click("Clear");
  assert.equal(ids().length, 4);
});

test("Nested rebuttals remain visible when their ancestor also matches", async () => {
  const { ids } = await mount("survivors", { choices: ["rebuttal"], only: false }, true);
  assert.deepEqual(ids(".h-focus-match"), ["2", "3"]);
  assert.deepEqual(ids(), ["1", "2", "3", "4"]);
});
