import { test } from "node:test";
import assert from "node:assert/strict";
import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { fileOnlyMutation } from "../src/utils/mutationAdapters.js";

test("teacher thumbnail mutations do not pass React Query context as the Firebase user", async () => {
  const file = { name: "synthetic.png" };
  let supplied;
  const upload = async (...args) => { supplied = args; return "synthetic-url"; };
  const observer = new MutationObserver(new QueryClient(), { mutationFn: fileOnlyMutation(upload) });
  assert.equal(await observer.mutate(file), "synthetic-url");
  assert.deepEqual(supplied, [file]);
});
