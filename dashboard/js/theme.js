// [화면 테마] 밝게(기본, 크림 올리브) / 어둡게. head 에서 defer·async 없이 읽는다: 화면을 그리기 전에 정해야 깜빡이지 않는다.
// 대시보드(index.html)와 로그인 화면(login.html)이 같이 쓴다. 일반 script 라 최상위 이름은 IIFE 안에 둔다.
// 선택은 localStorage 'wafers.theme' 에 저장 (로그아웃·탭을 닫아도 유지되는 화면 취향).
// 토글 단추: [data-theme-toggle] 가 붙은 단추. 누르면 테마를 바꾸고 'wafers:themechange' 이벤트를 보낸다.
'use strict';
(() => {
  const KEY = 'wafers.theme';
  const root = document.documentElement;
  // 저장된 값이 'dark' 일 때만 어둡게, 나머지(처음 방문 포함)는 밝게
  const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const apply = theme => { root.dataset.theme = theme === 'dark' ? 'dark' : 'light'; };
  apply(saved());

  // 단추는 아이콘만: 지금 밝으면 달(누르면 어둡게), 어두우면 해(누르면 밝게). 뜻은 aria-label·툴팁으로 알린다
  const MOON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  const SUN = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const label = button => {
    const dark = root.dataset.theme === 'dark';
    const text = dark ? '밝은 화면으로 전환' : '어두운 화면으로 전환';
    button.innerHTML = dark ? SUN : MOON;
    button.setAttribute('aria-label', text);
    button.title = text;                                  // 마우스를 올리면 보이는 툴팁
  };

  window.wafersTheme = {
    get: () => root.dataset.theme,
    set(theme) {
      apply(theme);
      try { localStorage.setItem(KEY, root.dataset.theme); } catch { /* 저장 못 해도 이번 화면에는 적용 */ }
      document.querySelectorAll('[data-theme-toggle]').forEach(label);
      window.dispatchEvent(new CustomEvent('wafers:themechange', { detail: root.dataset.theme }));
    },
  };

  // 다른 탭에서 바꾼 경우도 따라간다
  window.addEventListener('storage', event => { if (event.key === KEY) window.wafersTheme.set(event.newValue); });

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-theme-toggle]').forEach(button => {
      label(button);
      button.addEventListener('click', () => window.wafersTheme.set(root.dataset.theme === 'dark' ? 'light' : 'dark'));
    });
  });
})();
