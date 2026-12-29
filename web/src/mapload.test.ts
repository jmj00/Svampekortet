import { describe, expect, it } from "vitest";
import { RELOAD_WINDOW_MS, claimAutoReload, withRetry } from "./mapload";

const noSleep = (): Promise<void> => Promise.resolve();

describe("withRetry", () => {
  it("returns the first success", async () => {
    let calls = 0;
    const result = await withRetry(
      async (n) => {
        calls++;
        if (n < 2) throw new Error("flaky");
        return "ok";
      },
      [10, 10],
      noSleep,
    );
    expect(result).toBe("ok");
    expect(calls).toBe(3);
  });

  it("gives up after one attempt more than there are delays", async () => {
    let calls = 0;
    const slept: number[] = [];
    await expect(
      withRetry(
        async () => {
          calls++;
          throw new Error("down");
        },
        [1000, 3000],
        async (ms) => {
          slept.push(ms);
        },
      ),
    ).rejects.toThrow("down");
    expect(calls).toBe(3);
    expect(slept).toEqual([1000, 3000]);
  });
});

function memoryStorage(): {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
} {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

describe("claimAutoReload", () => {
  it("reloads once, then not again within the window", () => {
    const storage = memoryStorage();
    expect(claimAutoReload(storage, true, 1_000_000)).toBe(true);
    expect(claimAutoReload(storage, true, 1_000_000 + 1000)).toBe(false);
    expect(claimAutoReload(storage, true, 1_000_000 + RELOAD_WINDOW_MS + 1)).toBe(true);
  });

  it("never reloads offline or without storage", () => {
    expect(claimAutoReload(memoryStorage(), false, 1)).toBe(false);
    expect(claimAutoReload(null, true, 1)).toBe(false);
  });

  it("never reloads when storage throws", () => {
    const broken = {
      getItem: (): string | null => {
        throw new Error("blocked");
      },
      setItem: (): void => {},
    };
    expect(claimAutoReload(broken, true, 1)).toBe(false);
  });
});
