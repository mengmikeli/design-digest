import assert from "node:assert/strict";
import { test } from "node:test";
import { collectErrors } from "../scripts/check-public.mjs";

test("public tree matches the executable rules", () => {
  const errors = collectErrors();
  assert.deepEqual(errors, []);
});
