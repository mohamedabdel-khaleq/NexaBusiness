export const THEME_CHANGE_EVENT = "nexabusiness:theme-change";

const validThemes = new Set(["light", "dark"]);

export function getThemePreference(storage = localStorage) {
  return storage.getItem("theme") === "dark" ? "dark" : "light";
}

export function saveThemePreference(
  theme,
  {
    storage = localStorage,
    root = document.documentElement,
    eventTarget = window,
  } = {}
) {
  if (!validThemes.has(theme)) {
    throw new TypeError(`Unsupported theme preference: ${theme}`);
  }

  storage.setItem("theme", theme);
  root.classList.toggle("dark", theme === "dark");
  eventTarget.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

export function subscribeToThemePreference(
  listener,
  eventTarget = window
) {
  eventTarget.addEventListener(THEME_CHANGE_EVENT, listener);
  eventTarget.addEventListener("storage", listener);

  return () => {
    eventTarget.removeEventListener(THEME_CHANGE_EVENT, listener);
    eventTarget.removeEventListener("storage", listener);
  };
}
