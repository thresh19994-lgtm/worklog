// GitHub 로그인 결과를 받아 편집 화면(같은 사이트의 /admin 창)에만 토큰을 넘긴다.
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const origin = url.origin;
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookie = request.headers.get('Cookie') ?? '';
  const saved = /(?:^|;\s*)worklog_oauth_state=([^;]+)/.exec(cookie)?.[1];

  let status = 'error';
  let content = { message: '로그인 확인에 실패했습니다. 창을 닫고 다시 시도하세요.' };
  if (code && state && saved && state === saved) {
    const res = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'worklog-cms-auth' },
      body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code, redirect_uri: `${origin}/api/callback` }),
    });
    const data = await res.json().catch(() => ({}));
    if (data.access_token) {
      status = 'success';
      content = { token: data.access_token, provider: 'github' };
    } else {
      content = { message: `GitHub 로그인 실패: ${data.error_description ?? data.error ?? res.status}` };
    }
  }

  // Decap CMS 로그인 약속: 창이 "authorizing:github"를 보내고, 편집 화면이 답하면 결과를 보낸다.
  const message = `authorization:github:${status}:${JSON.stringify(content)}`;
  const html = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>로그인 중</title><body><p>로그인 중입니다… 이 창은 곧 닫힙니다.</p><script>
(function () {
  var origin = ${JSON.stringify(origin)};
  var message = ${JSON.stringify(message).replace(/</g, '\u003c')};
  if (!window.opener) { document.body.textContent = '편집 화면(/admin)에서 로그인 버튼을 눌러 주세요.'; return; }
  window.addEventListener('message', function receive(e) {
    if (e.origin !== origin) return;
    window.removeEventListener('message', receive);
    window.opener.postMessage(message, origin);
  });
  window.opener.postMessage('authorizing:github', origin);
})();
</script></body></html>`;
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Set-Cookie': 'worklog_oauth_state=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0',
    },
  });
}
