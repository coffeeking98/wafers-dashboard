(() => {
  const prefix = "wafers-team-workspace-";
  const root = document.documentElement;

  function read(key) {
    try {
      return localStorage.getItem(prefix + key);
    } catch {
      return null;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(prefix + key, value);
    } catch {
      // The controls still work for the current page.
    }
  }

  window.wafersLab = {
    read,
    write,
    language: () => root.dataset.dashboardLanguage ?? (read("language") === "en" ? "en" : "ko"),
  };
  root.dataset.theme = read("theme") === "light" ? "light" : "dark";
  const views = { "/equipment": "equipment", "/maintenance-work": "work" };
  root.dataset.workspaceView = views[location.pathname] ?? "overview";

  document.addEventListener("DOMContentLoaded", () => {
    const settings = document.querySelector("[data-dashboard-settings]");
    if (!settings) return;

    const trigger = settings.querySelector("summary");
    const themeButtons = settings.querySelectorAll("[data-dashboard-theme]");

    function syncThemeButtons() {
      for (const button of themeButtons) {
        button.setAttribute("aria-pressed", String(button.dataset.dashboardTheme === root.dataset.theme));
      }
    }

    syncThemeButtons();
    for (const button of themeButtons) {
      button.addEventListener("click", () => {
        const theme = button.dataset.dashboardTheme;
        root.dataset.theme = theme;
        write("theme", theme);
        syncThemeButtons();
      });
    }

    document.addEventListener("click", (event) => {
      if (settings.open && !settings.contains(event.target)) settings.open = false;
    });
    settings.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !settings.open) return;
      event.preventDefault();
      settings.open = false;
      trigger.focus();
    });
  });
})();
