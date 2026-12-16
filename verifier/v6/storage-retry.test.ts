import assert from "node:assert/strict";
import test from "node:test";
import { Storage, StorageError } from "../../api/lib/storage";

const storage = () => new Storage({ baseUrl: "https://gateway.test/v1", apiKey: "test-only", resourceId: "resource" });
const presign = () => new Response(JSON.stringify({ key: "games/game.html", url: "https://files.test/game.html" }), { status: 200, headers: { "Content-Type": "application/json" } });

test("readFile retries a transient presign network failure and returns real bytes", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    if (calls === 1) throw new Error("temporary network failure");
    if (calls === 2) return presign();
    return new Response(new Uint8Array([4, 8, 15, 16]), { status: 200 });
  };
  try {
    const bytes = await storage().readFile({ fileKey: "games/game.html" });
    assert.deepEqual([...bytes], [4, 8, 15, 16]);
    assert.equal(calls, 3);
  } finally { globalThis.fetch = original; }
});

test("readFile retries a transient upstream 500 without replaying any write", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    if (calls === 1 || calls === 3) return presign();
    if (calls === 2) return new Response("temporary", { status: 500 });
    return new Response(new Uint8Array([23, 42]), { status: 200 });
  };
  try {
    const bytes = await storage().readFile({ fileKey: "games/game.html" });
    assert.deepEqual([...bytes], [23, 42]);
    assert.equal(calls, 4);
  } finally { globalThis.fetch = original; }
});

test("readFile does not retry a permanent object failure", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    if (calls === 1) return presign();
    return new Response("missing", { status: 404 });
  };
  try {
    await assert.rejects(storage().readFile({ fileKey: "games/missing.html" }), (error: unknown) => {
      assert.ok(error instanceof StorageError);
      assert.equal(error.retryable, false);
      return true;
    });
    assert.equal(calls, 2);
  } finally { globalThis.fetch = original; }
});
