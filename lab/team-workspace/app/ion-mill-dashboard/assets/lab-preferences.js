(() => {
  const prefix = "wafers-team-workspace-";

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
    language: () => read("language") === "en" ? "en" : "ko",
  };
  document.documentElement.dataset.theme = read("theme") === "light" ? "light" : "dark";
  const views = { "/equipment": "equipment", "/maintenance-work": "work" };
  document.documentElement.dataset.workspaceView = views[location.pathname] ?? "overview";
})();
