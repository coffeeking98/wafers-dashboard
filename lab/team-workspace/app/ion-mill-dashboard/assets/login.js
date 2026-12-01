(() => {
  const translations = {
    ko: {
      loginTitle: "WAFERS — 데모 로그인",
      loginHeading: "로그인",
      loginDemoLabel: "데모",
      loginIntro: "팀 계정에 맞는 대시보드가 열립니다.",
      loginError: "ID 또는 비밀번호를 확인해 주세요.",
      loginIdLabel: "계정 ID",
      loginIdPlaceholder: "팀 계정 ID를 입력하세요",
      loginPasswordLabel: "비밀번호",
      loginPasswordPlaceholder: "비밀번호를 입력하세요",
      loginShowPassword: "비밀번호 보기",
      loginHidePassword: "비밀번호 숨기기",
      loginSubmit: "로그인",
      demoSignIn: "시연 로그인",
      demoOperations: "운영팀으로 입장",
      demoMaintenance: "설비·정비팀으로 입장",
      demoSignInError: "로그인 화면이 만료됐습니다. 팀을 다시 선택해 주세요.",
      loginCredentialHint: "운영·정비 테스트 계정은 미리보기 터미널에서 확인할 수 있습니다.",
      loginBrandLabel: "반도체 설비 모니터링",
      loginBrandTitle: "식각 설비 운영·정비",
      loginBrandCopy: "운영팀은 전체 설비 현황을, 정비팀은 점검 대기열과 이상 부품을 확인합니다.",
      loginStatusHeading: "데모 시스템 상태",
      loginStatusRefresh: "새로고침",
      loginStatusModules: "감시 중인 모듈",
      loginStatusDelivery: "데모 전송률",
      loginChecking: "미리보기 서버를 확인하는 중",
      loginConnected: "미리보기 서버 응답 확인",
      loginUnavailable: "미리보기 서버 응답 없음",
      loginFooter: "로컬 데모",
    },
    en: {
      loginTitle: "WAFERS — Demo sign-in",
      loginHeading: "Sign in",
      loginDemoLabel: "Demo",
      loginIntro: "Sign in with your team account to open the operations or maintenance dashboard.",
      loginError: "Check your ID or password.",
      loginIdLabel: "Account ID",
      loginIdPlaceholder: "Enter your team account ID",
      loginPasswordLabel: "Password",
      loginPasswordPlaceholder: "Enter your password",
      loginShowPassword: "Show password",
      loginHidePassword: "Hide password",
      loginSubmit: "Sign in",
      demoSignIn: "Demo sign-in",
      demoOperations: "Operations team",
      demoMaintenance: "Maintenance team",
      demoSignInError: "The sign-in page expired. Choose a team to try again.",
      loginCredentialHint: "Find the operations and maintenance test accounts in the preview terminal.",
      loginBrandLabel: "Semiconductor Equipment Monitoring",
      loginBrandTitle: "Etch Equipment Operations & Maintenance",
      loginBrandCopy: "Operations tracks the fleet. Maintenance reviews inspection priorities and affected components.",
      loginStatusHeading: "Demo system status",
      loginStatusRefresh: "Refresh",
      loginStatusModules: "Monitored modules",
      loginStatusDelivery: "Demo delivery rate",
      loginChecking: "Checking preview server…",
      loginConnected: "Preview server responding",
      loginUnavailable: "Preview server unavailable",
      loginFooter: "Local demo",
    },
  };

  let language = wafersLab.language();
  const switchLanguage = document.querySelector("#login-language-toggle");
  const togglePassword = document.querySelector("#toggle-password-btn");
  const password = document.querySelector("#password-input");
  const icon = document.querySelector("#toggle-password-icon");
  const connection = document.querySelector("#lab-login-connection");
  const monitored = document.querySelector("#lab-login-monitored");
  const delivery = document.querySelector("#lab-login-delivery");
  const refresh = document.querySelector("#lab-status-refresh");

  function updatePasswordLabel() {
    const visible = password.type === "text";
    const text = translations[language];
    icon.textContent = visible ? "visibility_off" : "visibility";
    togglePassword.setAttribute("aria-label", visible ? text.loginHidePassword : text.loginShowPassword);
  }

  function updateConnection(state) {
    const labels = { loading: "loginChecking", online: "loginConnected", offline: "loginUnavailable" };
    connection.dataset.state = state;
    connection.textContent = translations[language][labels[state]];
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
    switchLanguage.textContent = language === "ko" ? "English" : "한국어";
    switchLanguage.lang = language === "ko" ? "en" : "ko";
    updatePasswordLabel();
    updateConnection(connection.dataset.state);
  }

  async function refreshStatus() {
    refresh.disabled = true;
    updateConnection("loading");
    try {
      const response = await fetch("/api/demo-status", { cache: "no-store" });
      if (!response.ok) throw new Error("Demo status request failed");
      const summary = await response.json();
      monitored.textContent = summary.monitored + " / " + summary.total;
      delivery.textContent = summary.deliveryPercent.toFixed(2) + "%";
      updateConnection("online");
    } catch {
      monitored.textContent = "–";
      delivery.textContent = "–";
      updateConnection("offline");
    } finally {
      refresh.disabled = false;
    }
  }

  togglePassword.addEventListener("click", () => {
    password.type = password.type === "password" ? "text" : "password";
    updatePasswordLabel();
  });
  switchLanguage.addEventListener("click", () => {
    language = language === "ko" ? "en" : "ko";
    wafersLab.write("language", language);
    applyLanguage();
  });
  refresh.addEventListener("click", refreshStatus);

  const query = new URLSearchParams(window.location.search);
  document.querySelector("#login-error").hidden = query.get("error") !== "1";
  document.querySelector("#demo-login-error").hidden = query.get("demo") !== "expired";

  applyLanguage();
  refreshStatus();
})();

window.addEventListener("pagehide", (event) => {
  if (event.persisted) document.documentElement.style.visibility = "hidden";
});

window.addEventListener("pageshow", (event) => {
  if (event.persisted) window.location.reload();
});
