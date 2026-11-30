/** Fixed, non-diagnostic message for an unconfirmed private operation. */
export const PRIVATE_RPC_FAILURE_MESSAGE =
  "Não foi possível confirmar a operação. Consulte o portal antes de tentar novamente.";

/** Compiler-owned filename, not client payload or header. */
export function isAffiliateFunctionSource(filename: unknown): boolean {
  return (
    typeof filename === "string" &&
    filename.replace(/\\/g, "/") === "src/lib/affiliate-functions.ts"
  );
}

/** Preserve the normal return contract, including explicit business failures.
 * Unexpected throws must not be serialized with provider details or stack.
 */
export async function protectAffiliateFunctionResult<T>(
  filename: unknown,
  next: () => Promise<T>,
): Promise<T> {
  if (!isAffiliateFunctionSource(filename)) return next();
  try {
    return await next();
  } catch {
    const error = new Error(PRIVATE_RPC_FAILURE_MESSAGE);
    // Seroval can serialize the stack, even in production. Remove it.
    delete error.stack;
    throw error;
  }
}
