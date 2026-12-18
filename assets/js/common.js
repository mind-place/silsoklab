/* 실속계산랩 · 공통 스크립트 (광고 자리 미리보기 토글 등) */
(function () {
  'use strict';

  var STORAGE_KEY = 'silsok_ad_preview';

  function applyAdPreview(on) {
    document.documentElement.classList.toggle('ad-off', !on);
  }

  function readAdPreview() {
    try {
      var v = window.localStorage.getItem(STORAGE_KEY);
      return v === null ? true : v === 'on';
    } catch (e) {
      return true;
    }
  }

  function saveAdPreview(on) {
    try {
      window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
    } catch (e) { /* storage may be unavailable (private mode, file://) */ }
  }

  function init() {
    var toggles = document.querySelectorAll('[data-ad-toggle]');
    if (!toggles.length) return;

    var current = readAdPreview();
    applyAdPreview(current);
    toggles.forEach(function (t) { t.checked = current; });

    toggles.forEach(function (t) {
      t.addEventListener('change', function () {
        current = t.checked;
        applyAdPreview(current);
        saveAdPreview(current);
        toggles.forEach(function (other) { other.checked = current; });
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

/* 숫자 포맷 도우미: 계산기 스크립트에서 공용으로 사용 */
window.SilSok = window.SilSok || {};
window.SilSok.fmt = function (n, digits) {
  if (!isFinite(n)) return '0';
  var d = digits || 0;
  return Number(n).toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d });
};
window.SilSok.won = function (n) {
  return window.SilSok.fmt(Math.round(n)) + '원';
};
window.SilSok.parseNumber = function (value) {
  if (typeof value === 'number') return value;
  if (value === null || typeof value === 'undefined') return 0;
  var cleaned = String(value).replace(/,/g, '').replace(/\s/g, '').replace(/[^0-9.\-]/g, '');
  var n = Number(cleaned);
  return isFinite(n) ? n : 0;
};
