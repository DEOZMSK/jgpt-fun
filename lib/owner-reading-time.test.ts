import assert from "node:assert/strict";
import test from "node:test";
import { planReading } from "./chat-reading-plan";
import { planCustomerReading, planOwnerReading } from "./owner-reading-plan";
import { ownerReadingTime } from "./owner-reading-time";

const now = new Date("2026-12-26T00:00:00Z");
function bothPlans(q: string) {
  const owner = planOwnerReading(q, now, "Australia/Sydney");
  return ["issue" in owner ? owner.issue : owner.plan, planCustomerReading(q, now, "Australia/Sydney")];
}

function scope(question: string, zone = "Australia/Sydney") {
  return ownerReadingTime(question, planReading(question, now, zone).date);
}

test("both chat roles reject a second window even when the year is the same", () => {
  for (const q of [
    "Transits in January 2027 or March 2027?", "Compare 2027-01 and 2027-06 transits",
    "Compare transits on June 1, 2027 and June 2, 2027", "Транзиты в январе и марте 2027?",
    "Транзиты на 2 июня 2027 или 3 июня 2027?", "Career on 2027-06-02 or 2027-07",
    "Saturn transits in 2027-03 versus May 2027", "Transits now or in March 2027?",
    "Compare transits March 7 and 8, 2027",
  ]) assert.deepEqual(bothPlans(q), ["reading_time", "reading_time"], q);
  for (const q of ["Transits in May 2027", "Транзиты в мае 2027", "Transits in 2027-05"]) {
    for (const plan of bothPlans(q)) {
      assert.ok(typeof plan !== "string", q);
      assert.equal(plan.date?.month, "2027-05", q);
      assert.equal(plan.mode, "year", q);
    }
  }
});

test("both chat roles require explicit UTC, offsets and named zones to agree", () => {
  assert.deepEqual(bothPlans("Transits in 2027 UTC Europe/London"), ["reading_time", "reading_time"]);
  for (const suffix of ["Z Asia/Bishkek", "+06:00 UTC", " UTC Asia/Bishkek", " Asia/Bishkek Europe/Berlin"]) {
    const q = "Career on 2027-06-02 10:00" + suffix;
    assert.deepEqual(bothPlans(q), ["reading_time", "reading_time"], q);
  }
  for (const suffix of ["Z UTC", "+00:00 UTC", " UTC UTC", "Z Africa/Accra", "Z Africa/Accra Africa/Accra"]) {
    const q = "Career on 2027-06-02 10:00" + suffix;
    for (const plan of bothPlans(q)) {
      assert.ok(typeof plan !== "string", q);
      assert.equal(plan.date?.at.toUTC().toISO(), "2027-06-02T10:00:00.000Z", q);
    }
  }
});

test("owner timing keeps real instants separate from timeless questions in both languages", () => {
  for (const q of [
    "How should I weigh this offer right now?", "Стоит ли ехать сейчас?", "How about tomorrow?",
    "Сегодня в 15:40", "Yesterday", "Current opportunity", "What about 2027-06-26?",
    "А на 20 марта 2027?", "2027-11-07T01:30Z", "March 20, 2027 at 12:00 UTC", "2027-07-03 09:05 Asia/Kolkata",
  ]) assert.equal(scope(q), "moment", q);
  for (const q of [
    "I can run a team abroad. Would I enjoy it?", "Can I switch to a better salary?", "How do I save $2000?",
    "I earn 5000 USD. How should I budget?", "May I change jobs?", "Меня зовут в другую компанию.",
    "Why do I feel better when I work alone?", "Почему я волнуюсь, когда я меняю работу?",
  ]) assert.equal(scope(q), "none", q);
});

test("owner timing never turns a period, comparison or open date search into a single instant", () => {
  for (const q of [
    "Should I move now or in six months?", "Сейчас или через полгода?", "What about six months later?",
    "Стоит ли ехать через шесть месяцев?", "The next 30 days", "в ближайшие две недели",
    "When should I move?", "Когда лучше переехать?", "now or tomorrow", "сегодня или завтра",
    "This year", "События в 2027 году", "June 2027", "in June", "в марте", "2027-07",
    "Today vs 2027-07-01", "Now or in June?", "Compare 12:30 and 15:00", "When does Jupiter enter a sign in 2027?",
  ]) assert.equal(scope(q), "range", q);
});

test("owner timing rejects malformed or ambiguous civil times and preserves a resolved UTC offset", () => {
  for (const q of [
    "2027-02-30", "2027-2-28", "31-03-2027", "03/04/2027", "2027-04-15 or 2027-04-16",
    "2027-03-14 02:30 America/New_York", "2027-11-07 01:30 America/New_York", "12:30 CST",
    "2027-11-07 01:30 -04:00", "2027-11-07 01:30 UTC-04:00", "2027-11-07 01:30+12:68",
    "2027-11-07 01:30+06:00 America/New_York", "в 15:45 МСК", "3:45 pm", "01:30Z", "2027-03-20 12:5",
  ]) assert.equal(scope(q), "invalid", q);
  assert.equal(scope("2027-11-07 01:30", "America/New_York"), "invalid");
  for (const suffix of ["-04:00", "-05:00"]) {
    const q = "2027-11-07T01:30:00" + suffix + " America/New_York";
    assert.equal(scope(q), "moment");
    assert.equal(planReading(q, now, "Asia/Kolkata").date?.at.toUTC().hour, suffix === "-04:00" ? 5 : 6);
  }
});
