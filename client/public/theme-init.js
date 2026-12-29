// Runs before first paint (see index.html) to avoid a flash of the wrong theme or colour scheme.
try {
  var t = localStorage.getItem('theme');
  document.documentElement.dataset.theme = t === 'dark' ? t : 'light';
  var p = localStorage.getItem('palette');
  if (p === 'lagoon' || p === 'graphite') document.documentElement.dataset.palette = p;
} catch (e) {}
