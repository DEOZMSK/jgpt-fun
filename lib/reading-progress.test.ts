import assert from "node:assert/strict";
import test from "node:test";
import { readReading, readingStreamType, streamReading, type ReadingProgress } from "./reading-progress";

test("reading reports verified sources before the final reply, without interim answer content", async () => {
  let finish!: () => void;
  const wait = new Promise<void>(resolve => { finish = resolve; });
  let calls = 0;
  const stream = streamReading(["Birth chart", "D10", "Yogini"], async saving => {
    calls++;
    await wait;
    saving();
    return Response.json({ code: "answered", history: [{ answer: "Two\nlines" }] });
  });
  assert.match(stream.response.headers.get("cache-control")!, /private, no-store/);
  const events: ReadingProgress[] = [];
  const result = await readReading(stream.response, event => {
    events.push(event);
    finish();
  });
  assert.deepEqual(events, ["interpreting", "saving"].map(stage => ({ stage, sources: ["Birth chart", "D10", "Yogini"] })));
  assert.equal(calls, 1);
  assert.equal(result.history[0].answer, "Two\nlines");
});

test("closing a reader does not cancel saving or repeat the calculation", async () => {
  let finish!: () => void;
  const wait = new Promise<void>(resolve => { finish = resolve; });
  let saves = 0;
  const stream = streamReading(["Birth chart"], async saving => {
    await wait;
    saving();
    saves++;
    return Response.json({ code: "answered" });
  });
  await stream.response.body!.cancel();
  finish();
  await stream.done;
  assert.equal(saves, 1);
});

test("provider and save failures expose no internal message or partial answer", async () => {
  for (const save of [false, true]) {
    const stream = streamReading([], async saving => {
      if (save) saving();
      throw new Error("private");
    });
    assert.deepEqual(await readReading(stream.response, () => {}), { code: "reading_unavailable" });
  }
});

test("JSON errors and replays keep their original body without progress", async () => {
  for (const code of ["answered", "monthly_limit_reached", "history_changed"]) {
    const response = Response.json({code}, { status: code === "answered" ? 200 : 409 });
    assert.deepEqual(await readReading(response, () => assert.fail()), { code });
  }
});

test("reading events tolerate byte splits and reject truncated or malformed streams", async () => {
  const split = (text: string) => new Response(new ReadableStream({
    start(controller) {
      for (const b of new TextEncoder().encode(text)) controller.enqueue(Uint8Array.of(b));
      controller.close();
    },
  }), { headers: { "Content-Type": readingStreamType } });
  const first = '{"stage":"interpreting","sources":["D9"]}\n';
  const result = await readReading(split(first + '{"result":{"text":"Солнце ☀"}}\n'), () => {});
  assert.equal(result.text, "Солнце ☀");
  for (const invalid of [first, "bad\n", '{"stage":"saving","sources":[{}]}\n']) {
    await assert.rejects(readReading(split(invalid), () => {}));
  }
});
