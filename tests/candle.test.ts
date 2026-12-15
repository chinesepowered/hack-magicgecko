// Unit tests for the shared on-chain encoding helpers. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  encodeCoinId, decodeCoinId, toScaledPrice, fromScaledPrice, outcomeFor,
  DIR_UP, DIR_DOWN, OUTCOME_WIN, OUTCOME_LOSS, OUTCOME_TIE, PLAYER_DISCRIMINATOR,
} from "../src/lib/candle.ts";

test("coin ids round-trip through 32 bytes", () => {
  for (const id of ["bitcoin", "dogwifhat", "a".repeat(32)]) {
    const b = encodeCoinId(id);
    assert.equal(b.length, 32);
    assert.equal(decodeCoinId(b), id);
  }
  assert.throws(() => encodeCoinId("a".repeat(33)));
});

test("prices scale by 1e12 without float drift", () => {
  assert.equal(toScaledPrice(1), 1_000_000_000_000n);
  assert.equal(toScaledPrice(0.000001234), 1_234_000n);
  assert.equal(toScaledPrice(65432.1), 65_432_100_000_000_000n);
  assert.equal(fromScaledPrice(toScaledPrice(2.4993)), 2.4993);
});

test("outcomes match the program", () => {
  assert.equal(outcomeFor(DIR_UP, 100n, 101n), OUTCOME_WIN);
  assert.equal(outcomeFor(DIR_UP, 100n, 99n), OUTCOME_LOSS);
  assert.equal(outcomeFor(DIR_DOWN, 100n, 99n), OUTCOME_WIN);
  assert.equal(outcomeFor(DIR_DOWN, 100n, 100n), OUTCOME_TIE);
});

test("account discriminator is Anchor's sha256('account:Player')", () => {
  const d = createHash("sha256").update("account:Player").digest().subarray(0, 8);
  assert.deepEqual([...PLAYER_DISCRIMINATOR], [...d]);
});

test("tiny and exponent-form prices", () => {
  assert.equal(toScaledPrice(6.343e-7), 634_300n);
  assert.equal(toScaledPrice(1e-12), 1n);
  assert.throws(() => toScaledPrice(1e-13));
  assert.equal(toScaledPrice(1.5e21 / 1e15), 1_500_000n * 1_000_000_000_000n);
});
