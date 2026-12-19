const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  { audit, routes } = require("./check-affiliate-hosting-privacy.cjs");
const origin = "https://vonix.invalid",
  baseHeaders = {
    "content-type": "text/html; charset=utf-8",
    "referrer-policy": "no-referrer",
    "cache-control": "private, no-store, max-age=0",
    "x-robots-tag": "noindex, nofollow, noarchive",
  };
const html = '<html><script type="module" src="/assets/index-synthetic.js"></script></html>';
function fixture(change) {
  return async (url, opts) => {
    assert.equal(opts.credentials, "omit");
    assert.equal(opts.redirect, "manual");
    assert.ok(["GET", "HEAD"].includes(opts.method));
    const route = new URL(url).pathname;
    const v = {
      status: 200,
      headers: { ...baseHeaders },
      body: opts.method === "HEAD" ? null : html,
    };
    if (change) change(v, route, opts.method);
    return new Response(v.body, { status: v.status, headers: v.headers });
  };
}
test("clean isolated origin passes all 10 responses", async () => {
  const r = await audit(fixture(), origin);
  assert.equal(r.rows.length, 10);
  assert.equal(r.status, "KNOWN_SIGNATURES_AND_HTTP_GATE_PASSED");
  assert.equal(r.productionApproved, false);
});
test("hosting override and provider script are separate blocking findings", async () => {
  const r = await audit(
    fixture((v, p, m) => {
      v.headers["referrer-policy"] = "strict-origin-when-cross-origin";
      if (m === "GET") v.body += '<script src="/__l5e/events.js"></script>';
    }),
    origin,
  );
  assert.equal(r.status, "BLOCKED");
  assert.deepEqual(r.findings, { referrer_policy: 10, provider_telemetry_signature: 5 });
});
for (const p of routes)
  test("detect telemetry on " + p, async () => {
    const r = await audit(
      fixture((v, route, m) => {
        if (route === p && m === "GET") v.body += '<script src="/__l5e/events.123.js"></script>';
      }),
      origin,
    );
    assert.equal(r.findings.provider_telemetry_signature, 1);
  });
for (const [field, value, issue] of [
  ["cache-control", "private, no-store, public", "cache_policy"],
  ["cache-control", "private, no-store, s-maxage=10", "cache_policy"],
  ["cache-control", "no-store", "cache_policy"],
  ["x-robots-tag", "noindex, nofollow", "robots_policy"],
  ["x-robots-tag", "noindex, nofollow, noarchive, index", "robots_policy"],
  ["referrer-policy", "origin", "referrer_policy"],
])
  test("refuses " + field + " " + value, async () => {
    const r = await audit(
      fixture((v, p) => {
        if (p !== routes[0]) v.headers[field] = value;
      }),
      origin,
    );
    assert.equal(r.findings[issue], 8);
  });
test("detects commercial tracker signature", async () => {
  const r = await audit(
    fixture((v, p, m) => {
      if (m === "GET") v.body += '<script src="https://connect.facebook.net/test.js"></script>';
    }),
    origin,
  );
  assert.equal(r.findings.commercial_tracker_signature, 5);
});
test("detects escaped known provider path", async () => {
  const r = await audit(
    fixture((v, p, m) => {
      if (m === "GET") v.body += String.raw`<script>const x="\/__l5e\/events.js"</script>`;
    }),
    origin,
  );
  assert.equal(r.findings.provider_telemetry_signature, 5);
});
test("redirect never passes", async () => {
  const r = await audit(
    fixture((v) => {
      v.status = 302;
      v.headers.location = "/";
    }),
    origin,
  );
  assert.equal(r.findings.unexpected_status_or_redirect, 10);
});
test("non HTML never passes", async () => {
  const r = await audit(
    fixture((v) => (v.headers["content-type"] = "application/json")),
    origin,
  );
  assert.equal(r.findings.not_html, 5);
});
test("missing application entry never passes", async () => {
  const r = await audit(
    fixture((v, p, m) => {
      if (m === "GET") v.body = "<html></html>";
    }),
    origin,
  );
  assert.equal(r.findings.missing_app_entry, 5);
});
test("bounded HTML read", async () => {
  const r = await audit(
    fixture((v, p, m) => {
      if (m === "GET") v.body = "x".repeat(2 * 1024 * 1024 + 1);
    }),
    origin,
  );
  assert.equal(r.findings.html_size_limit, 5);
});
test("failed transport never passes", async () => {
  const r = await audit(async () => {
    throw Error("synthetic");
  }, origin);
  assert.equal(r.findings.request_or_read_failed, 10);
});
for (const u of [
  "http://vonix.invalid",
  "https://vonix.invalid/path",
  "https://vonix.invalid?query=x",
  "https://u:p@vonix.invalid",
])
  test("reject malformed target origin", async () => {
    await assert.rejects(audit(fixture(), u), /invalid_origin/);
  });

test("checks exact candidate entry on all five documents", async () => {
  const r = await audit(fixture(), origin, "index-synthetic.js");
  assert.equal(r.candidateEntryMatched, true);
  assert.equal(r.status, "KNOWN_SIGNATURES_AND_HTTP_GATE_PASSED");
  const stale = await audit(fixture(), origin, "index-stale.js");
  assert.equal(stale.candidateEntryMatched, false);
  assert.equal(stale.findings.candidate_entry_mismatch, 5);
  assert.equal(stale.status, "BLOCKED");
});
test("rejects inconsistent compiled entry", async () => {
  const r = await audit(
    fixture((v, p, m) => {
      if (p === routes[1] && m === "GET")
        v.body = '<html><script src="/assets/index-other.js"></script></html>';
    }),
    origin,
  );
  assert.equal(r.findings.inconsistent_app_entry, 1);
  assert.equal(r.status, "BLOCKED");
});
test("invalid candidate entry rejected before request", async () => {
  let calls = 0;
  await assert.rejects(
    audit(
      async () => {
        calls++;
        return new Response();
      },
      origin,
      "../index.js",
    ),
    /invalid_expected_entry/,
  );
  assert.equal(calls, 0);
});

test("landing alone must have no-referrer but keeps public cache and indexing", async () => {
  const publicLanding = (v, p) => {
    if (p === routes[0]) {
      v.headers["cache-control"] = "public, max-age=60";
      v.headers["x-robots-tag"] = "index, follow";
    }
  };
  const pass = await audit(fixture(publicLanding), origin);
  assert.equal(pass.status, "KNOWN_SIGNATURES_AND_HTTP_GATE_PASSED");
  const fail = await audit(
    fixture((v, p) => {
      publicLanding(v, p);
      if (p === routes[0]) delete v.headers["referrer-policy"];
    }),
    origin,
  );
  assert.equal(fail.status, "BLOCKED");
  assert.deepEqual(fail.findings, { referrer_policy: 2 });
});
