import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";

const temp = mkdtempSync(join(process.cwd(), ".calendar-test-"));
await build({
  entryPoints: ["src/pages/calendar/HostCalendarPage.tsx"],
  outfile: join(temp, "page.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  jsx: "automatic",
  define: { "import.meta.env": "{}" },
  loader: { ".css": "empty" },
  logLevel: "silent",
});
const { HostCalendarPage } = await import(
  pathToFileURL(join(temp, "page.mjs")).href
);
const model = await import(
  pathToFileURL(join(process.cwd(), "src/calendar/model.ts")).href
);

test("date ranges and overlapping reservations preserve checkout and separate lanes", () => {
  assert.equal(model.validDate("2026-02-30"), false);
  assert.equal(model.shiftDate("2026-12-31", 1), "2027-01-01");
  const stays = model.layoutStays(
    [
      { id: "a", from: "2026-09-29", to: "2026-10-02" },
      { id: "b", from: "2026-10-01", to: "2026-10-03" },
      { id: "c", from: "2026-10-03", to: "2026-10-05" },
    ],
    "2026-10-01",
    14,
  );
  assert.equal(stays[0].start, 0);
  assert.equal(stays[0].end, 1.5);
  assert.notEqual(stays[0].lane, stays[1].lane);
  assert.equal(stays[2].lane, 0);
});

test("host can select nights and manage them; failed refresh never retains open availability", async () => {
  const dom = new JSDOM('<div id="root"></div>', {
    url: "https://example.test/calendar",
  });
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    fetch: globalThis.fetch,
  };
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let failing = false;
  const dates = model.dateKeys("2026-10-01");
  globalThis.fetch = async (url) => ({
    ok: !failing,
    json: async () =>
      String(url).includes("/calendar?")
        ? {
            from: dates[0],
            to: "2026-10-15",
            page: 1,
            total: 1,
            hasMore: false,
            items: [
              {
                id: "p1",
                name: "Casa demo",
                timezone: "America/Puerto_Rico",
                state: "READY",
                today: dates[0],
                photoUrl: null,
                reservations: [],
                blocks: [],
                days: dates.map((date) => ({
                  date,
                  rate: 90,
                  minimumNights: 2,
                  status: "OPEN",
                })),
              },
            ],
          }
        : { items: [{ id: "p1", name: "Casa demo" }] },
  });
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => {
      root.render(
        React.createElement(
          MemoryRouter,
          { initialEntries: ["/calendar?from=2026-10-01"] },
          React.createElement(HostCalendarPage),
        ),
      );
    });
    assert.equal(document.querySelectorAll(".hc-day").length, 14);
    const nights = document.querySelectorAll(".hc-day button");
    await act(async () => nights[1].click());
    await act(async () => nights[3].click());
    assert.match(
      document.querySelector(".hc-primary").getAttribute("href"),
      /from=2026-10-02&to=2026-10-04/,
    );
    assert.equal(document.querySelectorAll(".hc-day.selected").length, 3);
    failing = true;
    await act(async () => document.querySelector(".hc-heading button").click());
    assert.ok(document.querySelector('[role="alert"]'));
    assert.equal(document.querySelectorAll(".hc-day").length, 0);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});
