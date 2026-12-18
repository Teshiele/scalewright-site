// The sign-in gate (phase 3 of the beta build plan).
//
// The shop window is public: home, the books, about, privacy, the method page, the sign-in page and every
// file the site needs to draw them. Everything else needs a signed-in session. A visitor without one gets a
// short summary of the page (its title, its first line and its search description, so search engines can
// still index it) and a sign-in button that brings them back to the same page afterwards.
//
// The session is the same one the account service issues: after signing in, the browser hands its token to
// POST /auth/session on this site, which checks it in the account store and keeps it in an HttpOnly cookie on
// this domain. The check reads the account store directly (the APP binding), so a page costs one small query.
// If the store is not bound, or GATE is not "on", nothing is locked.

const COOKIE = 'ft_s';
const DAYS = 90; // the account service keeps sessions for 90 days

// Paths anyone can open. A path is public if it is a root-level file (robots.txt, sitemap.xml, llms.txt,
// favicon, search verification files) or starts with one of these.
const PUBLIC = ['/about/', '/book/', '/privacy/', '/terms/', '/reference/', '/read/', '/library/', '/field-guide/',
  '/five-gates/', '/scorecard/', '/course/', '/me/', '/b/', '/auth/', '/makers/capabilities/', '/makers/for-manufacturers/',
  // The funding kit's own page is its product page: open to read, the drafting itself needs sign-in.
  '/funding/kit/'];
// Inside /assets/, only the book companion downloads are locked; styles, scripts, fonts and images are not.
const LOCKED_ASSETS = ['/assets/tools/'];

export function isPublic(path) {
  if (path === '/' || path === '/index.html') return true;
  if (!path.slice(1).includes('/')) return true; // root-level files
  if (path.startsWith('/assets/')) return !LOCKED_ASSETS.some((p) => path.startsWith(p));
  const p = path.endsWith('/') ? path : path + '/';
  return PUBLIC.some((x) => p.startsWith(x));
}

const enc = new TextEncoder();
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const TOKEN = /^[\w-]{30,64}$/;

function cookieOf(request) {
  const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{30,64})`));
  return m ? m[1] : '';
}
async function valid(env, token) {
  if (!TOKEN.test(token || '')) return false;
  try {
    const r = await env.APP.prepare("SELECT 1 AS ok FROM sessions WHERE hash = ?1 AND expires >= datetime('now')").bind(await sha(token)).first();
    return !!r;
  } catch (e) { console.log('gate check failed:', e && e.message); return null; }
}
const setCookie = (v, age) => `${COOKIE}=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
const json = (o, status, extra) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(extra || {}) } });

// Usage counts for the beta: one row per page a signed-in reader opens, with the part of the site and the
// path. No query strings and nothing typed. Disclosed on the privacy page; the service deletes rows after 12 months.
export async function logView(env, request, path) {
  try {
    if (!env.APP || request.method !== 'GET') return;
    const dest = request.headers.get('Sec-Fetch-Dest');
    if (dest && dest !== 'document') return;
    const t = cookieOf(request);
    if (!TOKEN.test(t)) return;
    const area = (path.split('/')[1] || 'home').slice(0, 30);
    await env.APP.prepare("INSERT INTO events (ts, day, acct, kind, area, path) SELECT ?1, ?2, user_id, 'view', ?3, ?4 FROM sessions WHERE hash = ?5 AND expires >= datetime('now')")
      .bind(Date.now(), new Date().toISOString().slice(0, 10), area, path.slice(0, 160), await sha(t)).run();
  } catch (e) { console.log('view log failed:', e && e.message); }
}

export const gateOn = (env) => env.GATE === 'on' && !!env.APP;

