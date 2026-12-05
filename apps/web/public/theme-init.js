// Runs before the app loads so the page never flashes the wrong theme.
(function () {
  var preference = 'system';
  try {
    preference = localStorage.getItem('fakestore.theme') || 'system';
  } catch {
    // Storage can be unavailable (privacy modes); fall back to the system setting.
  }
  var dark =
    preference === 'dark' ||
    (preference === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
})();
