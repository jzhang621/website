/* Anonymous learner tracking shared by every lesson page.
   Usage: var T = LessonTrack('svd');  T.view(i, id, name, total);  T.answer(i, id, name, o, label, ok, tries, allLabels);
   A learner is a random id kept in this browser. Nothing else is stored or sent.
   Nothing is sent from localhost, claude.ai previews, non-https pages, or any browser where the page was opened
   with ?edit or ?notrack (that browser is remembered as "me"). */
(function () {
  var me = false, vid = '';
  try {
    if (/[?&](edit|notrack)\b/.test(location.search)) localStorage.setItem('svd2.me', '1');
    me = localStorage.getItem('svd2.me') === '1';
    vid = localStorage.getItem('svd2.vid') || '';
    if (!/^[a-z0-9]{6,24}$/.test(vid)) {
      vid = (Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-6)).replace(/[^a-z0-9]/g, '');
      localStorage.setItem('svd2.vid', vid);
    }
  } catch (e) { vid = 'a' + Math.random().toString(36).slice(2, 12).replace(/[^a-z0-9]/g, ''); }
  var on = window.LESSON_TRACK_FORCE === true || !me && location.protocol === 'https:' && !/(^|\.)(claude\.ai|claudeusercontent\.com)$|^localhost$/.test(location.hostname);

  window.LessonTrack = function (lesson) {
    function send(o) {
      if (!on) return;
      o.v = vid; o.lesson = lesson;
      var body = JSON.stringify(o);
      try { if (navigator.sendBeacon && navigator.sendBeacon('/api/lessons/event', new Blob([body], { type: 'application/json' }))) return; } catch (e) {}
      try { fetch('/api/lessons/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true }).catch(function () {}); } catch (e) {}
    }
    function id(s) { return String(s).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'x'; }
    function nm(s) { return String(s).replace(/\s+/g, ' ').trim().slice(0, 60) || 'Untitled'; }
    return {
      on: on,
      view: function (i, sid, name, total) { send({ t: 'view', i: i, s: id(sid), n: nm(name), z: total }); },
      answer: function (i, sid, name, o, label, ok, tries, all) {
        send({ t: 'answer', i: i, s: id(sid), n: nm(name), o: o, l: String(label).slice(0, 120), ok: !!ok, a: Math.max(1, tries | 0), L: (all || []).slice(0, 10).map(function (x) { return String(x).slice(0, 120); }) });
      }
    };
  };
})();
