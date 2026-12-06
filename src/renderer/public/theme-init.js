// Runs before first paint so the page opens in the saved theme without a flash.
(() => {
  let preference = 'system';
  try { preference = localStorage.getItem('mintzy.theme') || 'system'; } catch { /* storage unavailable */ }
  const dark = preference === 'dark' || (preference !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
