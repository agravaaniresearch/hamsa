// Reading aids: bionic bolding never changes the words, and leaves code and links alone.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { parseHTML } from "linkedom";

const { document } = parseHTML("<html><body></body></html>");
const NodeFilter = { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 };
// linkedom's own TreeWalker does not honour acceptNode: a plain one in document order.
document.createTreeWalker = (root, _show, filter) => {
  const all = [];
  (function visit(n) { for (const k of n.childNodes) k.nodeType === 3 ? filter.acceptNode(k) === 1 && all.push(k) : visit(k); })(root);
  let i = -1;
  return { nextNode: () => ++i < all.length, get currentNode() { return all[i]; } };
};
const ctx = vm.createContext({ document, NodeFilter, HamsaUI: {} });
vm.runInContext(fs.readFileSync(new URL("../extension/content/reading.js", import.meta.url), "utf8"), ctx);
const { bionic, boldLength } = ctx.HamsaUI;

test("bold length grows with strength and never covers a whole long word", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((s) => boldLength(10, s)), [3, 4, 5, 6, 7]);
  assert.equal(boldLength(2, 5), 1);
  for (let n = 4; n < 20; n++) for (let s = 1; s <= 5; s++) assert.ok(boldLength(n, s) >= 1 && boldLength(n, s) < n);
});

test("the text is unchanged, and code and links are left alone", () => {
  const el = document.createElement("div");
  el.innerHTML = "<p>Don't trust 15-year-old CPUs; \u0939\u093f\u0928\u094d\u0926\u0940 stays.</p><pre><code>let value = 1</code></pre><p>See <a href=\"https://a.org\">example site</a></p>";
  const before = el.textContent;
  bionic(el, 3);
  assert.equal(el.textContent, before);
  assert.ok(el.querySelectorAll("b").length >= 6);
  assert.equal(el.querySelector("pre b"), null);
  assert.equal(el.querySelector("a b"), null);
  const n = el.querySelectorAll("b").length;
  bionic(el, 3);
  assert.equal(el.querySelectorAll("b").length, n, "applied once");
});