// Returns a Response when the gate answers the request itself, or null to serve the file as usual.
export async function gate(request, env, url) {
  const path = url.pathname;

  // The browser hands over its session after signing in (and on any page where it has one but no cookie yet).
  if (path === '/auth/session') {
    if (request.method === 'DELETE' || (request.method === 'POST' && url.searchParams.get('out') === '1'))
      return json({ ok: true }, 200, { 'Set-Cookie': setCookie('', 0) });
    if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
    const o = request.headers.get('Origin');
    if (o && o !== url.origin) return json({ error: 'Not allowed.' }, 403);
    if (!gateOn(env)) return json({ ok: true, gate: false }, 200);
    const t = ((request.headers.get('Authorization') || '').match(/^Bearer (\S+)$/) || [])[1] || '';
    const ok = await valid(env, t);
    if (ok === null) return json({ error: 'Please try again in a moment.' }, 503);
    if (!ok) return json({ error: 'Please sign in again.' }, 401, { 'Set-Cookie': setCookie('', 0) });
    return json({ ok: true }, 200, { 'Set-Cookie': setCookie(t, DAYS * 86400) });
  }

  if (!gateOn(env) || isPublic(path)) return null;
  const ok = await valid(env, cookieOf(request));
  if (ok) return null;
  if (ok === null) return null; // never lock readers out because the account store hiccuped

  const next = path + url.search;
  const signin = `/me/?next=${encodeURIComponent(next)}`;
  const accept = request.headers.get('Accept') || '', dest = request.headers.get('Sec-Fetch-Dest') || '';
  const isPage = dest === 'document' || (!dest && accept.includes('text/html'));
  const looksHtml = path.endsWith('/') || path.endsWith('.html') || !/\.[a-z0-9]{2,5}$/i.test(path);

  // The docked assistant's panel, fetched on every page: tell it to show a sign-in prompt instead.
  if (path === '/ask/panel.html') return json({ error: 'signin', signin: '/me/?next=' }, 401);
  // Data files and downloads.
  if (!looksHtml) {
    if (isPage) return new Response(null, { status: 302, headers: { Location: signin, 'Cache-Control': 'no-store' } });
    return json({ error: 'Please sign in to use this. It is free during the beta.', signin }, 401);
  }

  // A locked page: the real page's frame and summary, with a sign-in box where its content would be.
  const res = await env.ASSETS.fetch(new Request(new URL(path, url).toString(), { headers: { Accept: 'text/html' } }));
  if (res.status !== 200 || !(res.headers.get('Content-Type') || '').includes('text/html')) return res;
  const html = await res.text();
  const out = new Response(withAccountLink(teaser(html, signin), request), { status: 200, headers: res.headers });
  out.headers.set('Cache-Control', 'no-store');
  out.headers.set('Vary', 'Cookie');
  out.headers.delete('Content-Length'); out.headers.delete('ETag');
  return out;
}

