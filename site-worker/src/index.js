// First Tonne site Worker: serves the built site (../site) from Cloudflare
// Workers static assets. It replaces Netlify's _redirects and _headers, and it
// checks the sign-in before it sends any page outside the public shop window.
import { gate, withAccountLink, logView } from './gate.js';
import { fillCounts } from './counts.js';
import { isJobsPath, jobsPage } from './jobs.js';

const HOME = 'firsttonne.com';

// Old and spare domains that forward to firsttonne.com, path kept. teshiele.com left this list on 19 Dec 2026:
// Tesh is reusing that domain for something else.
const FORWARD_HOSTS = new Set([
  'www.firsttonne.com',
  'firstton.com', 'www.firstton.com',
  'scalewrightadvisory.com', 'www.scalewrightadvisory.com',
]);

// Short links kept from the Netlify _redirects file.
const PATH_REDIRECTS = {
  '/free-course': '/five-gates/',
  '/free-course/': '/five-gates/',
  '/free-video': '/five-gates/',
  '/video': '/five-gates/',
  '/gates': '/five-gates/',
  '/first-of-a-kind': '/book/',
  '/firstofakind': '/book/',
  '/books': '/library/',
  '/series': '/library/',
  '/score': '/scorecard/',
  '/download': '/scorecard/',
  '/courses': '/course/',
  '/learn': '/course/',
};

const JS = 'text/javascript; charset=utf-8';

// The AI and account service. The preview copy of the site talks to a preview copy of the service
// (set by the deploy workflow), so testing never touches real accounts.
const LIVE_API = 'https://case-matcher.teshiele-devprasad.workers.dev';
const apiOf = (env) => (env.API_ORIGIN || LIVE_API).replace(/\/$/, '');

function withHeaders(res, path, host) {
  const out = new Response(res.body, res);
  const h = out.headers;
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (path.startsWith('/assets/') && res.status === 200) h.set('Cache-Control', 'public, max-age=2592000');
  if (path.endsWith('.mjs')) h.set('Content-Type', JS);
  // Keep preview copies out of search results.
  if (host.endsWith('.workers.dev')) h.set('X-Robots-Tag', 'noindex');
  return out;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (FORWARD_HOSTS.has(url.hostname)) {
      url.hostname = HOME;
      url.protocol = 'https:';
      url.port = '';
      return Response.redirect(url.toString(), 301);
    }

    const path = url.pathname;

    // Google sign-in: Google returns to this site's own address, and the service does the rest.
    if (path === '/auth/google/start') return Response.redirect(`${apiOf(env)}/auth/google/start?from=${encodeURIComponent(url.origin)}`, 302);
    if (path === '/auth/google/callback') return Response.redirect(`${apiOf(env)}/auth/google/callback${url.search}`, 302);

    const to = PATH_REDIRECTS[path];
    if (to) return Response.redirect(new URL(to + url.search, url).toString(), 301);

    // Sign-in: public pages pass straight through; locked ones need a signed-in session.
    const g = await gate(request, env, url);
    if (g) return withHeaders(g, path, url.hostname);

    // Share links /b/<id> are opened by the /ask/ page.
    if (path === '/b' || path.startsWith('/b/')) {
      const ask = new URL('/ask/', url);
      const res = await env.ASSETS.fetch(new Request(ask.toString(), request));
      const out = withHeaders(res, path, url.hostname);
      out.headers.set('X-Robots-Tag', 'noindex');
      return out;
    }

    // Scale-up jobs: the list and each live role are drawn from the account store (public pages).
    if (request.method === 'GET' && isJobsPath(path)) {
      const jr = await jobsPage(request, env, url, ctx);
      if (jr && !(jr.headers.get('Content-Type') || '').includes('text/html')) return withHeaders(jr, path, url.hostname);
      if (jr) return finish(jr, request, env, ctx, url, path);
    }

    return finish(await env.ASSETS.fetch(request), request, env, ctx, url, path);
  },
};

async function finish(res, request, env, ctx, url, path) {
    {
    // On the preview copy, point pages and scripts at the preview service. Pages also get the account link.
    const api = apiOf(env), type = res.headers.get('Content-Type') || '';
    const isHtml = (res.status === 200 || res.status === 410) && type.includes('text/html');
    if (isHtml || (api !== LIVE_API && res.status === 200 && /javascript/.test(type))) {
      let body = await res.text();
      if (api !== LIVE_API) body = body.split(LIVE_API).join(api);
      if (isHtml && (path === '/' || path === '/index.html' || path.startsWith('/makers/capabilities'))) body = await fillCounts(body, env);
      if (isHtml) body = withAccountLink(body, request);
      const out = withHeaders(new Response(body, res), path, url.hostname);
      if (isHtml && ctx) ctx.waitUntil(logView(env, request, path));
      if (isHtml) { out.headers.set('Vary', 'Cookie'); out.headers.set('Cache-Control', 'private, no-cache'); }
      out.headers.delete('Content-Length'); out.headers.delete('ETag');
      return out;
    }
    return withHeaders(res, path, url.hostname);
    }
}
