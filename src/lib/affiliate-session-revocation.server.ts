import { createHash } from "node:crypto";
import { affiliateDatabaseConfig } from "./affiliate-database.server";

export type AffiliateSessionRevocationProof = Readonly<{ fingerprint: string; expiresAt: string }>;

export function affiliateRevocationProof(
  kind: "legacy" | "member",
  verifiedToken: string,
  expires: number,
): AffiliateSessionRevocationProof {
  // Hash the authenticated body rather than its textual signature encoding.
  // Equivalent encodings of the same signature cannot evade revocation.
  // The signed body includes an unpredictable nonce; no raw token or identity is stored.
  return {
    fingerprint: createHash("sha256")
      .update("vonix-affiliate-revocation:v1:" + kind + ":")
      .update(verifiedToken.slice(0, verifiedToken.lastIndexOf(".")))
      .digest("hex"),
    expiresAt: new Date(expires).toISOString(),
  };
}

async function call(
  operation: "vonix_affiliate_session_not_revoked" | "vonix_affiliate_revoke_session",
  proof: AffiliateSessionRevocationProof,
): Promise<boolean> {
  try {
    const db = affiliateDatabaseConfig();
    if (!db || !/^[a-f0-9]{64}$/.test(proof.fingerprint)) return false;
    const expires = Date.parse(proof.expiresAt);
    if (!Number.isFinite(expires) || expires > Date.now() + 2 * 60 * 60 * 1000 + 5000)
      return false;
    const revoke = operation === "vonix_affiliate_revoke_session";
    const body = JSON.stringify({ p_fingerprint: proof.fingerprint, p_expires_at: proof.expiresAt });
    // The SQL revocation is idempotent. Retry only once on transient transport failure,
    // including a response lost after commit. Never retry a denial, redirect or malformed body.
    for (let attempt = 0; attempt < (revoke ? 2 : 1); attempt++) {
      let response: Response;
      try {
        response = await fetch(db.url + "/rest/v1/rpc/" + operation, {
          method: "POST", headers: db.headers, body, redirect: "manual",
          signal: AbortSignal.timeout(revoke ? 3000 : 6000),
        });
      } catch {
        if (revoke && attempt === 0) continue;
        return false;
      }
      if (revoke && attempt === 0 && [502, 503, 504].includes(response.status)) continue;
      return response.ok && (await response.json()) === true;
    }
    return false;
  } catch {
    return false;
  }
}

export const affiliateSessionNotRevoked = (proof: AffiliateSessionRevocationProof) =>
  call("vonix_affiliate_session_not_revoked", proof);
export const revokeAffiliateSession = (proof: AffiliateSessionRevocationProof) =>
  call("vonix_affiliate_revoke_session", proof);
