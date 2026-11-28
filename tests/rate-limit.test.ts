import { describe, it, expect } from "vitest";
import { MemoryRateStore } from "../src/auth/rate-limit/store";
describe("MemoryRateStore", () => {
  it("counts requests inside a fixed window", async () => {
    const store = new MemoryRateStore();
    expect((await store.hit("ip:1", 10000)).count).toBe(1);
    expect((await store.hit("ip:1", 10000)).count).toBe(2);
  });
});
