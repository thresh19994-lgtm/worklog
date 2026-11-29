// 사이트 편집 화면(/admin)의 GitHub 로그인 시작.
// Cloudflare Pages 환경 변수 GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET(GitHub OAuth App)이 필요하다.
export async function onRequestGet({ request, env }) {
  if (!env.GITHUB_CLIENT_ID) return new Response('GITHUB_CLIENT_ID가 설정되지 않았습니다 (README "사이트 편집 화면" 참고)', { status: 500 });
  const url = new URL(request.url);
  const state = crypto.randomUUID();
  const authorize = new URL('https://github.com/login/oauth/authorize');
  authorize.searchParams.set('client_id', env.GITHUB_CLIENT_ID);
  authorize.searchParams.set('redirect_uri', `${url.origin}/api/callback`);
  // 공개 저장소라 public_repo 권한이면 충분하다
  authorize.searchParams.set('scope', 'public_repo');
  authorize.searchParams.set('state', state);
  return new Response(null, {
    status: 302,
    headers: {
      Location: authorize.toString(),
      'Set-Cookie': `worklog_oauth_state=${state}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
      'Cache-Control': 'no-store',
    },
  });
}
