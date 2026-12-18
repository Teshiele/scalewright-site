// Scale-up jobs board pages, drawn by the site Worker from the account store (APP), so every live role is a real,
// indexable page with Google for Jobs data. The firm's private record never reaches the site: only the public copy
// (jobs.pub) written by the service when the post was saved. Jobs never link to a firm's directory profile.
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };
const ID = /^\/jobs\/(J-[A-Z2-9]{6})\/?$/;
const SITE = 'https://firsttonne.com';
const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : `${d.getUTCDate()} ${M[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless/i;

export const isJobsPath = (path) => path === '/jobs/' || path === '/jobs' || path === '/jobs/sitemap.xml' || ID.test(path);

async function live(env) {
  const r = await env.APP.prepare("SELECT id, posted, expires, pub FROM jobs WHERE status = 'live' AND expires > ?1 ORDER BY posted DESC LIMIT 300").bind(new Date().toISOString()).all();
  return (r.results || []).map((x) => ({ id: x.id, posted: x.posted, expires: x.expires, p: J(x.pub, {}) }));
}
const where = (p) => [p.city, p.country].filter(Boolean).join(', ');

function card(x) {
  const p = x.p, s = [p.title, p.employer, where(p), p.region, (p.sector_labels || []).join(' '), p.role_label, p.seniority_label, p.type_label, p.salary, p.summary, String(p.description || '').slice(0, 1500)].join(' ').toLowerCase().replace(/\s+/g, ' ');
  return `<li class="jb" data-role="${esc(p.role)}" data-sectors="${esc((p.sectors || []).join(' '))}" data-region="${esc(p.region)}" data-work="${esc(p.work)}" data-sen="${esc(p.seniority)}" data-type="${esc(p.type)}" data-pay="${p.salary ? 1 : 0}" data-posted="${esc(x.posted)}" data-s="${esc(s)}">` +
    `<a href="/jobs/${esc(x.id)}/"><span class="jb-t">${esc(p.title)}</span><span class="jb-e">${esc(p.employer)}</span>` +
    `<span class="jb-m">${esc([where(p), p.work_label, p.seniority_label].filter(Boolean).join(' · '))}</span>` +
    `<span class="jb-c">${(p.sector_labels || []).map((t) => `<i>${esc(t)}</i>`).join('')}${p.salary ? `<i class="jb-pay">${esc(p.salary)}</i>` : ''}</span></a>` +
    `<time datetime="${esc(String(x.posted).slice(0, 10))}">${esc(day(x.posted))}</time></li>`;
}

function paras(t) {
  const out = [];
  String(t || '').split(/\n{2,}/).forEach((block) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return;
    if (lines.every((l) => /^[-*•]\s+/.test(l))) out.push('<ul>' + lines.map((l) => `<li>${esc(l.replace(/^[-*•]\s+/, ''))}</li>`).join('') + '</ul>');
    else out.push(`<p>${lines.map(esc).join('<br>')}</p>`);
  });
  return out.join('');
}

const EMP = { 'full-time': 'FULL_TIME', 'part-time': 'PART_TIME', contract: 'CONTRACTOR', 'fixed-term': 'TEMPORARY' };
function ld(x, url) {
  const p = x.p;
  const o = { '@context': 'https://schema.org', '@type': 'JobPosting', title: p.title, description: paras(p.description), datePosted: String(x.posted).slice(0, 10),
    validThrough: x.expires, employmentType: EMP[p.type] || 'FULL_TIME', identifier: { '@type': 'PropertyValue', name: 'First Tonne', value: x.id }, url,
    hiringOrganization: { '@type': 'Organization', name: p.employer },
    jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', ...(p.city ? { addressLocality: p.city } : {}), addressCountry: p.country || '' } },
    directApply: p.apply !== 'link', industry: (p.sector_labels || []).join(', '), occupationalCategory: p.role_label };
  if (p.work === 'remote') { o.jobLocationType = 'TELECOMMUTE'; if (p.country) o.applicantLocationRequirements = { '@type': 'Country', name: p.country }; }
  return `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
}

