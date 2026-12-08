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
  const palettes = ["default", "chamber-blue", "plasma-violet", "titanium-slate"];
  const savedPalette = read("palette");
  root.dataset.palette = palettes.includes(savedPalette) ? savedPalette : "default";
  const views = { "/equipment": "equipment", "/maintenance-work": "work" };
  root.dataset.workspaceView = views[location.pathname] ?? "overview";

  document.addEventListener("DOMContentLoaded", () => {
    const settings = document.querySelector("[data-dashboard-settings]");
    if (!settings) return;

    const trigger = settings.querySelector("summary");
    for (const key of ["theme", "palette"]) {
      const attribute = "data-dashboard-" + key;
      const buttons = settings.querySelectorAll("[" + attribute + "]");
      const syncSelection = () => {
        for (const button of buttons) {
          button.setAttribute("aria-pressed", String(button.getAttribute(attribute) === root.dataset[key]));
        }
      };

      syncSelection();
      for (const button of buttons) {
        button.addEventListener("click", () => {
          const value = button.getAttribute(attribute);
          root.dataset[key] = value;
          write(key, value);
          syncSelection();
        });
      }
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