test("Single restores the monthly calendar, supports month navigation and property changes, and returns to Multi", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-10-01T12:00:00Z") });
  const dom = new JSDOM('<div id="root"></div>', { url: "https://example.test/calendar" });
  const previous = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch };
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const calls = [];
  globalThis.fetch = async (url) => {
    const path = String(url); calls.push(path);
    return { ok: true, json: async () => path.endsWith('/api/dashboard/properties')
      ? { items: [{id:'p1',name:'First property'},{id:'p2',name:'Second property'}] }
      : path.includes('/calendar?') ? { page:1,total:0,hasMore:false,items:[] }
      : { item:{name:'Property',baseNightlyRate:90},rates:[],items:[] } };
  };
  const root = createRoot(document.getElementById('root'));
  try {
    await act(async () => root.render(React.createElement(MemoryRouter, {initialEntries:['/calendar?propertyId=p1&from=2026-10-01']},React.createElement(HostCalendarPage))));
    assert.ok(document.querySelector('.pgc-calendarGrid'));
    assert.equal(document.querySelector('.hc-scroll'),null);
    assert.equal(document.querySelector('.pgc-missionControlCard'),null);
    assert.equal(document.querySelector('.pgc-summaryGrid'),null);
    assert.ok(document.querySelector('.pgs-panel'));
    assert.equal(document.querySelector('.pgc-rangeActionPanel'),null);
    assert.match(document.querySelector('.pgc-monthTitle').textContent,/October 2026/);
    assert.equal(document.querySelector('.pgc-subtitle'),null);
    assert.equal(calls.some(url=>url.includes('/api/dashboard/calendar?') || url.includes('/mission-control')),false);
    await act(async () => document.querySelectorAll('.pgc-iconButton')[1].click());
    assert.match(document.querySelector('.pgc-monthTitle').textContent,/November 2026/);
    assert.match(document.querySelector('.pgc-summaryCard').textContent,/0%November 2026 · 0 booked · 0 blocked/);
    await act(async () => document.querySelectorAll('.pgc-iconButton')[0].click());
    await act(async () => document.querySelector('[data-calendar-date="2026-10-20"]').click());
    assert.ok(document.querySelector('.pgc-rangeActionPanel'));
    const select = document.querySelector('.hc-controls select');
    await act(async () => {select.value='p2';select.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});
    assert.ok(calls.some(url=>url.includes('/properties/p2/nightly-rates')));
    await act(async () => document.querySelector('.hc-segment button').click());
    assert.equal(document.querySelector('.pgc-calendarGrid'),null);
    assert.equal(document.querySelector('.pgc-summaryCard'),null);
    assert.ok(calls.some(url=>url.includes('/api/dashboard/calendar?')));
  } finally {
    await act(async()=>root.unmount());dom.window.close();Object.assign(globalThis,previous);delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});

test("Single excludes cancelled stays while preserving active bookings, checkout and manual blocks", async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: "https://example.test/calendar" });
  const previous = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch };
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let summaryFailure = false;
  const stays = [
    { id: "cancelled", guestName: "Cancelled guest", status: "CANCELLED", operationalStatus: "CANCELLED", checkIn: "2026-12-30T20:00:00Z", checkOut: "2027-01-01T15:00:00Z" },
    { id: "active", guestName: "Active guest", status: "ACTIVE", operationalStatus: "UPCOMING", checkIn: "2026-12-31T20:00:00Z", checkOut: "2027-01-01T15:00:00Z" },
    { id: "january", guestName: "January guest", status: "ACTIVE", checkIn: "2027-01-02T20:00:00Z", checkOut: "2027-01-08T15:00:00Z" },
    { id: "cancelled-on-block", status: "CANCELLED", checkIn: "2026-12-28T20:00:00Z", checkOut: "2026-12-29T15:00:00Z" },
    { id: "operational-cancelled", operationalStatus: "CANCELLED", checkIn: "2026-12-27T20:00:00Z", checkOut: "2026-12-28T15:00:00Z" },
  ];
  globalThis.fetch = async (url) => {
    const path = String(url);
    return { ok: !(summaryFailure && path.endsWith("/blocked-dates")), json: async () =>
      path.endsWith("/api/dashboard/properties") ? { items: [{ id: "p1", name: "Demo" }] }
      : path.includes("/api/dashboard/reservations?") ? { items: stays }
      : path.endsWith("/blocked-dates") ? { items: [{ id: "block", startDate: "2026-12-28", endDate: "2026-12-29" }] }
      : { item: { name: "Demo", baseNightlyRate: 90 }, rates: [], items: [] }
    };
  };
  const root = createRoot(document.getElementById("root"));
  const day = (date) => document.querySelector(`[data-calendar-date="${date}"]`);
  try {
    await act(async () => root.render(React.createElement(MemoryRouter, { initialEntries: ["/calendar?propertyId=p1&from=2026-12-01"] }, React.createElement(HostCalendarPage))));
    assert.match(day("2026-12-30").getAttribute("aria-label"), /Available/);
    assert.match(day("2026-12-27").getAttribute("aria-label"), /Available/);
    assert.match(day("2026-12-28").getAttribute("aria-label"), /Blocked/);
    assert.match(day("2026-12-31").getAttribute("aria-label"), /Booked.*Active guest/);
    assert.match(day("2027-01-01").getAttribute("aria-label"), /Available/);
    assert.doesNotMatch(document.querySelector(".pgc-calendarGrid").textContent, /Cancelled guest/);
    const summary = () => document.querySelector(".pgc-summaryCard").textContent;
    assert.match(summary(), /3%December 2026 · 1 booked · 1 blocked/);
    await act(async () => document.querySelectorAll(".pgc-iconButton")[1].click());
    assert.match(summary(), /19%January 2027 · 6 booked · 0 blocked/);
    summaryFailure = true;
    await act(async () => document.querySelectorAll(".pgc-iconButton")[0].click());
    assert.match(summary(), /—December 2026 · Monthly summary unavailable/);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});

