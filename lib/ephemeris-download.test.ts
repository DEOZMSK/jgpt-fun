import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Exercise the CLI in its own checkout with small synthetic pins. No real cache or network.
async function fixture(t: TestContext, fetchMock: (attempt: number) => Response | Promise<Response>) {
  const root = await mkdtemp(resolve(".ephemeris-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const cache = join(root, "work", "astrology", "ephe");
  const file = join(cache, "sepl_18.se1");
  await mkdir(cache, { recursive: true });
  await mkdir(join(root, "scripts"));
  const cli = "scripts/prepare-astrology-ephemeris.mjs";
  const pin = createHash("sha256").update("fixture").digest("hex");
  const source = (await readFile(cli, "utf8")).replace(/("se(?:pl|mo)_18\.se1": ")[0-9a-f]{64}/g, (_, key) => key + pin);
  await writeFile(join(root, cli), source, { flag: "wx" });
  await writeFile(join(cache, "semo_18.se1"), "fixture", { flag: "wx" });
  const warnings: string[] = [];
  t.mock.method(console, "warn", (message: string) => warnings.push(message));
  const requests: { url: string; redirect?: RequestRedirect; signal?: AbortSignal | null }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    requests.push({ url, redirect: options.redirect, signal: options.signal });
    return fetchMock(requests.length);
  });
  const run = () => import(pathToFileURL(join(root, cli)).href);
  return { run, file, requests, warnings };
}

test("ephemeris retries temporary HTTP and interrupted streams without reusing partial bytes", async t => {
  const f = await fixture(t, attempt => {
    if (attempt === 1) return new Response("private diagnostic", { status: 503 });
    if (attempt === 2) return new Response(new ReadableStream({
      start(stream) { stream.enqueue(new Uint8Array([1])); },
      pull(stream) { stream.error(new Error("private diagnostic", { cause: { code: "ECONNRESET" } })); },
    }));
    return new Response("fixture");
  });
  await f.run();
  assert.equal(await readFile(f.file, "utf8"), "fixture");
  assert.equal(f.requests.length, 3);
  for (const request of f.requests) {
    assert.equal(request.url, "https://raw.githubusercontent.com/aloistr/swisseph/3fd0f956d73898b91cc4f67cf18b21af656d1342/ephe/sepl_18.se1");
    assert.equal(request.redirect, "error");
    assert.ok(request.signal instanceof AbortSignal);
  }
  assert.match(f.warnings[0], /sepl_18.se1 .*1\/3.*HTTP 503.*250 ms/);
  assert.match(f.warnings[1], /2\/3.*ECONNRESET.*500 ms/);
  assert.doesNotMatch(f.warnings.join(" "), /private diagnostic/);
});

test("ephemeris stops after three temporary failures and never writes unverified data", async t => {
  const f = await fixture(t, () => { throw new DOMException("private diagnostic", "TimeoutError"); });
  await assert.rejects(f.run(), /3\/3.*timeout/);
  assert.equal(f.requests.length, 3);
  assert.equal(f.warnings.length, 2);
  await assert.rejects(readFile(f.file), { code: "ENOENT" });
});

test("ephemeris never starts another attempt beyond the shared 30 second deadline", async t => {
  let elapsed = 0;
  const f = await fixture(t, () => {
    elapsed = 29_900;
    return new Response(null, { status: 502 });
  });
  t.mock.method(performance, "now", () => elapsed);
  await assert.rejects(f.run(), /502.*retry delay exceeds budget/);
  assert.equal(f.requests.length, 1);
});

for (const [description, response, message] of [
  ["missing file", () => new Response("private diagnostic", { status: 404 }), /HTTP 404/],
  ["missing body", () => new Response(null, { status: 204 }), /HTTP 204 without a body/],
  ["long retry delay", () => new Response(null, { status: 429, headers: { "retry-after": "60" } }), /429.*budget/],
  ["redirect", () => { throw new TypeError("private diagnostic"); }, /request or stream failed/],
  ["wrong digest", () => new Response("wrong bytes"), /checksum mismatch/],
  ["oversize", () => new Response(new Uint8Array(4 * 1024 * 1024 + 1)), /size limit/],
] as const) {
  test("ephemeris fails closed without retry for " + description, async t => {
    const f = await fixture(t, response);
    await assert.rejects(f.run(), error => {
      assert.match(String(error), message);
      assert.doesNotMatch(String(error), /private diagnostic/);
      return true;
    });
    assert.equal(f.requests.length, 1);
    assert.deepEqual(f.warnings, []);
    await assert.rejects(readFile(f.file), { code: "ENOENT" });
  });
}

for (const contents of ["fixture", "corrupt", null]) {
  test("ephemeris checks cached " + (contents ?? "directory") + " without network or overwrite", async t => {
    const f = await fixture(t, () => { throw new Error("network not expected"); });
    if (contents === null) await mkdir(f.file);
    else await writeFile(f.file, contents);
    if (contents === "fixture") await f.run();
    else await assert.rejects(f.run(), /Existing ephemeris differs|Unsafe ephemeris file/);
    assert.equal(f.requests.length, 0);
    if (contents !== null) assert.equal(await readFile(f.file, "utf8"), contents);
  });
}
