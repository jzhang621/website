// Glossary pages: open the editor when the address has ?edit (or ?edit=KEY the first time).
(function () {
  if (!/[?&]edit\b/.test(location.search)) return;
  var s = document.createElement("script");
  s.src = "/glossary-547397ce/editor.js?v=2";
  document.head.appendChild(s);
})();
