import { pathToFileURL } from "node:url";
import { checkAffiliatePublicRelease } from "./check-affiliate-public-release.mjs";
import hosting from "./check-affiliate-hosting-privacy.cjs";

const required = [
  "authorized real applicant and private receipt acceptance",
  "authorized team account and role acceptance",
  "controlled notification delivery and reconciliation",
  "dedicated database migration review",
  "rights to use commercial media and legal approval",
  "explicit production intake approval",
];
/** Read-only. All evidence must pass independently; no production approval is issued here. */
export async function evaluateAffiliateLaunch({
  expectedEntry,
  expectedMarker,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (typeof expectedEntry !== "string" || !/^index-[A-Za-z0-9_-]+\.js$/.test(expectedEntry))
    throw Error("invalid_expected_entry");
  if (typeof expectedMarker !== "string" || !/^r77-[a-f0-9]{64}$/.test(expectedMarker))
    throw Error("invalid_expected_marker");
  const result = await Promise.allSettled([
    checkAffiliatePublicRelease({ expectedEntry, expectedMarker, strictReferrer: true, fetchImpl }),
    hosting.audit(fetchImpl, "https://vonixhair.com", expectedEntry, expectedMarker),
  ]);
  const release = result[0].status === "fulfilled" ? result[0].value : null;
  const privacy = result[1].status === "fulfilled" ? result[1].value : null;
  const releasePassed =
    release?.checked === 60 &&
    release.strictPublicChecksPassed === true &&
    release.candidateEntryMatched === true &&
    release.releaseGate.status === "READY_FOR_AUTHORIZED_ACCEPTANCE";
  const privacyPassed =
    privacy?.rows.length === 10 &&
    privacy.status === "KNOWN_SIGNATURES_AND_HTTP_GATE_PASSED" &&
    privacy.candidateEntryMatched === true;
  const consistent =
    release?.candidateMarkerMatched === true &&
    privacy?.candidateMarkerMatched === true &&
    release?.deployedEntry === expectedEntry &&
    privacy?.rows.filter((x) => x.method === "GET").every((x) => x.entry === expectedEntry) ===
      true;
  const ready = releasePassed && privacyPassed && consistent;
  return {
    status: ready ? "READY_FOR_AUTHORIZED_OPERATIONAL_ACCEPTANCE" : "BLOCKED",
    expectedEntry,
    expectedMarker,
    publicChecks: {
      release: releasePassed,
      privacy: privacyPassed,
      revisionConsistent: consistent,
    },
    release,
    privacy,
    pendingOperationalEvidence: required,
    productionApproved: false,
    realApplicationTested: false,
    realDeliveryTested: false,
    readOnly: true,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    const entries = args.filter((x) => x.startsWith("--expected-entry="));
    const markers = args.filter((x) => x.startsWith("--expected-marker="));
    if (args.length !== 2 || entries.length !== 1 || markers.length !== 1)
      throw Error("invalid_argument");
    const report = await evaluateAffiliateLaunch({
      expectedEntry: entries[0].slice("--expected-entry=".length),
      expectedMarker: markers[0].slice("--expected-marker=".length),
    });
    console.log(JSON.stringify(report, null, 2));
    if (report.status === "BLOCKED") process.exitCode = 1;
  } catch {
    console.error(
      "Expected exact compiled entry and server marker: --expected-entry=index-....js --expected-marker=r77-...",
    );
    process.exitCode = 1;
  }
}
