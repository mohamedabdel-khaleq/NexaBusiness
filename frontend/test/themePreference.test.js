import assert from "node:assert/strict";
import test from "node:test";
import {
  getThemePreference,
  saveThemePreference,
  THEME_CHANGE_EVENT,
} from "../src/services/themePreference.js";

function createStorage() {
  const values = new Map();

  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test("theme preference defaults to light and persists across reads", () => {
  const storage = createStorage();
  const toggledClasses = [];
  const dispatchedEvents = [];
  const root = {
    classList: {
      toggle: (className, enabled) => toggledClasses.push([className, enabled]),
    },
  };
  const eventTarget = {
    dispatchEvent: (event) => dispatchedEvents.push(event.type),
  };

  assert.equal(getThemePreference(storage), "light");

  saveThemePreference("dark", { storage, root, eventTarget });

  assert.equal(getThemePreference(storage), "dark");
  assert.deepEqual(toggledClasses, [["dark", true]]);
  assert.deepEqual(dispatchedEvents, [THEME_CHANGE_EVENT]);
});

test("unsupported themes are rejected without changing the saved preference", () => {
  const storage = createStorage();

  assert.throws(
    () =>
      saveThemePreference("system", {
        storage,
        root: { classList: { toggle() {} } },
        eventTarget: { dispatchEvent() {} },
      }),
    { name: "TypeError" }
  );
  assert.equal(getThemePreference(storage), "light");
});
