import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";

test("the twin builder strips button labels and keeps the piece title", () => {
  const out = execFileSync("python3", ["-c", `
import importlib.util
spec = importlib.util.spec_from_file_location("idx", "scripts/build-agent-index.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
html = """<article data-code=\\"X1\\"><h3>A real title</h3><div class=\\"heart-row\\"></div><p>Before <button type=\\"button\\" class=\\"copy-link\\">Copy link</button> after</p></article>"""
print(mod.piece_md(html))
`], { encoding: "utf8" });
  assert.match(out, /A real title/);
  assert.doesNotMatch(out, /Copy link/);
  assert.match(out, /Before\s+after/);
});