function setHead(html, { title, desc, url, noindex, extra }) {
  let h = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '')
    .replace(/<meta name="robots" content="noindex">\n?/, noindex ? '<meta name="robots" content="noindex">\n' : '');
  if (title) h = h.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`).replace(/(<meta property="og:title" content=")[^"]*"/, `$1${esc(title)}"`);
  if (desc) h = h.replace(/(<meta name="description" content=")[^"]*"/, `$1${esc(desc)}"`).replace(/(<meta property="og:description" content=")[^"]*"/, `$1${esc(desc)}"`);
  if (url) h = h.replace(/(<link rel="canonical" href=")[^"]*"/, `$1${esc(url)}"`).replace(/(<meta property="og:url" content=")[^"]*"/, `$1${esc(url)}"`);
  if (extra) h = h.replace('</head>', extra + '\n</head>');
  return h;
}

async function count(env, request, id) {
  try {
    if (BOT.test(request.headers.get('User-Agent') || '')) return;
    const ref = request.headers.get('Referer') || '';
    let src = 'direct';
    if (ref) { const host = (() => { try { return new URL(ref).hostname; } catch { return ''; } })();
      src = /google\./.test(host) ? 'google' : /linkedin\./.test(host) || host === 'lnkd.in' ? 'linkedin' : /firsttonne\.com$|workers\.dev$/.test(host) ? 'site' : /bing\.|duckduckgo\.|yahoo\./.test(host) ? 'search' : host ? 'other' : 'direct'; }
    const d = new Date().toISOString().slice(0, 10);
    await env.APP.batch([
      env.APP.prepare('UPDATE jobs SET views = views + 1 WHERE id = ?1').bind(id),
      env.APP.prepare("INSERT INTO job_stats (day, kind, src, n) VALUES (?1, 'view', ?2, 1) ON CONFLICT(day, kind, src) DO UPDATE SET n = n + 1").bind(d, src),
    ]);
  } catch (e) { console.log('job view count failed:', e && e.message); }
}

// Returns a Response for a jobs path, or null to fall through to the static files.
export async function jobsPage(request, env, url, ctx) {
  const path = url.pathname;
  if (path === '/jobs') return Response.redirect(new URL('/jobs/' + url.search, url).toString(), 301);
  const m = ID.exec(path);
  if (m && !path.endsWith('/')) return Response.redirect(new URL(path + '/' + url.search, url).toString(), 301);
  if (!env.APP) return null;
  try {
    if (path === '/jobs/sitemap.xml') {
      const rows = await live(env);
      const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>' + SITE + '/jobs/</loc></url>\n' +
        rows.map((x) => `<url><loc>${SITE}/jobs/${x.id}/</loc><lastmod>${String(x.posted).slice(0, 10)}</lastmod></url>`).join('\n') + '\n</urlset>\n';
      return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=900' } });
    }
    if (path === '/jobs/') {
      const res = await env.ASSETS.fetch(new Request(new URL('/jobs/', url).toString(), request));
      if (res.status !== 200) return null;
      const rows = await live(env);
      const html = (await res.text()).replace('<!--jobs:list-->', rows.map(card).join('')).replace(/<!--jobs:n-->/g, String(rows.length))
        .replace('<!--jobs:empty-->', rows.length ? '' : '<div class="jb-none"><p><b>New roles soon.</b> Verified firms are starting to post scale-up roles here. Set an alert and we will email you when one fits.</p><p><a class="btn" href="#profile">Set a job alert</a></p></div>');
      return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    if (m) {
      const id = m[1];
      const x = await env.APP.prepare('SELECT id, status, posted, expires, pub FROM jobs WHERE id = ?1').bind(id).first();
      const res = await env.ASSETS.fetch(new Request(new URL('/jobs/view/', url).toString(), request));
      if (res.status !== 200) return null;
      const shell = await res.text();
      const isLive = x && x.status === 'live' && Date.parse(x.expires) > Date.now();
      if (!isLive) {
        const gone = '<article class="jbv"><p class="kick"><a href="/jobs/">Scale-up jobs</a></p><h1>This role has closed</h1><p class="lede">It is no longer taking applications. Other scale-up roles are on the board, and an alert brings new ones to you.</p><p><a class="btn" href="/jobs/">See open roles</a> <a class="btn ghost" href="/jobs/#profile">Set a job alert</a></p></article>';
        return new Response(setHead(shell, { title: 'Role closed | First Tonne', noindex: true }).replace('<!--jobs:item-->', gone), { status: x ? 410 : 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      const j = { id, posted: x.posted, expires: x.expires, p: J(x.pub, {}) }, p = j.p, link = `${SITE}/jobs/${id}/`;
      const facts = [['Employer', p.employer], ['Location', where(p) || p.region], ['Work', p.work_label], ['Type', p.type_label], ['Level', p.seniority_label],
        ['Role', p.role_label], ['Sector', (p.sector_labels || []).join(', ')], ['Salary', p.salary], ['Closes', day(x.expires)]].filter((f) => f[1]);
      const item = `<article class="jbv"><p class="kick"><a href="/jobs/">Scale-up jobs</a> &middot; Posted ${esc(day(x.posted))}</p>
<h1>${esc(p.title)}</h1><p class="jbv-e">${esc(p.employer)}${p.hidden ? ' <span class="jbv-conf">Name shared when you apply</span>' : ''}</p>
${p.summary ? `<p class="lede">${esc(p.summary)}</p>` : ''}
<div class="jbv-g"><div class="jbv-d">${paras(p.description)}</div>
<aside class="jbv-s"><dl class="jbv-f">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
<div id="jbapply" data-job="${esc(id)}" data-mode="${p.apply === 'link' ? 'link' : 'here'}" data-title="${esc(p.title)}"><a class="btn btn-brief" href="/me/?next=${encodeURIComponent('/jobs/' + id + '/#apply')}">Apply</a></div>
<p class="small mute">Posted by a verified firm. First Tonne plays no part in hiring decisions and charges no fees or commission.</p></aside></div></article>`;
      if (ctx) ctx.waitUntil(count(env, request, id));
      const desc = (p.summary || String(p.description || '').slice(0, 150)).replace(/\s+/g, ' ');
      return new Response(setHead(shell, { title: `${p.title}, ${p.employer} | First Tonne scale-up jobs`, desc, url: link, noindex: false, extra: ld(j, link) }).replace('<!--jobs:item-->', item),
        { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
  } catch (e) { console.log('jobs page failed:', e && e.message); }
  return null;
}
