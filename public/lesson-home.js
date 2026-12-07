/* A persistent way back to the homepage on every lesson: a real link (works with middle-click, long-press and
   assistive tech), pinned top-left where "back" lives on the web, with a 44px tap target (a 32px pill plus an invisible margin). On phone-sized cards it sits in the empty band above the title. */
(function () {
  if (document.getElementById('lesson-home')) return;
  var css = '#lesson-home{position:fixed;z-index:50;top:max(4px,env(safe-area-inset-top,0px));left:max(8px,env(safe-area-inset-left,0px));display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 10px;border-radius:16px;font:600 14px/1 Figtree,system-ui,-apple-system,"Segoe UI",sans-serif;color:#6B6C62;text-decoration:none;-webkit-tap-highlight-color:transparent}' +
    '#lesson-home::after{content:"";position:absolute;inset:-6px -4px}#lesson-home:hover{color:#22251F;background:rgba(127,127,110,.12)}#lesson-home:focus-visible{outline:2px solid #4F8A62;outline-offset:1px}' +
    '@media (prefers-color-scheme:dark){#lesson-home{color:#9A9B91}#lesson-home:hover{color:#ECE9DF}}' +
    ':root[data-theme=dark] #lesson-home{color:#9A9B91}:root[data-theme=light] #lesson-home{color:#6B6C62}' +
    'body.ed #lesson-home{display:none}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var a = document.createElement('a'); a.id = 'lesson-home'; a.href = '/'; a.setAttribute('aria-label', 'Back to home');
  a.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg><span>Home</span>';
  document.body.insertBefore(a, document.body.firstChild);
})();
