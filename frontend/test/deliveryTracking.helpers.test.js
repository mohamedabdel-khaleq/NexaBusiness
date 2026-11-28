import assert from "node:assert/strict";
import test from "node:test";
import {
  getDriverLocationFreshness,
  getTrackingArrivalInfo,
} from "../src/pages/deliveryTracking.helpers.js";

test("classifies a driver location recorded before delivery as stale", () => {
  assert.equal(
    getDriverLocationFreshness(
      "2026-09-23T15:46:07.722Z",
      "2026-11-28T17:44:59.769Z"
    ),
    "stale"
  );
});

test("classifies a driver location recorded during or after delivery as current", () => {
  assert.equal(
    getDriverLocationFreshness(
      "2026-11-28T17:45:00.000Z",
      "2026-11-28T17:44:59.769Z"
    ),
    "current"
  );
});

test("does not treat a location with unknown timestamps as current", () => {
  assert.equal(getDriverLocationFreshness(null, "2026-11-28T17:44:59.769Z"), "unknown");
  assert.equal(
    getDriverLocationFreshness("not-a-date", "2026-11-28T17:44:59.769Z"),
    "unknown"
  );
});

test("delivered tracking shows completion time instead of estimated arrival", () => {
  assert.deepEqual(
    getTrackingArrivalInfo(
      "DELIVERED",
      "2026-11-28T19:30:00.000Z",
      "2026-11-29T12:00:00.000Z"
    ),
    {
      label: "Completed",
      timestamp: "2026-11-28T19:30:00.000Z",
    }
  );
});

test("delivered tracking uses a neutral message without a reliable completion time", () => {
  assert.deepEqual(
    getTrackingArrivalInfo(
      "DELIVERED",
      null,
      "2026-11-29T12:00:00.000Z"
    ),
    {
      label: "Delivery status",
      message: "Delivery completed",
    }
  );
  assert.equal(
    getTrackingArrivalInfo("DELIVERED", "not-a-date", "2026-11-29T12:00:00Z")
      .message,
    "Delivery completed"
  );
});

test("non-delivered tracking preserves estimated arrival", () => {
  assert.deepEqual(
    getTrackingArrivalInfo(
      "IN_TRANSIT",
      "2026-11-28T19:30:00.000Z",
      "2026-11-29T12:00:00.000Z"
    ),
    {
      label: "Estimated arrival",
      timestamp: "2026-11-29T12:00:00.000Z",
    }
  );
});
