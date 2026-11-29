// @ts-check
import { defineConfig } from 'astro/config';
import { readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import rehypeExternalLinks from './src/plugins/rehype-external-links.mjs';
import { UNLISTED } from './src/visibility.mjs';

// Cloudflare Pages 운영 주소 (worklog.pages.dev는 이미 사용 중이라 -4ce가 붙었다).
const SITE = 'https://worklog-4ce.pages.dev';

// 예전 주소(파일 이름 그대로, 날짜 포함) → 지금 주소(slug만)로 넘겨 준다. 이미 보낸 링크가 깨지지 않게.
const ROUTE_BASE = { projects: '/projects', 'ai-lab': '/ai-lab', log: '/archive/log', study: '/archive/study' };
/** @type {Record<string, string>} */
const redirects = {};
for (const [dir, route] of Object.entries(ROUTE_BASE)) {
  const folder = fileURLToPath(new URL(`./src/content/${dir}/`, import.meta.url));
  if (!existsSync(folder)) continue;
  for (const name of readdirSync(folder)) {
    const m = /^(\d{4}-\d{2}-\d{2}-(.+))\.md$/.exec(name);
    if (m) redirects[`${route}/${m[1]}`] = `${route}/${m[2]}/`;
  }
}

export default defineConfig({
  site: SITE,
  trailingSlash: 'ignore',
  redirects,
  integrations: [
    sitemap({
      // 비공개 링크 모드에서는 sitemap을 비운다. 정식 공개 후에도 자동 생성 신문은 뺀다.
      filter: (page) => !UNLISTED && !page.includes('/archive/news/'),
    }),
  ],
  markdown: {
    processor: unified({ rehypePlugins: [[rehypeExternalLinks, { site: SITE }]] }),
  },
});
