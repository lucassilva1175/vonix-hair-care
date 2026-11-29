import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  withRequestErrorContext,
  isPrivateAffiliateErrorContext,
  recordRequestError,
  consumeRequestError,
} from "@/lib/affiliate-error-context.server";

const sink = vi.fn();
const original = console.error;
let capture: typeof import("@/lib/error-capture");

beforeAll(async () => {
  console.error = sink;
  capture = await import("@/lib/error-capture");
});
afterAll(() => {
  console.error = original;
});
beforeEach(() => sink.mockClear());

describe("request-local diagnostic privacy", () => {
  it("never expands or records private exceptions, objects or extra arguments", async () => {
    await withRequestErrorContext(true, async () => {
      await Promise.resolve();
      const error = new Error("SYNTHETIC_PRIVATE_MESSAGE", {
        cause: { detail: "SYNTHETIC_PRIVATE_CAUSE" },
      });
      console.error(error, { data: "SYNTHETIC_OBJECT" }, "SYNTHETIC_STRING");
      recordRequestError(error);
      expect(capture.consumeLastCapturedError()).toBeUndefined();
      expect(sink.mock.calls).toEqual([["[vonix-affiliate] internal-error"]]);
    });
  });
  it("preserves only the exact approved explicit categories", () => {
    withRequestErrorContext(true, () => {
      console.error("[vonix-affiliate] dispatch-exception");
      console.error("[vonix-affiliate] catastrophic-ssr-error");
      console.error("[vonix-affiliate] dispatch-exception", "SYNTHETIC_EXTRA");
    });
    expect(sink.mock.calls).toEqual([
      ["[vonix-affiliate] dispatch-exception"],
      ["[vonix-affiliate] catastrophic-ssr-error"],
      ["[vonix-affiliate] internal-error"],
    ]);
  });
  it("retains commerce diagnostics and consumes the error only once", () => {
    const err = new Error("synthetic commerce diagnosis");
    withRequestErrorContext(false, () => {
      console.error(err);
      expect(sink.mock.calls[0]?.[0]).toContain("synthetic commerce diagnosis");
      expect(capture.consumeLastCapturedError()).toBe(err);
      expect(capture.consumeLastCapturedError()).toBeUndefined();
    });
  });
  it("does not retain raw exceptions outside a request", () => {
    const err = new Error("synthetic outside request");
    console.error(err);
    expect(capture.consumeLastCapturedError()).toBeUndefined();
    withRequestErrorContext(false, () => {
      expect(capture.consumeLastCapturedError()).toBeUndefined();
    });
  });
  it("isolates overlapping commerce and affiliate requests and restores context", async () => {
    let release!: () => void;
    const pause = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = new Error("synthetic first commerce request");
    const second = new Error("synthetic second commerce request");
    const a = withRequestErrorContext(false, async () => {
      console.error(first);
      await pause;
      expect(isPrivateAffiliateErrorContext()).toBe(false);
      expect(consumeRequestError()).toBe(first);
    });
    const b = withRequestErrorContext(true, async () => {
      console.error(new Error("SYNTHETIC_PRIVATE_CONCURRENT"));
      await Promise.resolve();
      expect(isPrivateAffiliateErrorContext()).toBe(true);
      expect(consumeRequestError()).toBeUndefined();
    });
    const c = withRequestErrorContext(false, async () => {
      await Promise.resolve();
      expect(consumeRequestError()).toBeUndefined();
      console.error(second);
      expect(consumeRequestError()).toBe(second);
    });
    await Promise.all([b, c]);
    release();
    await a;
    expect(consumeRequestError()).toBeUndefined();
    expect(JSON.stringify(sink.mock.calls)).not.toContain("SYNTHETIC_PRIVATE_CONCURRENT");
  });
  it("keeps nested contexts independent", () => {
    const err = new Error("synthetic outer");
    withRequestErrorContext(false, () => {
      recordRequestError(err);
      withRequestErrorContext(true, () => {
        expect(consumeRequestError()).toBeUndefined();
        recordRequestError(new Error("synthetic private nested"));
      });
      expect(consumeRequestError()).toBe(err);
    });
  });
  it("expires captured errors inside the same request", () => {
    vi.useFakeTimers();
    try {
      withRequestErrorContext(false, () => {
        recordRequestError(new Error("synthetic expired"));
        vi.advanceTimersByTime(5001);
        expect(consumeRequestError()).toBeUndefined();
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
