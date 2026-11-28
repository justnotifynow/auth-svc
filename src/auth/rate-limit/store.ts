export interface RateStore {
  hit(
    key: string,
    windowMs: number,
  ): Promise<{ count: number; resetAt: number }>;
}
export class MemoryRateStore implements RateStore {
  private values = new Map<string, { count: number; resetAt: number }>();
  async hit(key: string, windowMs: number) {
    const now = Date.now();
    let item = this.values.get(key);
    if (!item || item.resetAt <= now) {
      item = { count: 0, resetAt: now + windowMs };
      this.values.set(key, item);
    }
    item.count++;
    return item;
  }
}
