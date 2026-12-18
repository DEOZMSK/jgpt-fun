import { isRecord } from "./chat-thread";

export const readingStreamType = "application/x-ndjson";
export type ReadingProgress = { stage: "interpreting" | "saving"; sources: string[] };

// Called only after access, evidence and quota checks. Cancellation detaches the
// observer, never the work that owns the account lock and usage reservation.
export function streamReading(sources: string[], generate: (saving: () => void) => Promise<Response>) {
  const encoder = new TextEncoder();
  let connected = true;
  let done!: Promise<void>;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      function emit(event: unknown) {
        if (connected) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      }
      done = (async () => {
        try {
          emit({ stage: "interpreting", sources });
          const response = await generate(() => emit({ stage: "saving", sources }));
          emit({ result: await response.json() });
        } catch {
          emit({ result: { code: "reading_unavailable" } });
        } finally {
          if (connected) controller.close();
        }
      })();
    },
    cancel() { connected = false; },
  });
  return {
    response: new Response(body, { headers: {
      "Content-Type": readingStreamType, "Cache-Control": "private, no-store, no-transform",
      "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff",
    } }),
    done,
  };
}

// Older servers, replays and preflight errors still use ordinary JSON.
export async function readReading(response: Response, progress: (event: ReadingProgress) => void) {
  if (response.headers.get("content-type")?.split(";")[0] !== readingStreamType) return response.json();
  if (!response.body) throw new Error("Missing reading");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let buffer = "";
  let bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) throw new Error("Incomplete reading");
      bytes += value.byteLength;
      if (bytes > 2_000_000) throw new Error("Oversized reading");
      buffer += decoder.decode(value, { stream: true });
      let end;
      while ((end = buffer.indexOf("\n")) !== -1) {
        const event: unknown = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        if (!isRecord(event)) throw new Error("Invalid reading event");
        if (isRecord(event.result)) return event.result;
        if ((event.stage !== "interpreting" && event.stage !== "saving") ||
            !Array.isArray(event.sources) || event.sources.length > 8 ||
            !event.sources.every(item => typeof item === "string" && item.length <= 24)) {
          throw new Error("Invalid reading progress");
        }
        progress({ stage: event.stage, sources: event.sources });
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
