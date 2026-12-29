/**
 * Unit test for `src/http/edge-gates.ts` (2026-12-29). Run from apps/web:
 *   node --test scripts/edge-gates-test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { edgeGate } from "../src/http/edge-gates.ts";

const nav = { "Sec-Fetch-Mode": "navigate", Accept: "text/html" };
const at = (url: string, init: RequestInit = { headers: nav }) => edgeGate(new Request(url, init));

test("www answers a private 301 to the apex, path and query kept", () => {
  const res = at("https://www.seanperez.net/contacts/sean-perez/?q=a");
  assert.equal(res?.status, 301);
  assert.equal(res?.headers.get("Location"), "https://seanperez.net/contacts/sean-perez/?q=a");
  // No shared cache keeps it.
  assert.match(res?.headers.get("Cache-Control") ?? "", /\bprivate\b/);
});

test("www: a page's own requests are not redirected (a cached page may be on www)", () => {
  const url = "https://www.seanperez.net/contacts/";
  assert.equal(at(url, { method: "POST", headers: { "Sec-Fetch-Mode": "cors" }, body: "x" }), null);
  assert.equal(at(`${url}q-data.json`, { headers: { "Sec-Fetch-Mode": "cors", Accept: "*/*" } }), null);
  assert.equal(at("https://www.seanperez.net/api/nodes/ws", { headers: { Upgrade: "websocket" } }), null);
  // No fetch metadata (curl, an old browser): HTML asked for = a page load.
  assert.equal(at(url, { headers: { Accept: "text/html" } })?.status, 301);
  assert.equal(at(url, { headers: { Accept: "application/json" } }), null);
});

test("the apex and other hosts go on to the router", () => {
  assert.equal(at("https://seanperez.net/contacts/"), null);
  assert.equal(at("http://localhost:5173/"), null);
});

test("scanners' paths are a plain 404; the site's own paths are not", () => {
  for (const path of ["/wp-login.php", "/.env", "/xmlrpc.php", "/wp-admin/", "/.git/config", "/x/backup.sql"]) {
    const res = at(`https://seanperez.net${path}`);
    assert.equal(res?.status, 404, path);
    assert.match(res?.headers.get("Content-Type") ?? "", /text\/plain/);
  }
  for (const path of ["/", "/feed.xml", "/feed/hello/", "/q-data.json", "/manifest.json", "/service-worker.js", "/contacts/local/a1/"]) {
    assert.equal(at(`https://seanperez.net${path}`), null, path);
  }
});
