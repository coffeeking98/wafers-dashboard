(() => {
  const translations = {
    ko: {
      loginTitle: "WAFERS — 로그인",
      loginHeading: "로그인",
      loginDemoLabel: "TEST",
      loginIntro: "팀 계정으로 설비 대시보드에 접속합니다.",
      loginError: "ID 또는 비밀번호를 확인해 주세요.",
      loginIdLabel: "계정 ID",
      loginIdPlaceholder: "팀 계정 ID를 입력하세요",
      loginPasswordLabel: "비밀번호",
      loginPasswordPlaceholder: "비밀번호를 입력하세요",
      loginShowPassword: "비밀번호 보기",
      loginHidePassword: "비밀번호 숨기기",
      loginSubmit: "로그인",
      quickLoginHeading: "빠른 로그인",
      quickLoginOperations: "운영으로 로그인",
      quickLoginMaintenance: "설비로 로그인",
      quickLoginAdmin: "관리자로 로그인",
      loginCredentialHint: "운영·정비 테스트 계정은 미리보기 터미널에서도 확인할 수 있습니다.",
      loginBrandLabel: "반도체 설비 모니터링",
      loginBrandTitle: "식각 설비 운영·정비",
      loginBrandCopy: "운영·설비팀이 장비 현황, 냉각 위험도와 관련 경보를 확인합니다.",
      loginStatusHeading: "시스템 상태",
      loginStatusRefresh: "새로고침",
      loginStatusModules: "감시 중인 모듈",
      loginStatusDelivery: "활성 경보",
      loginChecking: "DB 연결 확인 중",
      loginConnected: "DB 연결됨",
      loginUnavailable: "DB 연결 확인 불가",
    },
    en: {
      loginTitle: "WAFERS — Sign in",
      loginHeading: "Sign in",
      loginDemoLabel: "TEST",
      loginIntro: "Sign in with your team account to open the equipment dashboard.",
      loginError: "Check your ID or password.",
      loginIdLabel: "Account ID",
      loginIdPlaceholder: "Enter your team account ID",
      loginPasswordLabel: "Password",
      loginPasswordPlaceholder: "Enter your password",
      loginShowPassword: "Show password",
      loginHidePassword: "Hide password",
      loginSubmit: "Sign in",
      quickLoginHeading: "Quick sign-in",
      quickLoginOperations: "Sign in as Operations",
      quickLoginMaintenance: "Sign in as Equipment",
      quickLoginAdmin: "Sign in as Admin",
      loginCredentialHint: "Find the operations and maintenance test accounts in the preview terminal.",
      loginBrandLabel: "Semiconductor Equipment Monitoring",
      loginBrandTitle: "Etch Equipment Operations & Maintenance",
      loginBrandCopy: "Operations and equipment teams can review equipment status, cooling risk, and alerts.",
      loginStatusHeading: "System status",
      loginStatusRefresh: "Refresh",
      loginStatusModules: "Monitored modules",
      loginStatusDelivery: "Active alarms",
      loginChecking: "Checking database connection…",
      loginConnected: "Database connected",
      loginUnavailable: "Database connection unavailable",
    },
  };

  const switchLanguage = document.querySelector("#login-language-toggle");
  let language = switchLanguage ? wafersLab.language() : "ko";
  const togglePassword = document.querySelector("#toggle-password-btn");
  const password = document.querySelector("#password-input");
  const icon = document.querySelector("#toggle-password-icon");
  const connection = document.querySelector("#lab-login-db-connection");
  const statusInterval = 10_000;
  let statusTimer;
  let checkingStatus = false;

  function updatePasswordLabel() {
    const visible = password.type === "text";
    const text = translations[language];
    icon.textContent = visible ? "visibility_off" : "visibility";
    togglePassword.setAttribute("aria-label", visible ? text.loginHidePassword : text.loginShowPassword);
  }

  function updateConnection(state) {
    const labels = { loading: "loginChecking", online: "loginConnected", offline: "loginUnavailable" };
    connection.dataset.state = state;
    const label = translations[language][labels[state]];
    if (connection.textContent !== label) connection.textContent = label;
  }

  function applyLanguage() {
    const text = translations[language];
    document.documentElement.lang = language;
    document.querySelectorAll("[data-i18n]").forEach((element) => {
      const value = text[element.dataset.i18n];
      if (value !== undefined) element.textContent = value;
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
      element.placeholder = text[element.dataset.i18nPlaceholder];
    });
    if (switchLanguage) {
      switchLanguage.textContent = language === "ko" ? "English" : "한국어";
      switchLanguage.lang = language === "ko" ? "en" : "ko";
    }
    updatePasswordLabel();
    updateConnection(connection.dataset.state);
  }

  async function refreshStatus() {
    if (document.hidden || checkingStatus) return;
    checkingStatus = true;
    try {
      const response = await fetch("/api/db-status", {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      const connected = response.ok && (await response.json()).connected === true;
      updateConnection(connected ? "online" : "offline");
    } catch {
      updateConnection("offline");
    } finally {
      checkingStatus = false;
      if (!document.hidden) statusTimer = window.setTimeout(refreshStatus, statusInterval);
    }
  }

  togglePassword.addEventListener("click", () => {
    password.type = password.type === "password" ? "text" : "password";
    updatePasswordLabel();
  });
  switchLanguage?.addEventListener("click", () => {
    language = language === "ko" ? "en" : "ko";
    wafersLab.write("language", language);
    applyLanguage();
  });
  document.addEventListener("visibilitychange", () => {
    window.clearTimeout(statusTimer);
    if (!document.hidden) refreshStatus();
  });

  document.querySelector("#login-error").hidden =
    new URLSearchParams(window.location.search).get("error") !== "1";

  applyLanguage();
  refreshStatus();
})();

window.addEventListener("pagehide", (event) => {
  if (event.persisted) document.documentElement.style.visibility = "hidden";
});

window.addEventListener("pageshow", (event) => {
  if (event.persisted) window.location.reload();
});
