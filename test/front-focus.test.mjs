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
  Object.assign(ctx.HamsaUI, {
    mount: () => document.querySelector("#root"), applyTheme: noop, header: () => document.createElement("header"),
    fetchMore: async () => [], watch: noop, pvSweep: noop, thumbs: () => [], track: (link) => link,
    fail: assert.fail, usageText: () => "", whyPanel: noop,
    send: async (m) => {
      if (m.type === "ui-state") return { layer: true, focus: { front } };
      if (m.type === "front") return { stories, verdicts, scoring: {}, ready: true };
      if (m.type === "focus-save") saves.push(m);
    },
  });
  await vm.runInContext(source("front.js"), ctx);
  const button = (name) => [...document.querySelectorAll("button")].find((el) => el.textContent === name);
  return { document, button, saves };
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
