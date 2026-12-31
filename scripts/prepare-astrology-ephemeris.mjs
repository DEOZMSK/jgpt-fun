import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const target = path.join(root, "work/astrology/ephe");
const commit = "3fd0f956d73898b91cc4f67cf18b21af656d1342";
const files = {
  "sepl_18.se1": "ca1393ceab3a44fbc895887cf789c68819ae6a1cbc9b22225872dbe4ccd99a66",
  "semo_18.se1": "1ca07bd67c24374d77226180c20a4f9996cba013697894810518e7eb582ca4f7"
};
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const maxBytes = 4 * 1024 * 1024;
const transientHttp = new Set([408, 429, 500, 502, 503, 504]);
const transientNetwork = new Set(["EAI_AGAIN", "ECONNRESET", "ETIMEDOUT", "EPIPE",
  "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT", "UND_ERR_SOCKET"]);

function retryAfter(value) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 0;
}

async function download(file) {
  const url = `https://raw.githubusercontent.com/aloistr/swisseph/${commit}/ephe/${file}`;
  const deadline = performance.now() + 30_000;
  const attempts = 3;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const remaining = Math.floor(deadline - performance.now());
    if (remaining <= 0) throw new Error(`Ephemeris ${file}: download budget exhausted`);
    const signal = AbortSignal.timeout(Math.min(remaining, 12_000));
    const prefix = `Ephemeris ${file} (attempt ${attempt}/${attempts})`;
    let reason, retryable = false, wait = 250 * 2 ** (attempt - 1);
    try {
      const response = await fetch(url, { redirect: "error", signal });
      if (!response.ok) {
        reason = `HTTP ${response.status}`;
        retryable = transientHttp.has(response.status);
        wait = Math.max(wait, retryAfter(response.headers.get("retry-after")));
        void response.body?.cancel().catch(() => {});
      } else if (!response.body) {
        reason = `HTTP ${response.status} without a body`;
      } else {
        // Discard every partial stream before a retry. Never append across attempts.
        const chunks = [];
        let size = 0;
        for await (const chunk of response.body) {
          size += chunk.byteLength;
          if (size > maxBytes) {
            reason = "size limit exceeded";
            break;
          }
          chunks.push(chunk);
        }
        if (!reason) return Buffer.concat(chunks);
      }
    } catch (error) {
      const code = error?.cause?.code ?? error?.code;
      if (signal.aborted || error?.name === "TimeoutError") {
        reason = "timeout";
        retryable = true;
      } else if (transientNetwork.has(code)) {
        reason = code;
        retryable = true;
      } else {
        // Do not print arbitrary transport messages, URLs, response content or headers.
        reason = "request or stream failed";
      }
    }
    if (!retryable || attempt === attempts) throw new Error(`${prefix}: ${reason}`);
    if (wait > 2_000 || performance.now() + wait >= deadline)
      throw new Error(`${prefix}: ${reason}, retry delay exceeds budget`);
    console.warn(`${prefix}: ${reason}, retry in ${wait} ms`);
    await delay(wait);
  }
}

// Inspect each task-owned segment before traversing it. Do not follow an
// existing symlink/junction outside this checkout or overwrite user material.
let directory = root;
for (const segment of ["work", "astrology", "ephe"]) {
  directory = path.join(directory, segment);
  try { await mkdir(directory); }
  catch (error) { if (error.code !== "EEXIST") throw error; }
  const info = await lstat(directory);
  if (info.isSymbolicLink() || !info.isDirectory()) throw new Error("Ephemeris directory must be an ordinary project-local directory");
}
for (const [file, expected] of Object.entries(files)) {
  const destination = path.join(target, file);
  let existing;
  try {
    const info = await lstat(destination);
    if (info.isSymbolicLink() || !info.isFile() || info.size > maxBytes) throw new Error(`Unsafe ephemeris file: ${file}`);
    existing = await readFile(destination);
  }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  if (existing) {
    if (hash(existing) !== expected) throw new Error(`Existing ephemeris differs: ${file}. No file was overwritten.`);
    console.log(`Verified ${file}`);
    continue;
  }
  const bytes = await download(file);
  if (hash(bytes) !== expected) throw new Error(`Ephemeris checksum mismatch: ${file}`);
  await writeFile(destination, bytes, { flag: "wx" });
  console.log(`Downloaded and verified ${file}`);
}
