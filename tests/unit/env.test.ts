import { afterEach, describe, expect, it } from "vitest";
import { EnvError, getDbEnv, getHashSecret, resetEnvCacheForTests } from "@/lib/env";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
  resetEnvCacheForTests();
});

describe("environment validation", () => {
  it("parses valid values and applies defaults", () => {
    process.env.MONGODB_URI = "mongodb+srv://u:p@cluster.example.net/";
    process.env.MONGODB_DB = "worthacent_dev";
    delete process.env.MONGODB_MAX_POOL_SIZE;
    delete process.env.CLICK_EVENT_RETENTION_DAYS;
    expect(getDbEnv()).toMatchObject({ MONGODB_DB: "worthacent_dev", MONGODB_MAX_POOL_SIZE: 10, CLICK_EVENT_RETENTION_DAYS: 90 });
  });

  it("rejects bad values without echoing the URI", () => {
    process.env.MONGODB_URI = "postgres://user:SUPERSECRET@host/db";
    process.env.MONGODB_DB = "worthacent_dev";
    let message = "";
    try {
      getDbEnv();
    } catch (e) {
      expect(e).toBeInstanceOf(EnvError);
      message = (e as Error).message;
    }
    expect(message).toContain("MONGODB_URI");
    expect(message).not.toContain("SUPERSECRET");
  });

  it("rejects invalid database names", () => {
    process.env.MONGODB_URI = "mongodb://localhost:27017";
    process.env.MONGODB_DB = "bad name/with$chars";
    expect(() => getDbEnv()).toThrow(EnvError);
  });

  it("requires a long HASH_SECRET", () => {
    process.env.HASH_SECRET = "short";
    expect(() => getHashSecret()).toThrow(/at least 32/);
    process.env.HASH_SECRET = "x".repeat(32);
    expect(getHashSecret()).toHaveLength(32);
  });
});
