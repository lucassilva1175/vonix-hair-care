import { AsyncLocalStorage } from "node:async_hooks";

type ErrorContext = {
  affiliate: boolean;
  captured?: { error: unknown; at: number };
};

const storage = new AsyncLocalStorage<ErrorContext>();
const TTL_MS = 5_000;

/** Each invocation owns its error capture. Never replay another request's error. */
export function withRequestErrorContext<T>(affiliate: boolean, run: () => T): T {
  return storage.run({ affiliate }, run);
}

export function isPrivateAffiliateErrorContext(): boolean {
  return storage.getStore()?.affiliate === true;
}

export function recordRequestError(error: unknown): void {
  const context = storage.getStore();
  if (!context || context.affiliate) return;
  context.captured = { error, at: Date.now() };
}

export function consumeRequestError(): unknown {
  const context = storage.getStore();
  if (!context || context.affiliate) return undefined;
  const captured = context.captured;
  delete context.captured;
  return captured && Date.now() - captured.at <= TTL_MS ? captured.error : undefined;
}