test("Single does not report zero after block or unblock readback fails and recovers on refresh", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-01T12:00:00Z") });
  const dom = new JSDOM('<div id="root"></div>', { url: "https://example.test/calendar" });
  const previous = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch };
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const keep = { id: "keep", startDate: "2026-12-14", endDate: "2026-12-15" };
  const target = { id: "target", startDate: "2026-12-16", endDate: "2026-12-17" };
  let blocks = [keep];
  let readback = "valid";
  let writes = 0;
  globalThis.fetch = async (url, options) => {
    const path = String(url);
    const method = options?.method ?? "GET";
    const response = (data, ok = true) => ({ ok, json: async () => data });
    if (path.endsWith("/blocked-dates") && method === "POST") {
      blocks = [keep, target]; writes++;
      return response({});
    }
    if (path.endsWith("/blocked-dates/target") && method === "DELETE") {
      blocks = [keep]; writes++;
      return response({});
    }
    if (path.endsWith("/blocked-dates")) {
      if (readback === "error") return response({ error: "offline" }, false);
      if (readback === "malformed") return response({ items: null });
      return response({ items: blocks });
    }
    if (path.endsWith("/api/dashboard/properties")) return response({ items: [{ id: "p1", name: "Demo" }] });
    return response({ item: { name: "Demo", baseNightlyRate: 90 }, rates: [], items: [] });
  };
  const root = createRoot(document.getElementById("root"));
  const summary = () => document.querySelector(".pgc-summaryCard").textContent;
  const clickDay = () => document.querySelector('[data-calendar-date="2026-12-16"]').click();
  const clickAction = (label) => [...document.querySelectorAll(".pgc-rangeActionPanel button")]
    .find(button => button.textContent === label).click();
  const refresh = () => document.querySelector(".hc-heading button").click();
  try {
    await act(async () => root.render(React.createElement(MemoryRouter, { initialEntries: ["/calendar?propertyId=p1&from=2026-12-01"] }, React.createElement(HostCalendarPage))));
    assert.match(summary(), /0%December 2026 · 0 booked · 1 blocked/);
    await act(async () => clickDay());
    readback = "error";
    await act(async () => clickAction("Block Dates"));
    assert.equal(writes, 1);
    assert.match(summary(), /—December 2026 · Monthly summary unavailable/);
    readback = "valid";
    await act(async () => refresh());
    assert.match(summary(), /0%December 2026 · 0 booked · 2 blocked/);
    await act(async () => clickDay());
    readback = "malformed";
    await act(async () => clickAction("Unblock Dates"));
    assert.equal(writes, 2);
    assert.match(summary(), /—December 2026 · Monthly summary unavailable/);
    readback = "valid";
    await act(async () => refresh());
    assert.match(summary(), /0%December 2026 · 0 booked · 1 blocked/);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});

test.after(() => rmSync(temp, { recursive: true, force: true }));
