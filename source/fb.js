/* One-tap feedback on every page (beta): a small "Feedback" button. One tap on Useful or Not quite sends a vote with
   the page's path, and an optional line of words can follow. Nothing names the reader; it posts to the service's
   /note route, which keeps the words and the page, as the privacy notice says. */
(function () {
  var f = document.querySelector('.ftnote'); var API = f && f.dataset.api; if (!API || document.getElementById('ftfb')) return;
  var base = API.replace(/\/ask$/, ''), page = location.pathname, sent = false;
  var css = '#ftfb{position:fixed;left:16px;bottom:16px;z-index:60;font:500 14px/1.3 Geist,system-ui,sans-serif}' +
    '#ftfb .fbb{background:#121A24;color:#E8EDF2;border:1px solid #2A3442;border-radius:999px;padding:9px 14px;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.35)}' +
    '#ftfb .fbb:hover{border-color:#5A6676}' +
    '#ftfb .fbp{position:absolute;left:0;bottom:48px;width:min(300px,calc(100vw - 32px));background:#0E141C;border:1px solid #2A3442;border-radius:14px;padding:14px;box-shadow:0 10px 30px rgba(0,0,0,.45);color:#E8EDF2}' +
    '#ftfb .fbp p{margin:0 0 10px}#ftfb .fbv{display:flex;gap:8px}#ftfb .fbv button{flex:1;background:#121A24;color:#E8EDF2;border:1px solid #2A3442;border-radius:10px;padding:9px 6px;cursor:pointer;font:inherit}' +
    '#ftfb .fbv button:hover{border-color:#3DDC97}#ftfb textarea{width:100%;box-sizing:border-box;margin:10px 0 8px;background:#07090D;color:#E8EDF2;border:1px solid #2A3442;border-radius:10px;padding:8px;font:inherit;resize:vertical}' +
    '#ftfb .fbs{background:#2EE9FF;color:#04140C;border:0;border-radius:999px;padding:8px 16px;cursor:pointer;font:inherit;font-weight:600}#ftfb .fbm{color:#9AA4B2;font-size:12.5px}' +
    '@media print{#ftfb{display:none}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var w = document.createElement('div'); w.id = 'ftfb';
  w.innerHTML = '<button type="button" class="fbb" aria-expanded="false" aria-controls="ftfbp">Feedback</button>' +
    '<div class="fbp" id="ftfbp" role="dialog" aria-label="Feedback on this page" hidden><p>Is this page useful?</p>' +
    '<div class="fbv"><button type="button" data-v="up">👍 Useful</button><button type="button" data-v="down">👎 Not quite</button></div>' +
    '<div class="fbx" hidden><textarea rows="3" maxlength="1000" placeholder="Anything to add? Optional. No name or email needed."></textarea><button type="button" class="fbs">Send</button></div>' +
    '<p class="fbm" aria-live="polite" style="margin:8px 0 0"></p></div>';
  document.body.appendChild(w);
  var btn = w.querySelector('.fbb'), pop = w.querySelector('.fbp'), msg = w.querySelector('.fbm'), x = w.querySelector('.fbx'), vote = '';
  var post = function (b) { return fetch(base + '/note', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(function (r) { if (!r.ok) throw new Error(); }); };
  btn.addEventListener('click', function () { var o = pop.hidden; pop.hidden = !o; btn.setAttribute('aria-expanded', o); });
  w.querySelectorAll('.fbv button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (sent) return; sent = true; vote = b.dataset.v;
      post({ kind: 'page', vote: vote, page: page }).then(function () {
        w.querySelector('.fbv').hidden = true; x.hidden = false; msg.textContent = 'Thank you. Noted.';
        w.querySelector('textarea').placeholder = vote === 'up' ? 'What helped most? Optional.' : 'What was missing or wrong? Optional.';
      }).catch(function () { sent = false; msg.textContent = 'That did not send. Please try again.'; });
    });
  });
  w.querySelector('.fbs').addEventListener('click', function () {
    var t = w.querySelector('textarea').value.trim(); if (t.length < 2) { pop.hidden = true; return; }
    post({ kind: 'page', vote: vote, page: page, note: t }).then(function () { x.hidden = true; msg.textContent = 'Thank you. It is read, and it shapes what gets built.'; setTimeout(function () { pop.hidden = true; }, 2500); })
      .catch(function () { msg.textContent = 'That did not send. Please try again.'; });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });
})();
