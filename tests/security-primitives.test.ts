import { describe, it, expect } from "vitest";
import { randomToken, sha256, safeEqualHex } from "../src/auth/crypto";
describe("security primitives", () => {
  it("generates high entropy opaque tokens and hashes them", () => {
    const token = randomToken();
    expect(token.length).toBeGreaterThan(32);
    expect(sha256(token)).toHaveLength(64);
  });
  it("compares hashes in constant time after validating encoding", () => {
    const a = sha256("secret-a"), b = sha256("secret-b");
    expect(safeEqualHex(a, a)).toBe(true);
    expect(safeEqualHex(a, b)).toBe(false);
    expect(safeEqualHex("bad", a)).toBe(false);
  });
});
