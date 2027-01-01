import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { parseHTML } from "linkedom";

const source = (file) => fs.readFileSync(new URL("../extension/content/" + file, import.meta.url), "utf8");

async function render(front) {
  const { document } = parseHTML('<html><body><table id="hnmain"><tr class="athing submission"></tr></table><div id="root"></div></body></html>');
  // linkedom does not support assigning the page count to a select.
  const create = document.createElement.bind(document);
  document.createElement = (name) => {
    const el = create(name);
    if (name === "select") Object.defineProperty(el, "value", { writable: true });
    return el;
  };
  const ctx = vm.createContext({ document, location: { pathname: "/news", search: "" }, performance });
  vm.runInContext(source("common.js"), ctx);
  const topic = { id: 1, label: "tools", size: 2, status: "new" };
  const stories = ["story", "ask", "show", "story", "story"].map((kind, i) => ({ id: i + 1, kind, title: "Item " + i }));
  const verdicts = [{ topic }, { topic, tags: ["rust"], dups: [4] }, {}, { dupOf: 2, tags: ["rust", "linux"] }, { bucket: "toss", tags: ["rust"] }]
    .map((v) => ({ score: 0.5, bucket: "keep", reasons: [], ...v }));
  const saves = [];
  const noop = () => {};
  const toasts = [];
  Object.assign(ctx.HamsaUI, {
    mount: () => document.querySelector("#root"), applyTheme: noop, header: () => document.createElement("header"),
    fetchMore: async () => [], watch: noop, pvSweep: noop, toast: (text, more) => toasts.push({ text, ...more }), thumbs: () => [], track: (link) => link,
    fail: assert.fail, usageText: () => "", whyPanel: noop,
    send: async (m) => {
      if (m.type === "ui-state") return { layer: true, focus: { front } };
      if (m.type === "front") return { stories, verdicts, scoring: {}, ready: true };
      if (m.type === "focus-save") saves.push(m);
      if (m.type === "dismiss") return { ok: true };
    },
  });
  await vm.runInContext(source("front.js"), ctx);
  const button = (name) => [...document.querySelectorAll("button")].find((el) => el.textContent === name);
  return { document, button, saves, toasts };
}

test("front focus combines direct tags and HN kinds without changing the enabled buckets", async () => {
  const { document, button, saves } = await render();
  button("#rust 1").click();
  assert.ok(document.querySelector(".h-trow.h-focus-match"));
  button("Show HN 1").click();
  assert.equal(document.querySelectorAll(".h-focus-match").length, 2);
  button("Matches only").click();
  assert.equal(document.querySelectorAll("article").length, 2);
  assert.equal(saves.at(-1).only, true);
  assert.deepEqual([...saves.at(-1).choices], ["tag:rust", "kind:show"]);
  button("Toss 1").click();
  assert.equal(document.querySelectorAll("article").length, 3);
  assert.ok(button("#rust 2"));
  button("Clear").click();
  assert.equal(document.querySelectorAll(".h-focus-match").length, 0);
  assert.equal(saves.at(-1).only, false);
  assert.ok(document.querySelector("#hamsa-s-5"));
});

test("saved absent tags stay removable and a duplicate's tag matches its lead once", async () => {
  const { document, button } = await render({ choices: ["tag:absent"], only: true });
  assert.equal(document.querySelectorAll("article").length, 0);
  assert.ok(button("#absent 0"));
  button("#linux 1").click();
  assert.equal(document.querySelectorAll("article").length, 1);
  assert.ok(document.querySelector("#hamsa-s-2.h-focus-match"));
});

test("what is tossed fades away in its own panel and can be brought back", async () => {
  const { document, toasts } = await render();
  const panel = () => document.querySelector(".h-fading.beside");
  assert.equal(panel().querySelectorAll(".h-gone").length, 1);
  assert.equal(document.querySelector("#hamsa-s-5"), null);
  panel().querySelector(".h-gone button").click();
  assert.ok(document.querySelector("#hamsa-s-5.h-maybe-card"));
  assert.equal(panel(), null);
  document.querySelector('#hamsa-s-3 [aria-label="Not for me"]').click();
  await new Promise((ok) => setTimeout(ok));
  assert.equal(document.querySelector("#hamsa-s-3"), null);
  assert.match(panel().querySelector(".h-gone.new").textContent, /Item 2/);
  toasts.at(-1).action.run();
  await new Promise((ok) => setTimeout(ok));
  assert.ok(document.querySelector("#hamsa-s-3"));
});
