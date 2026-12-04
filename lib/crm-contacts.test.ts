import assert from "node:assert/strict";
import test from "node:test";
import { verifiedContactEmail } from "./crm-contacts";

const verifiedProfile = {
  userId: "test-person",
  email: "reader@example.test",
  verifiedEmail: true,
};

test("registers only the authenticated account's verified email", () => {
  assert.equal(verifiedContactEmail("test-person", verifiedProfile), "reader@example.test");
  assert.equal(verifiedContactEmail("different-person", verifiedProfile), null);
  assert.equal(verifiedContactEmail("test-person", { ...verifiedProfile, verifiedEmail: false }), null);
  assert.equal(verifiedContactEmail("test-person", { ...verifiedProfile, email: "missing-address" }), null);
});
