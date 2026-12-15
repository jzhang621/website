// Glossary editor. Opened by loader.js when the address has ?edit.
// Tap any text to edit it. Changes save on their own a moment after you stop typing.
(function () {
  "use strict";
  var SLUG = "glossary-547397ce";
  var PAGE = (document.querySelector('meta[name="glossary-page"]') || {}).content;
  if (!PAGE) return;

  // ---------- edit key: ?edit=KEY the first time, then remembered on this device ----------
  var LS = "glossaryEditKey";
  var m = /[?&]edit=([^&#]+)/.exec(location.search);
  var KEY = null;
  try { KEY = localStorage.getItem(LS); } catch (e) {}
  if (m) {
    KEY = decodeURIComponent(m[1]);
    try { localStorage.setItem(LS, KEY); } catch (e) {}
    history.replaceState(null, "", location.pathname + "?edit" + location.hash);
  }

  // ---------- theme colours (same variables the pages use) ----------
  var COLORS = [
    ["ink", "var(--ink,#2a2620)", "Default text colour"],
    ["row", "var(--row,#1f6f63)", "Row · measure"],
    ["col", "var(--col,#b0481f)", "Column"],
    ["row2", "var(--row2,#5fa89b)", "Row, light"],
    ["col2", "var(--col2,#dc9067)", "Column, light"],
    ["v", "var(--v,#5a43a8)", "Input v"],
    ["out", "var(--out,#2563a8)", "Output"],
    ["dim", "var(--dim,#8a8274)", "Gray"],
  ];

  var KEYS = {
    Symbols: ["ᵀ", "⁻¹", "×", "·", "−", "±", "=", "≠", "≈", "≤", "≥", "→", "↦", "⇒", "∈", "∉", "⊂", "∀", "∃", "∑", "∏", "√", "∞", "∂", "∇", "‖", "⊥", "∘", "⊗", "⟨", "⟩", "ℝ", "ℝ²", "ℝⁿ", "°", "…", "′", "½"],
    Greek: ["α", "β", "γ", "δ", "ε", "θ", "λ", "μ", "π", "σ", "φ", "ω", "Δ", "Σ", "Λ", "Φ", "Ω", "ℬ"],
    Build: [
      ["vector", "Bold vector in the chosen colour"],
      ["transpose", "Superscript T"],
      ["inverse", "Superscript −1"],
      ["entry", "Aᵢⱼ entry"],
      ["norm", "‖v‖"],
      ["frac", "a / b"],
    ],
  };

  // ---------- styles ----------
  var css = document.createElement("style");
  css.textContent = [
    "[data-ek]{border-radius:4px;outline:1px dashed transparent;outline-offset:3px;transition:outline-color .15s,background .15s;cursor:text;-webkit-user-select:text;user-select:text}",
    ".ge-on [data-ek]:hover{outline-color:rgba(90,67,168,.35)}",
    ".ge-on [data-ek]:focus{outline:2px solid rgba(90,67,168,.55);background:rgba(255,255,255,.7)}",
    ".ge-on main [data-ek].ge-edited{box-shadow:inset 3px 0 0 rgba(90,67,168,.35)}",
    ".ge-on nav.tabs a[data-ek]:focus{outline-offset:-3px}",
    "#ge-pill{position:fixed;top:10px;right:10px;z-index:1000;display:flex;align-items:center;gap:8px;font:13px/1 -apple-system,system-ui,sans-serif;background:#1d1a15;color:#fff;border-radius:18px;padding:6px 6px 6px 12px;box-shadow:0 4px 16px rgba(0,0,0,.18)}",
    "#ge-pill .ge-dot{width:8px;height:8px;border-radius:50%;background:#7fd1a3}",
    "#ge-pill.saving .dot{background:#f2c14e}#ge-pill.error .dot{background:#ff6b5b}",
    "#ge-pill button{font:inherit;color:#1d1a15;background:#fff;border:0;border-radius:13px;height:26px;padding:0 12px;cursor:pointer}",
    "#ge-bar{position:fixed;left:0;right:0;bottom:0;z-index:1000;background:rgba(250,248,243,.97);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);border-top:1px solid rgba(60,45,20,.14);box-shadow:0 -6px 20px rgba(60,45,20,.08);font:15px -apple-system,system-ui,sans-serif;color:#1d1a15;transform:translateY(110%);transition:transform .18s ease;touch-action:manipulation;-webkit-user-select:none;user-select:none}",
    "#ge-bar.ge-show{transform:translateY(var(--kb,0px))}",
    "#ge-bar .ge-row{display:flex;align-items:center;gap:6px;padding:8px 10px;overflow-x:auto;scrollbar-width:none}",
    "#ge-bar .ge-row::-webkit-scrollbar{display:none}",
    "#ge-bar button{flex:0 0 auto;min-width:44px;height:44px;border:1px solid rgba(60,45,20,.14);background:#fff;border-radius:10px;font:inherit;color:inherit;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0 10px;-webkit-tap-highlight-color:transparent}",
    "#ge-bar button.ge-sel{background:#1d1a15;color:#fff;border-color:#1d1a15}",
    "#ge-bar button:active{transform:scale(.95)}",
    "#ge-bar .ge-sep{flex:0 0 1px;height:28px;background:rgba(60,45,20,.14);margin:0 4px}",
    "#ge-bar .ge-sw{min-width:36px;width:36px;height:36px;border-radius:50%;padding:0;border:2px solid #fff;box-shadow:0 0 0 1px rgba(60,45,20,.2)}",
    "#ge-bar .ge-sw{color:#1d1a15!important}#ge-bar .ge-sw.ge-sel{box-shadow:0 0 0 2px #1d1a15}",
    "#ge-bar .ge-serif{font-family:'GelasioEmb',Gelasio,Georgia,serif;font-size:18px}",
    "#ge-pad{display:none;border-bottom:1px solid rgba(60,45,20,.1)}",
    "#ge-bar.ge-padopen #ge-pad{display:block}",
    "#ge-pad .ge-tabsel{display:flex;gap:6px;padding:8px 10px 0}",
    "#ge-pad .ge-tabsel button{height:32px;min-width:0;border-radius:16px;font-size:13px}",
    "#ge-pad .ge-grid{display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px 10px;max-height:min(40vh,170px);overflow-y:auto;-webkit-overflow-scrolling:touch}",
    "#ge-pad .ge-grid button{min-width:48px}",
    "#ge-toast{position:fixed;left:50%;top:56px;transform:translateX(-50%);z-index:1001;background:#1d1a15;color:#fff;font:13px -apple-system,system-ui,sans-serif;padding:8px 14px;border-radius:16px;opacity:0;transition:opacity .2s;pointer-events:none}",
    "#ge-toast.ge-show{opacity:1}",
    ".ge-on main{padding-bottom:180px}",
  ].join("\n");
  document.head.appendChild(css);
  document.documentElement.classList.add("ge-on");

  // ---------- helpers ----------
  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }
  var toastT;
  function toast(msg) {
    var t = document.getElementById("ge-toast") || document.body.appendChild(el("div", { id: "ge-toast" }));
    t.textContent = msg; t.classList.add("ge-show");
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("ge-show"); }, 1800);
  }
  var ZW = "\u200b";
  function clean(html) {
    var d = el("div", {}, html.replace(/\u200b/g, "").replace(/&nbsp;|\u00a0/g, " "));
    // drop empty formatting shells and stray line breaks
    var changed = true;
    while (changed) {
      changed = false;
      d.querySelectorAll("b,i,sub,sup,span,u,s").forEach(function (n) {
        if (!n.textContent) { n.remove(); changed = true; }
      });
    }
    d.querySelectorAll("br").forEach(function (n) { n.remove(); });
    return d.innerHTML.trim();
  }

  // ---------- blocks ----------
  var blocks = Array.prototype.slice.call(document.querySelectorAll("[data-ek]"));
  var original = {};
  var history_ = {};
  blocks.forEach(function (b) {
    b.setAttribute("contenteditable", "true");
    b.setAttribute("spellcheck", "false");
    b.setAttribute("autocorrect", "off");
    history_[b.dataset.ek] = [];
  });

  // Master text, to tell which blocks carry an edit and to reset them.
  fetch("/" + SLUG + "/raw/" + PAGE + ".html", { cache: "no-store" })
    .then(function (r) { return r.text(); })
    .then(function (t) {
      var doc = new DOMParser().parseFromString(t, "text/html");
      doc.querySelectorAll("[data-ek]").forEach(function (n) { original[n.dataset.ek] = n.innerHTML; });
      blocks.forEach(markEdited);
    })
    .catch(function () {});
  function markEdited(b) {
    var o = original[b.dataset.ek];
    b.classList.toggle("ge-edited", o != null && clean(o) !== clean(b.innerHTML));
  }

  // ---------- status pill ----------
  var pill = el("div", { id: "ge-pill" }, '<span class="ge-dot"></span><span class="ge-txt">Tap any text to edit</span><button type="button">Done</button>');
  document.body.appendChild(pill);
  var pillTxt = pill.querySelector(".ge-txt");
  pill.querySelector("button").addEventListener("click", function () {
    flushAll().then(function () { location.href = location.pathname + location.hash; });
  });
  function status(kind, txt) {
    pill.className = kind || "";
    pillTxt.textContent = txt;
  }
  if (!KEY) {
    status("error", "Needs the edit key");
    setTimeout(function () {
      var k = prompt("Edit key for the glossary:");
      if (k) { KEY = k.trim(); try { localStorage.setItem(LS, KEY); } catch (e) {} status("", "Tap any text to edit"); }
    }, 300);
  }

  // ---------- saving ----------
  var timers = {}, pending = {}, inflight = 0, syncT = null, syncOff = false;
  function scheduleSave(b) {
    var k = b.dataset.ek;
    pending[k] = b;
    status("saving", "Saving…");
    clearTimeout(timers[k]);
    timers[k] = setTimeout(function () { save(k); }, 600);
  }
  function save(k, html) {
    var b = pending[k] || blocks.filter(function (x) { return x.dataset.ek === k; })[0];
    delete pending[k];
    var body = html === null ? null : clean(b.innerHTML);
    if (body !== null && original[k] != null && body === clean(original[k])) body = null; // back to the master text
    inflight++;
    return fetch("/api/glossary/edits", {
      method: "POST",
      headers: { "content-type": "application/json", "x-edit-key": KEY || "" },
      body: JSON.stringify({ page: PAGE, key: k, html: body }),
      keepalive: true,
    })
      .then(function (r) {
        if (r.status === 401) { status("error", "Wrong edit key"); try { localStorage.removeItem(LS); } catch (e) {} throw 0; }
        if (!r.ok) throw 0;
        inflight--;
        markEdited(b);
        if (!inflight && !Object.keys(pending).length) status("", "All changes saved");
        scheduleSync();
      })
      .catch(function (e) {
        inflight--;
        if (e === 0 && pill.className === "error") return;
        status("error", "Offline · will retry");
        pending[k] = b;
        timers[k] = setTimeout(function () { save(k); }, 4000);
      });
  }
  function flushAll() {
    var ps = Object.keys(pending).map(function (k) { clearTimeout(timers[k]); return save(k); });
    return Promise.all(ps).then(function () { return sync(true); });
  }
  function scheduleSync() {
    if (syncOff) return;
    clearTimeout(syncT);
    syncT = setTimeout(function () { sync(false); }, 15000);
  }
  function sync(quiet) {
    if (syncOff || !KEY) return Promise.resolve();
    clearTimeout(syncT);
    return fetch("/api/glossary/sync", { method: "POST", headers: { "x-edit-key": KEY }, keepalive: true })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.reason === "no-token") { syncOff = true; return; }
        if (j && j.ok && j.changed && !quiet) toast("Copied to GitHub");
      })
      .catch(function () {});
  }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flushAll(); });

  // ---------- selection tracking ----------
  var cur = null, lastRange = null;
  function blockOf(n) {
    while (n && n !== document.body) { if (n.nodeType === 1 && n.hasAttribute("data-ek")) return n; n = n.parentNode; }
    return null;
  }
  document.addEventListener("selectionchange", function () {
    var s = getSelection();
    if (!s.rangeCount) return;
    var b = blockOf(s.anchorNode);
    if (b) { cur = b; lastRange = s.getRangeAt(0).cloneRange(); refreshState(); }
  });
  function restore() {
    if (!cur) return false;
    if (document.activeElement !== cur) cur.focus({ preventScroll: true });
    if (lastRange && cur.contains(lastRange.startContainer)) {
      var s = getSelection(); s.removeAllRanges(); s.addRange(lastRange);
    }
    return true;
  }
  function snapshot() {
    if (!cur) return;
    var h = history_[cur.dataset.ek];
    if (h[h.length - 1] !== cur.innerHTML) h.push(cur.innerHTML);
    if (h.length > 100) h.shift();
  }
  function changed() { if (cur) { scheduleSave(cur); markEditedSoon(cur); } }
  function markEditedSoon(b) { setTimeout(function () { markEdited(b); }, 0); }

  blocks.forEach(function (b) {
    var typingSnap = 0;
    b.addEventListener("focus", function () { cur = b; showBar(true); snapshot(); setTimeout(function () { keepVisible(b); }, 350); });
    b.addEventListener("blur", function () {
      setTimeout(function () { if (!blockOf(document.activeElement)) showBar(false); }, 150);
      if (pending[b.dataset.ek]) { clearTimeout(timers[b.dataset.ek]); save(b.dataset.ek); }
    });
    b.addEventListener("beforeinput", function (e) {
      if (e.inputType === "insertParagraph" || e.inputType === "insertLineBreak") e.preventDefault();
      var now = Date.now();
      if (now - typingSnap > 1200) { snapshot(); }
      typingSnap = now;
    });
    b.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); b.blur(); }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key === "z") { e.preventDefault(); act("undo"); }
      if ((e.metaKey || e.ctrlKey) && e.key === "b") { e.preventDefault(); act("b"); }
      if ((e.metaKey || e.ctrlKey) && e.key === "i") { e.preventDefault(); act("i"); }
    });
    b.addEventListener("input", function () { scheduleSave(b); markEditedSoon(b); });
    b.addEventListener("paste", function (e) {
      e.preventDefault();
      var t = (e.clipboardData || window.clipboardData).getData("text/plain").replace(/\s+/g, " ");
      snapshot();
      insertNode(document.createTextNode(t));
      changed();
    });
  });

  // Tabs: tap a tab to open it; tap the open tab again to edit its name.
  document.querySelectorAll("nav.tabs a[data-ek]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      if (a.classList.contains("on")) e.preventDefault();
      else { a.blur(); }
    });
    a.addEventListener("pointerdown", function (e) {
      if (!a.classList.contains("on")) { e.preventDefault(); location.hash = a.getAttribute("href"); }
    });
  });
  // Links on the index: tapping the name edits it; the small arrow opens the page.
  document.querySelectorAll("li a[data-ek]").forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); });
    var go = el("a", { href: a.getAttribute("href"), style: "margin-left:8px;font-size:14px;color:var(--dim,#888);text-decoration:none", contenteditable: "false" }, "open →");
    a.after(go);
  });
  var home = document.querySelector("a.home");
  if (home) home.href = home.getAttribute("href") + "?edit";

  // ---------- range operations ----------
  function insertNode(node, caretInside) {
    restore();
    var s = getSelection();
    if (!s.rangeCount) return;
    var r = s.getRangeAt(0);
    r.deleteContents();
    var lastNode = node.nodeType === 11 ? node.lastChild : node;
    r.insertNode(node);
    var nr = document.createRange();
    if (caretInside) { nr.setStart(caretInside, caretInside.length || 0); }
    else if (lastNode && lastNode.parentNode) nr.setStartAfter(lastNode);
    else return;
    nr.collapse(true);
    s.removeAllRanges(); s.addRange(nr);
    lastRange = nr.cloneRange();
  }
  function ancestor(tagTest) {
    var s = getSelection();
    if (!s.rangeCount) return null;
    var n = s.getRangeAt(0).commonAncestorContainer;
    while (n && n !== cur) { if (n.nodeType === 1 && tagTest(n)) return n; n = n.parentNode; }
    return null;
  }
  function unwrap(n) {
    var p = n.parentNode;
    while (n.firstChild) p.insertBefore(n.firstChild, n);
    p.removeChild(n);
  }
  // Wrap the selection in a new element, or, with nothing selected, start typing inside one.
  function wrap(tag, style) {
    restore();
    var s = getSelection();
    if (!s.rangeCount) return;
    var r = s.getRangeAt(0);
    var w = el(tag, style ? { style: style } : {});
    if (r.collapsed) {
      var t = document.createTextNode(ZW);
      w.appendChild(t);
      r.insertNode(w);
      var nr = document.createRange(); nr.setStart(t, 1); nr.collapse(true);
      s.removeAllRanges(); s.addRange(nr); lastRange = nr.cloneRange();
      return w;
    }
    var frag = r.extractContents();
    w.appendChild(frag);
    r.insertNode(w);
    var nr2 = document.createRange(); nr2.selectNodeContents(w);
    s.removeAllRanges(); s.addRange(nr2); lastRange = nr2.cloneRange();
    return w;
  }
  // Is the whole selection (or the caret) inside a <tag>? Works for selections that start or end between elements.
  function coveredBy(tag) {
    var s = getSelection();
    if (!s.rangeCount || !cur) return false;
    var r = s.getRangeAt(0);
    if (!cur.contains(r.commonAncestorContainer)) return false;
    var inTag = function (n) {
      while (n && n !== cur) { if (n.nodeType === 1 && n.tagName.toLowerCase() === tag) return true; n = n.parentNode; }
      return false;
    };
    if (r.collapsed) return inTag(r.startContainer);
    var w = document.createTreeWalker(cur, NodeFilter.SHOW_TEXT), n, any = false;
    while ((n = w.nextNode())) {
      if (!r.intersectsNode(n)) continue;
      var a = n === r.startContainer ? r.startOffset : 0, z = n === r.endContainer ? r.endOffset : n.length;
      if (z <= a || !n.data.slice(a, z).replace(/​/g, "")) continue;
      any = true;
      if (!inTag(n)) return false;
    }
    return any;
  }
  // Take the tag off the selected text only; the text around it keeps the tag. With a caret, typing continues without it.
  function removeTag(tag) {
    var s = getSelection(), r = s.getRangeAt(0).cloneRange(), sm, em, z = null;
    if (r.collapsed) { z = document.createTextNode(ZW); r.insertNode(z); sm = em = z; }
    else {
      sm = document.createTextNode(""); em = document.createTextNode("");
      var e = r.cloneRange(); e.collapse(false); e.insertNode(em);
      var st = r.cloneRange(); st.collapse(true); st.insertNode(sm);
    }
    var span = document.createRange(); span.setStartBefore(sm); span.setEndAfter(em);
    var els = Array.prototype.slice.call(cur.querySelectorAll(tag)).filter(function (n) { return span.intersectsNode(n); });
    var keep = function (f) { return f && f.textContent.replace(/​/g, "") !== ""; };
    els.forEach(function (a) {
      var pre = null, post = null;
      if (a.contains(sm)) { pre = document.createRange(); pre.setStart(a, 0); pre.setEndBefore(sm); }
      if (a.contains(em)) { post = document.createRange(); post.setStartAfter(em); post.setEnd(a, a.childNodes.length); }
      var pf = post ? post.extractContents() : null, bf = pre ? pre.extractContents() : null;
      if (keep(bf)) { var h1 = a.cloneNode(false); h1.appendChild(bf); a.parentNode.insertBefore(h1, a); }
      if (keep(pf)) { var h2 = a.cloneNode(false); h2.appendChild(pf); a.parentNode.insertBefore(h2, a.nextSibling); }
      unwrap(a);
    });
    var nr = document.createRange();
    if (z) { nr.setStart(z, 1); nr.collapse(true); }
    else { nr.setStartAfter(sm); nr.setEndBefore(em); }
    s.removeAllRanges(); s.addRange(nr);
    if (!z) { sm.parentNode.removeChild(sm); em.parentNode.removeChild(em); }
    lastRange = s.getRangeAt(0).cloneRange();
  }
  function toggle(tag) {
    restore();
    var s = getSelection();
    if (!s.rangeCount || !cur || !cur.contains(s.getRangeAt(0).commonAncestorContainer)) return;
    if (coveredBy(tag)) removeTag(tag);
    else { var w = wrap(tag); if (w) Array.prototype.slice.call(w.querySelectorAll(tag)).forEach(unwrap); }
  }
  function stepOut() {
    restore();
    var s = getSelection();
    if (!s.rangeCount) return;
    var n = s.getRangeAt(0).endContainer;
    var inner = null;
    while (n && n !== cur) { if (n.nodeType === 1) inner = n; n = n.parentNode; }
    if (!inner) return;
    // find the outermost formatting element around the caret and move after it
    var t = document.createTextNode(ZW);
    inner.after(t);
    var r = document.createRange(); r.setStart(t, 1); r.collapse(true);
    s.removeAllRanges(); s.addRange(r); lastRange = r.cloneRange();
  }
  function plain() {
    restore();
    var s = getSelection();
    if (!s.rangeCount) return;
    var r = s.getRangeAt(0);
    if (r.collapsed) { stepOut(); return; }
    var text = r.toString();
    r.deleteContents();
    var tn = document.createTextNode(text);
    // lift the plain text out of any formatting it sits in
    var host = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    if (host !== cur && cur.contains(host)) {
      var outer = host;
      while (outer.parentNode !== cur) outer = outer.parentNode;
      var after = document.createRange(); after.setStart(r.startContainer, r.startOffset); after.setEndAfter(outer);
      var tail = after.extractContents();
      outer.after(tn); tn.after(tail);
    } else r.insertNode(tn);
    var nr = document.createRange(); nr.selectNode(tn);
    s.removeAllRanges(); s.addRange(nr); lastRange = nr.cloneRange();
  }
  var color = COLORS[1];
  function applyColor(c) {
    color = c;
    restore();
    var s = getSelection();
    if (!s.rangeCount) return;
    var r = s.getRangeAt(0);
    var styled = ancestor(function (n) { return /color\s*:/.test(n.getAttribute("style") || ""); });
    if (r.collapsed || (styled && styled.textContent === r.toString())) {
      if (styled) {
        if (c[0] === "ink") { styled.style.removeProperty("color"); if (!styled.getAttribute("style")) styled.removeAttribute("style"); if (styled.tagName === "SPAN" && !styled.attributes.length) unwrap(styled); }
        else styled.style.color = c[1];
        return;
      }
      if (c[0] === "ink") return;
      wrap("span", "color:" + c[1]);
      return;
    }
    var w = wrap("span", c[0] === "ink" ? "" : "color:" + c[1]);
    w.querySelectorAll("[style]").forEach(function (n) { n.style.removeProperty("color"); if (!n.getAttribute("style")) n.removeAttribute("style"); });
    w.querySelectorAll("span:not([style])").forEach(unwrap);
    if (c[0] === "ink") unwrap(w);
  }
  function build(what) {
    var sel = getSelection(), txt = sel.rangeCount ? sel.getRangeAt(0).toString() : "";
    var c = color[0] === "ink" ? "" : ' style="color:' + color[1] + '"';
    var h = {
      vector: "<b" + c + ">" + (txt || "v") + "</b>",
      transpose: "<sup>T</sup>",
      inverse: "<sup>−1</sup>",
      entry: "<i>" + (txt || "A") + "</i><sub><i>ij</i></sub>",
      norm: "‖<b" + c + ">" + (txt || "v") + "</b>‖",
      frac: (txt || "a") + " / b",
    }[what];
    if (!h) return;
    var tmp = el("span", {}, h), frag = document.createDocumentFragment(), last;
    while (tmp.firstChild) { last = tmp.firstChild; frag.appendChild(last); }
    insertNode(frag);
  }
  function symbol(sym) {
    if (sym === "ᵀ") return build("transpose");
    if (sym === "⁻¹") return build("inverse");
    insertNode(document.createTextNode(sym));
  }

  function act(what, arg) {
    if (!cur) return;
    if (what === "undo") {
      var h = history_[cur.dataset.ek];
      var prev = h.pop();
      if (prev === cur.innerHTML) prev = h.pop();
      if (prev == null) { toast("Nothing to undo"); return; }
      cur.innerHTML = prev;
      placeEnd(); changed(); return;
    }
    if (what === "reset") {
      var o = original[cur.dataset.ek];
      if (o == null || clean(o) === clean(cur.innerHTML)) { toast("Already the original text"); return; }
      snapshot(); cur.innerHTML = o; placeEnd();
      clearTimeout(timers[cur.dataset.ek]); pending[cur.dataset.ek] = cur;
      status("saving", "Saving…"); save(cur.dataset.ek, null);
      toast("Back to the original text · Undo restores your edit"); return;
    }
    snapshot();
    if (what === "b" || what === "i" || what === "sup" || what === "sub") toggle(what);
    else if (what === "out") stepOut();
    else if (what === "plain") plain();
    else if (what === "color") applyColor(arg);
    else if (what === "sym") symbol(arg);
    else if (what === "build") build(arg);
    changed();
    refreshState();
  }
  function placeEnd() {
    cur.focus({ preventScroll: true });
    var r = document.createRange(); r.selectNodeContents(cur); r.collapse(false);
    var s = getSelection(); s.removeAllRanges(); s.addRange(r); lastRange = r.cloneRange();
  }

  // ---------- toolbar ----------
  var bar = el("div", { id: "ge-bar" });
  var pad = el("div", { id: "ge-pad" });
  var tabsel = el("div", { class: "ge-tabsel" });
  var grid = el("div", { class: "ge-grid" });
  pad.appendChild(tabsel); pad.appendChild(grid);
  var row = el("div", { class: "ge-row" });
  bar.appendChild(pad); bar.appendChild(row);
  document.body.appendChild(bar);

  function btn(parent, html, title, fn, cls) {
    var b = el("button", { type: "button", title: title, "aria-label": title, class: cls || "" }, html);
    // Act on pointerdown and cancel it, so the text keeps focus and the iPad keyboard stays up.
    b.addEventListener("pointerdown", function (e) { e.preventDefault(); b._down = [e.clientX, e.clientY]; });
    b.addEventListener("pointerup", function (e) {
      var d = b._down; b._down = null;
      if (!d || Math.abs(e.clientX - d[0]) > 8 || Math.abs(e.clientY - d[1]) > 8) return; // it was a scroll
      e.preventDefault(); fn();
    });
    b.addEventListener("click", function (e) { e.preventDefault(); });
    parent.appendChild(b);
    return b;
  }
  var fmt = {};
  fmt.b = btn(row, "<b class=ge-serif>B</b>", "Bold", function () { act("b"); });
  fmt.i = btn(row, "<i class=ge-serif>I</i>", "Italic", function () { act("i"); });
  fmt.sup = btn(row, "<span class=ge-serif>x<sup>2</sup></span>", "Superscript", function () { act("sup"); });
  fmt.sub = btn(row, "<span class=ge-serif>x<sub>2</sub></span>", "Subscript", function () { act("sub"); });
  btn(row, "→|", "Step out of the formatting", function () { act("out"); });
  btn(row, "<span class=ge-serif style='text-decoration:line-through'>Aa</span>", "Remove formatting", function () { act("plain"); });
  row.appendChild(el("span", { class: "ge-sep" }));
  var sws = COLORS.map(function (c) {
    var b = btn(row, "", c[2], function () { act("color", c); }, "ge-sw");
    if (c[0] === "ink") { b.innerHTML = "<span class=ge-serif style='font-size:17px'>A</span>"; b.style.background = "#fff"; }
    else b.style.background = c[1];
    b._c = c;
    return b;
  });
  row.appendChild(el("span", { class: "ge-sep" }));
  var padBtn = btn(row, "<span class=ge-serif>∑ αβ</span>", "Math keyboard", function () {
    bar.classList.toggle("ge-padopen"); padBtn.classList.toggle("ge-sel", bar.classList.contains("ge-padopen")); setTimeout(function () { keepVisible(cur); }, 260);
  });
  btn(row, "↶", "Undo", function () { act("undo"); });
  btn(row, "↺", "Back to the original text", function () { act("reset"); });

  var padTab = "Symbols";
  function drawPad() {
    tabsel.innerHTML = ""; grid.innerHTML = "";
    Object.keys(KEYS).forEach(function (t) {
      btn(tabsel, t, t, function () { padTab = t; drawPad(); }, t === padTab ? "ge-sel" : "");
    });
    KEYS[padTab].forEach(function (k) {
      if (Array.isArray(k)) {
        var label = { vector: "<b class=ge-serif>v</b> vector", transpose: "<span class=ge-serif>A<sup>T</sup></span>", inverse: "<span class=ge-serif>A<sup>−1</sup></span>", entry: "<span class=ge-serif><i>A</i><sub><i>ij</i></sub></span>", norm: "<span class=ge-serif>‖<b>v</b>‖</span>", frac: "<span class=ge-serif>a / b</span>" }[k[0]];
        btn(grid, label, k[1], function () { act("build", k[0]); });
      } else btn(grid, "<span class=ge-serif>" + k + "</span>", k, function () { act("sym", k); });
    });
  }
  drawPad();

  function refreshState() {
    if (!cur) return;
    var has = function (t) { return !!ancestor(function (n) { return n.tagName.toLowerCase() === t; }); };
    ["b", "i", "sup", "sub"].forEach(function (t) { fmt[t].classList.toggle("ge-sel", coveredBy(t)); });
    var styled = ancestor(function (n) { return /color\s*:/.test(n.getAttribute("style") || ""); });
    var vn = function (x) { var mm = /--([\w-]+)/.exec(x || ""); return mm ? mm[1] : ""; };
    var cv = styled ? vn(styled.getAttribute("style")) : "";
    sws.forEach(function (b) { b.classList.toggle("ge-sel", cv ? cv === b._c[0] : b._c[0] === "ink"); });
  }

  function showBar(on) { bar.classList.toggle("ge-show", on); }
  // Scroll so the text being edited sits above the toolbar (and the iPad keyboard).
  function keepVisible(b) {
    if (!b || !bar.classList.contains("ge-show")) return;
    var r = b.getBoundingClientRect(), top = bar.getBoundingClientRect().top;
    if (r.bottom > top - 16) window.scrollBy({ top: r.bottom - top + 32, behavior: "smooth" });
    else if (r.top < 60) window.scrollBy({ top: r.top - 80, behavior: "smooth" });
  }

  // Keep the toolbar sitting on top of the on-screen keyboard.
  var vv = window.visualViewport;
  function place() {
    if (!vv) return;
    var hidden = window.innerHeight - vv.height - vv.offsetTop;
    bar.style.setProperty("--kb", -Math.max(0, hidden) + "px");
  }
  if (vv) { vv.addEventListener("resize", place); vv.addEventListener("scroll", place); place(); }

  status(KEY ? "" : "error", KEY ? "Tap any text to edit" : "Needs the edit key");
})();
