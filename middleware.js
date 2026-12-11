// 입장 비밀번호 잠금 (Vercel Routing Middleware)
// 비밀번호 값은 이 파일에 없습니다. Vercel 프로젝트의 Environment Variables에
// 이름 SITE_PASSWORD 로 넣은 값을 씁니다. 값을 바꾸면 다시 배포한 뒤부터 새 비밀번호로 열립니다.
// 홈페이지와 그 안에서 여는 프로그램(/yakkuk/, /koyuk/, /bokmu/)이 모두 이 잠금 뒤에 있습니다.

export const config = {
  matcher: ['/((?!favicon\\.svg$|robots\\.txt$).*)'],
};

const COOKIE = 'home_pass';
const DAYS = 30;
const enc = new TextEncoder();

async function tokenOf(pw) {
  const d = await crypto.subtle.digest('SHA-256', enc.encode('my-work-home:v1:' + pw));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function readCookie(header, name) {
  for (const part of (header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}

function safeNext(v) {
  const s = String(v || '/');
  return s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/\\') ? s : '/';
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function page(kind, status, next) {
  const msg = {
    login: '',
    wrong: '<p class="bad" role="alert">비밀번호가 맞지 않아요. 다시 넣어 주세요.</p>',
  }[kind] || '';
  const body = kind === 'setup'
    ? '<h1>아직 비밀번호를 정하지 않았어요</h1><p>Vercel 프로젝트의 <b>Settings → Environment Variables</b>에 이름 <b>SITE_PASSWORD</b>로 비밀번호를 넣고, <b>Deployments</b>에서 다시 배포(Redeploy)해 주세요.</p>'
    : `<h1>내 업무 홈</h1><p class="sub">비밀번호를 넣으면 열려요.</p>${msg}
<form method="post" action="/__login/">
<input type="hidden" name="next" value="${esc(next || '/')}">
<label for="pw">비밀번호</label>
<input id="pw" name="pw" type="password" autocomplete="current-password" required autofocus>
<button type="submit">들어가기</button>
</form>
<p class="small">이 기기에서는 ${DAYS}일 동안 다시 묻지 않아요.</p>`;
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>내 업무 홈</title><link rel="icon" href="/favicon.svg">
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#eef3f0;color:#17262a;font:17px/1.6 "Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif;padding:20px}
main{width:min(400px,100%);background:#fff;border:1px solid #d4dfda;border-radius:16px;padding:32px 28px}
h1{margin:0 0 4px;font-size:28px;color:#1f5c4b}
.sub{margin:0 0 20px;color:#55665f}
label{display:block;font-weight:700;margin-bottom:6px}
input[type=password]{width:100%;font:inherit;padding:12px 14px;border:2px solid #c6d4ce;border-radius:10px;min-height:50px}
input[type=password]:focus{outline:none;border-color:#1f5c4b}
button{margin-top:14px;width:100%;min-height:52px;border:0;border-radius:10px;background:#1f5c4b;color:#fff;font:inherit;font-weight:700;cursor:pointer}
button:focus-visible{outline:3px solid #f2b134;outline-offset:2px}
.bad{background:#fde8e5;color:#9b2a1f;border-radius:8px;padding:8px 12px;margin:0 0 14px}
.small{margin:16px 0 0;font-size:14px;color:#55665f}
</style></head><body><main>${body}</main></body></html>`;
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'SAMEORIGIN' },
  });
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const pw = process.env.SITE_PASSWORD;
  if (!pw) return page('setup', 503);
  const good = await tokenOf(pw);
  const path = url.pathname.replace(/\/+$/, '');

  if (path === '/__logout') {
    return new Response(null, {
      status: 303,
      headers: { Location: '/', 'Cache-Control': 'no-store', 'Set-Cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` },
    });
  }

  if (path === '/__login') {
    if (request.method !== 'POST') return page('login', 401, '/');
    let given = '';
    let next = '/';
    try {
      const form = await request.formData();
      given = String(form.get('pw') || '');
      next = safeNext(form.get('next'));
    } catch (e) { /* 빈 요청 */ }
    if (given.length <= 200 && same(await tokenOf(given), good)) {
      return new Response(null, {
        status: 303,
        headers: {
          Location: next,
          'Cache-Control': 'no-store',
          'Set-Cookie': `${COOKIE}=${good}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`,
        },
      });
    }
    await new Promise((r) => setTimeout(r, 1200)); // 마구 넣어 보기를 느리게
    return page('wrong', 401, next);
  }

  if (same(readCookie(request.headers.get('cookie'), COOKIE), good)) {
    return new Response(null, { headers: { 'x-middleware-next': '1' } });
  }
  return page('login', 401, safeNext(url.pathname + url.search));
}
