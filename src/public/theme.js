(function (root) {
  'use strict';

  function resolveTheme(saved, prefersDark) {
    if (saved === 'dark' || saved === 'light') return saved;
    return prefersDark ? 'dark' : 'light';
  }

  function nextTheme(current) {
    return current === 'dark' ? 'light' : 'dark';
  }

  const api = { resolveTheme, nextTheme };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.ReqTheme = api;
})(typeof window !== 'undefined' ? window : globalThis);
