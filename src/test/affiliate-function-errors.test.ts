import { describe, expect, it, vi } from "vitest";
import {
  PRIVATE_RPC_FAILURE_MESSAGE,
  isAffiliateFunctionSource,
  protectAffiliateFunctionResult,
} from "@/lib/affiliate-function-errors";

describe("affiliate function result privacy", () => {
  it.each(["src/lib/affiliate-functions.ts", "src\\lib\\affiliate-functions.ts"])(
    "recognizes the exact compiler source: %s",
    (filename) => expect(isAffiliateFunctionSource(filename)).toBe(true),
  );
  it.each([
    undefined,
    null,
    "",
    "src/lib/checkout.functions.ts",
    "src/lib/affiliate-functions.tsx",
    "../src/lib/affiliate-functions.ts",
    "src/lib/affiliate-functions.ts?x",
    "/src/lib/affiliate-functions.ts",
  ])("does not classify unrelated metadata: %s", (filename) =>
    expect(isAffiliateFunctionSource(filename)).toBe(false),
  );
  it.each([
    new Error("SYNTHETIC_PRIVATE_DETAIL", { cause: new Error("SYNTHETIC_CAUSE") }),
    { diagnostic: "SYNTHETIC_DETAIL" },
    "SYNTHETIC_STRING",
    new Response("SYNTHETIC_BODY", { status: 403 }),
  ])("replaces unexpected thrown values with a fixed error", async (failure) => {
    const next = vi.fn(async () => {
      throw failure;
    });
    try {
      await protectAffiliateFunctionResult("src/lib/affiliate-functions.ts", next);
      expect.unreachable("expected rejection");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toBe(PRIVATE_RPC_FAILURE_MESSAGE);
      expect((error as Error).stack).toBeUndefined();
      expect((error as Error).cause).toBeUndefined();
      expect(JSON.stringify(error)).not.toContain("SYNTHETIC");
    }
    expect(next).toHaveBeenCalledTimes(1);
  });
  it("does not change intentional business responses or invoke twice", async () => {
    const result = { ok: false, reason: "Inscrições fechadas" };
    const next = vi.fn(async () => result);
    expect(await protectAffiliateFunctionResult("src/lib/affiliate-functions.ts", next)).toBe(
      result,
    );
    expect(next).toHaveBeenCalledTimes(1);
  });
  it("preserves unrelated commerce exceptions by identity", async () => {
    const failure = new Error("commerce control");
    await expect(
      protectAffiliateFunctionResult("src/lib/checkout.functions.ts", async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);
  });
});