const strip = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const esc = (s) => String(s).replace(/&(?![a-z#0-9]+;)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function teaser(html, signin) {
  const main = (html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/) || [])[1] || '';
  const h1 = (main.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '';
  const kick = strip((main.match(/<p class="kick[^"]*"[^>]*>([\s\S]*?)<\/p>/) || [])[1] || '');
  const lede = strip((main.match(/<p class="lede[^"]*"[^>]*>([\s\S]*?)<\/p>/) || [])[1] || '');
  const desc = ((html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '').trim();
  const title = h1 ? h1.replace(/<(?!\/?em\b)[^>]+>/g, '').trim() : esc(strip((html.match(/<title>([^<]*)/) || [])[1] || '').split('|')[0].trim());
  // The search description is usually longer than the first line; show both when they differ.
  const norm = (t) => strip(t).toLowerCase().replace(/[^a-z0-9 ]/g, '').slice(0, 40);
  const extra = desc && norm(desc) !== norm(lede) ? `<p class="gate-sum">${desc}</p>` : '';
  const body = `
<section class="hero lib-hero gate-hero"><div class="wrap">
<p class="kick">${kick ? esc(kick) + ' &middot; ' : ''}Free with sign-in</p>
<h1 class="display gate-h1">${title}</h1>
${lede ? `<p class="lede w">${esc(lede)}</p>` : ''}
${extra}
<div class="gate-box">
<p class="gate-k">Sign in to read on</p>
<p>The cases, Plant watch, the route library, the answers and the AI tools are open to everyone with a free account while First Tonne is in beta. The books stay free to read without one.</p>
<p class="gate-act"><a class="btn" href="${esc(signin)}">Sign in free</a> <a class="btn ghost" href="/book/">Read the book</a></p>
<p class="small mute mb0">Google or your email. No password and no card. By signing in you agree to the <a href="/terms/">terms of use</a> and the <a href="/privacy/">privacy notice</a>.</p>
</div>
</div></section>
<style>
.gate-sum{max-width:62ch;color:var(--mute,#9aa4ad);margin:0 0 8px}
.gate-box{margin-top:28px;max-width:560px;border:1px solid rgba(127,127,127,.28);border-radius:14px;padding:22px 22px 18px}
.gate-k{font-weight:700;margin:0 0 6px}
.gate-act{display:flex;gap:10px;flex-wrap:wrap;margin:16px 0 12px}
</style>
<script>(function(){var s='';try{s=localStorage.getItem('ft-sess')||''}catch(e){}if(!s||sessionStorage.getItem('ft-gate-try'))return;
sessionStorage.setItem('ft-gate-try','1');fetch('/auth/session',{method:'POST',headers:{Authorization:'Bearer '+s}}).then(function(r){if(r.ok)location.reload()})})();</script>
`;
  return html
    .replace(/(<main\b[^>]*>)[\s\S]*?<\/main>/, `$1${body}</main>`)
    // Page scripts that would look for content that is not there. The menu, the docked assistant and the
    // motion script stay.
    .replace(/<script src="\/assets\/js\/(?!dock\.js|motion\.js)[^"]*"[^>]*><\/script>/g, '')
    .replace(/<script src="https:\/\/challenges\.cloudflare\.com[^"]*"[^>]*><\/script>/g, '')
    .replace(/<div id="ftacc"[^>]*><\/div>/g, '');
}

// The account menu in the header on every page. Signed out it is a "Sign in" link. Signed in it reads "Account"
// and opens a small menu: who is signed in, the plan, the account page and Sign out. It sits beside MENU on phones
// and after the main menu on wide screens, so the menu itself stays as it is. The cookie sets the first paint;
// the script then checks this browser's session, so a page kept from before signing in still shows the right state.
const ACCT_API = 'https://case-matcher.teshiele-devprasad.workers.dev';
const ACCT_CSS = '<style>.hd .acw{order:9;margin-left:14px;position:relative}.hd .acct{display:inline-block;font:500 12px/1 Plex,ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;color:#EEF2F7;text-decoration:none;background:none;border:1px solid #1C2532;border-radius:999px;padding:11px 14px;white-space:nowrap;cursor:pointer;transition:border-color .2s,color .2s}.hd .acct:hover,.hd .acct[aria-expanded=true]{border-color:#2EE9FF;color:#2EE9FF}.hd .acm{position:absolute;right:0;top:calc(100% + 10px);min-width:250px;max-width:86vw;background:#0B1017;border:1px solid #1C2532;border-radius:14px;padding:16px;box-shadow:0 18px 40px rgba(0,0,0,.5);z-index:20;opacity:0;visibility:hidden;pointer-events:none;transform:translateY(-8px) scale(.98);transform-origin:top right;transition:opacity .22s ease,transform .26s cubic-bezier(.2,.8,.2,1),visibility 0s linear .26s}.hd .acm.on{opacity:1;visibility:visible;pointer-events:auto;transform:none;transition:opacity .22s ease,transform .26s cubic-bezier(.2,.8,.2,1),visibility 0s}.hd .acm p{margin:0 0 4px;font-size:14px;color:#EEF2F7;overflow-wrap:anywhere}.hd .acm .acp{color:#9AA4AD;font-size:13px;margin-bottom:12px}.hd.acopen{z-index:60}.hd .acm a,.hd .acm button{display:block;width:100%;text-align:left;font-family:inherit;font-size:15px;font-weight:500;line-height:1.3;color:#EEF2F7;background:none;border:0;border-top:1px solid #1C2532;padding:11px 0;text-decoration:none;cursor:pointer;transition:color .15s}.hd .acm a:hover,.hd .acm button:hover{color:#2EE9FF}@media (max-width:900px){.hd .acw{order:0;margin-left:auto;margin-right:10px}.hd .acct{padding:10px 12px}.nav.open{animation:ftdrop .26s cubic-bezier(.2,.8,.2,1)}}@keyframes ftdrop{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:none}}#ftfbp{position:fixed;left:50%;bottom:86px;z-index:70;width:min(92vw,420px);background:#0B1017;border:1px solid #1C2532;border-radius:16px;padding:18px 18px 14px;box-shadow:0 18px 50px rgba(0,0,0,.6);opacity:0;transform:translate(-50%,16px);transition:opacity .3s ease,transform .35s cubic-bezier(.2,.8,.2,1)}#ftfbp.on{opacity:1;transform:translate(-50%,0)}#ftfbp p{margin:0 0 10px;color:#EEF2F7;font-size:15px;line-height:1.45}#ftfbp .fk{font:500 11px/1.4 Plex,ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase;color:#2EE9FF;margin-bottom:6px}#ftfbp textarea{width:100%;box-sizing:border-box;min-height:74px;background:#07090D;color:#EEF2F7;border:1px solid #1C2532;border-radius:10px;padding:10px;font:inherit;font-size:15px;resize:vertical}#ftfbp textarea:focus{outline:none;border-color:#2EE9FF}#ftfbp .fr{display:flex;gap:10px;align-items:center;justify-content:flex-end;margin-top:10px}#ftfbp button{font:inherit;font-size:14px;font-weight:500;border-radius:999px;padding:9px 16px;cursor:pointer;border:1px solid #1C2532;background:none;color:#9AA4AD}#ftfbp button.go{background:#2EE9FF;border-color:#2EE9FF;color:#07090D}#ftfbp .fs{font-size:12px;color:#9AA4AD;margin:8px 0 0}@media (prefers-reduced-motion:reduce){.hd .acm,.hd .acm.on,#ftfbp{transition:none}.nav.open{animation:none}}</style>';
const ACCT_JS = `<script>(function(){var w=document.getElementById('ftacw');if(!w)return;
var b=w.querySelector('.acct'),m=w.querySelector('.acm'),hd=w.closest('.hd');
var st=function(k){try{return localStorage.getItem(k)||''}catch(x){return ''}};
var esc=function(t){return String(t).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var isOpen=function(){return m.classList.contains('on')};var open=function(o){m.classList.toggle('on',!!o);m.setAttribute('aria-hidden',o?'false':'true');b.setAttribute('aria-expanded',o?'true':'false');if(hd)hd.classList.toggle('acopen',!!o)};
function signout(){var t=this,s=st('ft-sess');t.disabled=true;t.textContent='Signing out…';
fetch('${ACCT_API}/logout',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+s},body:'{}'}).catch(function(){})
.then(function(){return fetch('/auth/session?out=1',{method:'POST'}).catch(function(){})})
.then(function(){try{['ft-sess','ft-email','ft-plan'].forEach(function(k){localStorage.removeItem(k)});sessionStorage.removeItem('ft-gate-try')}catch(x){}location.href='/'})}
/* paint the button from this browser's session; the account page calls it again right after signing in */
function paint(){var s=st('ft-sess'),e=st('ft-email'),pl=st('ft-plan');
if(!s){b.textContent='Sign in';b.removeAttribute('aria-haspopup');open(false);return}
b.textContent='Account';b.setAttribute('aria-haspopup','true');if(!b.hasAttribute('aria-expanded'))b.setAttribute('aria-expanded','false');
m.innerHTML=(e?'<p>Signed in as <b>'+esc(e)+'</b></p>':'<p>Signed in</p>')+'<p class="acp">'+esc(pl||'Beta plan')+', free during the beta</p><a href="/me/">Your projects</a><a href="/me/#settings">Account settings</a><button type="button" class="aco">Sign out</button>';
m.querySelector('.aco').addEventListener('click',signout);[].forEach.call(m.querySelectorAll('a'),function(a){a.addEventListener('click',function(){open(false)})})}
b.addEventListener('click',function(ev){var s=st('ft-sess');if(!s)return;ev.preventDefault();paint();open(!isOpen());
if(isOpen()&&!st('ft-email'))fetch('${ACCT_API}/me',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+s},body:'{}'}).then(function(r){return r.json()}).then(function(j){if(!j.email)return;try{localStorage.setItem('ft-email',j.email);if(j.plan)localStorage.setItem('ft-plan',j.plan.label+' plan')}catch(x){}paint()}).catch(function(){})});
document.addEventListener('click',function(ev){if(!w.contains(ev.target))open(false)});
document.addEventListener('keydown',function(ev){if(ev.key==='Escape')open(false)});
window.addEventListener('storage',paint);window.addEventListener('pageshow',function(){open(false);paint()});window.addEventListener('hashchange',function(){open(false)});
window.ftAcct=paint;paint();
/* Phase 4: one short question for signed-in readers once they have come back on three different days.
   Asked at most twice (Not now waits a week), never on the account page, and the answer is kept without a name. */
(function(){if(!st('ft-sess')||location.pathname.indexOf('/me/')===0)return;
var today=new Date().toISOString().slice(0,10),days=[];try{days=JSON.parse(localStorage.getItem('ft-days')||'[]')}catch(x){}
if(days.indexOf(today)<0){days.push(today);days=days.slice(-10);try{localStorage.setItem('ft-days',JSON.stringify(days))}catch(x){}}
var fb=st('ft-fbp');if(days.length<3||fb==='done'||(fb&&fb.split('|')[0]>today)||(+(fb.split('|')[1]||0))>=2)return;
setTimeout(function(){if(document.getElementById('ftfbp')||document.body.classList.contains('ftp-on')||document.body.classList.contains('ftp-dock'))return;
var c=document.createElement('div');c.id='ftfbp';c.setAttribute('role','dialog');c.setAttribute('aria-label','A quick question');
c.innerHTML='<p class="fk">Beta · one question</p><p>What would bring you back to First Tonne next week?</p><textarea maxlength="1000" aria-label="Your answer" placeholder="A tool, a page, an alert, something you needed and could not find…"></textarea><div class="fr"><button type="button" class="no">Not now</button><button type="button" class="go">Send</button></div><p class="fs">Kept without your name or email. Thank you.</p>';
document.body.appendChild(c);requestAnimationFrame(function(){requestAnimationFrame(function(){c.classList.add('on')})});
var shut=function(v){try{localStorage.setItem('ft-fbp',v)}catch(x){}c.classList.remove('on');setTimeout(function(){c.remove()},400)};
c.querySelector('.no').addEventListener('click',function(){var n=+(fb.split('|')[1]||0)+1;shut(new Date(Date.now()+7*864e5).toISOString().slice(0,10)+'|'+n)});
c.querySelector('.go').addEventListener('click',function(){var t=c.querySelector('textarea').value.trim();if(t.length<2){c.querySelector('textarea').focus();return}
this.disabled=true;fetch('${ACCT_API}/note',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'prompt',page:location.pathname,note:t})}).catch(function(){});
c.innerHTML='<p class="fk">Beta</p><p>Thank you. It is read, and it shapes what gets built next.</p>';setTimeout(function(){shut('done')},2200)})},12000)})();
})();</script>`;
export function withAccountLink(html, request) {
  if (!html.includes('<button class="menu"')) return html;
  const signedIn = !!cookieOf(request);
  const w = `<div class="acw" id="ftacw"><a class="acct" href="/me/">${signedIn ? 'Account' : 'Sign in'}</a><div class="acm" aria-hidden="true"></div></div>`;
  return html.replace('<button class="menu"', w + '<button class="menu"').replace('</head>', ACCT_CSS + '</head>').replace('</body>', ACCT_JS + '</body>');
}
export { cookieOf };
