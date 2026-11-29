#!/usr/bin/env node
// npm run check = 콘텐츠 검사(이 파일) + 스키마·타입 검사(astro check) + 빌드(astro build && pagefind).
// 사용법:
//   node scripts/check.mjs              전체 실행
//   node scripts/check.mjs --content    콘텐츠 검사만 (빠름)
// GitHub Actions에서는 실패 이유를 PR 화면(요약·파일 주석)에 한국어로 남긴다.
import { readFileSync, readdirSync, statSync, existsSync, appendFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanRepo } from './placeholders.mjs';
import { UNLISTED } from '../src/visibility.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = path.join(ROOT, 'src', 'content');
const PUBLIC = path.join(ROOT, 'public');
const contentOnly = process.argv.includes('--content');
const inCI = !!process.env.GITHUB_ACTIONS;

// 파일명 규칙에서 빠지는 컬렉션 (고정 페이지: about.md 등)
const FILENAME_EXEMPT = new Set(['pages']);
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.svg']);
const MAX_IMAGE_BYTES = 1024 * 1024;
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const SHRINK_HINT = 'squoosh.app 등에서 WebP 또는 JPG(품질 80, 가로 1600px 이하)로 줄여 다시 올리세요';
const RENAME_HINT = '한글·띄어쓰기·&·괄호는 쓸 수 없습니다. 컴퓨터에서 이름을 바꿔 다시 올리세요 (예: cover.png, ggc-main-design.pdf)';

/** @type {{ file: string, line?: number, rule: string, detail: string }[]} */
const errors = [];
/** @type {{ file: string, line?: number, rule: string, detail: string }[]} */
const warnings = [];
const rel = (file) => path.relative(ROOT, file).replaceAll('\\', '/');
const fail = (file, rule, detail, line) => errors.push({ file: rel(file), rule, detail, line });
const warn = (file, rule, detail, line) => warnings.push({ file: rel(file), rule, detail, line });

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function loadForbidden() {
  const file = path.join(ROOT, 'scripts', 'forbidden.txt');
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
}

function isValidDate(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// 콘텐츠 전체에 적용하는 위험 패턴
const DANGEROUS = [
  { re: /<script\b/i, rule: '원시 HTML', detail: '<script 태그는 쓸 수 없습니다' },
  { re: /<iframe\b/i, rule: '원시 HTML', detail: '<iframe 태그는 쓸 수 없습니다 (영상은 링크로)' },
  { re: /<style\b/i, rule: '원시 HTML', detail: '<style 태그는 쓸 수 없습니다' },
  { re: /<[a-z][^>]*\son[a-z]+\s*=/i, rule: '원시 HTML', detail: 'on*= 이벤트 속성은 쓸 수 없습니다' },
  { re: /javascript\s*:/i, rule: '위험 링크', detail: 'javascript: 링크는 쓸 수 없습니다' },
  { re: /\b[A-Za-z]:\\(?:Users|dev|Windows|Program Files)\\/i, rule: '로컬 경로', detail: '내 컴퓨터 경로(C:\\...)가 들어 있습니다' },
  { re: /(?:^|[\s("'])\/(?:Users|home)\/[^\s/]+\//, rule: '로컬 경로', detail: '내 컴퓨터 경로(/Users/...)가 들어 있습니다' },
  { re: /\b(?:ghp|gho|ghs|github_pat)_[A-Za-z0-9_]{20,}/, rule: '비밀값', detail: 'GitHub 토큰으로 보이는 값이 있습니다' },
  { re: /\bsk-(?:ant-)?[A-Za-z0-9_-]{20,}/, rule: '비밀값', detail: 'API 키(sk-...)로 보이는 값이 있습니다' },
  { re: /\bAKIA[0-9A-Z]{16}\b/, rule: '비밀값', detail: 'AWS 액세스 키로 보이는 값이 있습니다' },
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, rule: '비밀값', detail: '개인 키가 들어 있습니다' },
];

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

function checkContent() {
  if (!existsSync(CONTENT)) {
    fail(CONTENT, '구조', 'src/content 폴더가 없습니다');
    return 0;
  }
  const forbidden = loadForbidden();
  const files = walk(CONTENT);
  const slugsByCollection = new Map();
  let docCount = 0;

  for (const file of files) {
    const parts = path.relative(CONTENT, file).split(path.sep);
    const collection = parts[0];
    const base = path.basename(file);
    const ext = path.extname(file).toLowerCase();
    const isNews = collection.startsWith('news-');

    // 이미지: 영문 파일명, 1MB 이하
    if (IMAGE_EXT.has(ext) || /\.(jpe?g|png|webp|gif|avif|svg)$/i.test(base)) {
      if (!/^[A-Za-z0-9][A-Za-z0-9-_.]*$/.test(base))
        fail(file, '이미지 파일명', `"${base}" — 영문·숫자·하이픈(-)·밑줄(_)만 씁니다. ${RENAME_HINT}`);
      const size = statSync(file).size;
      if (size > MAX_IMAGE_BYTES)
        fail(file, '이미지 크기', `${(size / 1024 / 1024).toFixed(2)}MB — 1MB 이하여야 합니다. ${SHRINK_HINT}`);
      continue;
    }

    if (ext !== '.md' && ext !== '.mdx') continue;
    docCount++;

    if (ext === '.mdx' && isNews) fail(file, 'MDX 금지', 'news-* 컬렉션에는 .mdx를 쓸 수 없습니다');
    if (parts.length !== 2) fail(file, '위치', '글은 컬렉션 폴더 바로 아래에 둡니다 (하위 폴더는 이미지용)');

    // 파일명: YYYY-MM-DD-<slug>.md, 같은 컬렉션 안에서 slug 중복 금지(주소가 slug라서)
    if (!FILENAME_EXEMPT.has(collection)) {
      const m = /^(\d{4})-(\d{2})-(\d{2})-(.+)\.mdx?$/.exec(base);
      if (!m) {
        fail(file, '파일명', `"${base}" — 2026-12-01-my-post.md처럼 날짜-영문이름.md 형식이어야 합니다`);
      } else {
        const [, y, mo, d, slug] = m;
        if (!isValidDate(+y, +mo, +d)) fail(file, '파일명 날짜', `${y}-${mo}-${d}는 없는 날짜입니다`);
        if (!/^[a-z0-9-]+$/.test(slug)) fail(file, 'slug', `"${slug}" — 영문 소문자·숫자·하이픈만 씁니다 (한글 제목은 title에)`);
        const seen = slugsByCollection.get(collection) ?? new Map();
        if (seen.has(slug)) fail(file, '주소 중복', `"${slug}"가 ${seen.get(slug)}와 겹칩니다. 주소가 같아지므로 slug를 바꾸세요`);
        seen.set(slug, base);
        slugsByCollection.set(collection, seen);
      }
    } else if (!/^[a-z0-9-]+\.mdx?$/.test(base)) {
      fail(file, 'slug', '영문 소문자·숫자·하이픈만 씁니다');
    }

    const text = readFileSync(file, 'utf8');

    // 사이트 편집 화면이 적는 slug는 파일 이름의 slug와 같아야 한다 (기획 결정이 이 값으로 프로젝트를 찾는다)
    const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
    const slugLine = /^slug:\s*["']?([^"'\r\n]*?)["']?\s*$/m.exec(head);
    if (slugLine && !FILENAME_EXEMPT.has(collection)) {
      const fileSlug = base.replace(/\.mdx?$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');
      if (slugLine[1] !== fileSlug)
        fail(file, 'slug', `slug "${slugLine[1]}"가 파일 이름의 "${fileSlug}"와 다릅니다. 이미 만든 글의 주소 이름은 바꿀 수 없으니 원래 값으로 되돌리세요`, lineOf(text, text.indexOf(slugLine[0])));
    }

    for (const { re, rule, detail } of DANGEROUS) {
      const match = re.exec(text);
      if (match) fail(file, rule, detail, lineOf(text, match.index));
    }

    // 사이트 안 파일 링크(/files/..., /images/...)가 실제로 있는지
    text.split(/\r?\n/).forEach((line, i) => {
      if (/^\s*#/.test(line) || /^\s*<!--/.test(line)) return; // 주석 처리된 줄은 건너뛴다
      for (const match of line.matchAll(/(?:url:\s*["']?|\]\()(\/(?:files|images)\/[^\s"')]+)/g)) {
        const target = decodeURI(match[1]);
        if (!existsSync(path.join(PUBLIC, target)))
          fail(file, '깨진 링크', `${target} 파일이 없습니다. "PDF·파일 올리기"로 public${target}에 올리거나 경로를 고치세요`, i + 1);
      }
    });

    // 큰따옴표 안의 큰따옴표 (YAML이 깨진다)
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
    if (fm) {
      fm[1].split(/\r?\n/).forEach((l, i) => {
        const m = /^\s*[a-z_]+:\s*(".*)$/.exec(l);
        if (!m) return;
        const value = m[1].replace(/\s+#[^"]*$/, ''); // 끝의 YAML 주석 제외
        const quotes = (value.match(/(?<!\\)"/g) ?? []).length;
        if (quotes > 2)
          fail(file, '따옴표', `큰따옴표 안에 큰따옴표가 있습니다. 안쪽은 ‘ ’ 또는 \\" 로 바꾸세요`, i + 2);
      });
    }

    if (isNews) {
      const lower = text.toLowerCase();
      for (const word of forbidden) {
        const idx = lower.indexOf(word.toLowerCase());
        if (idx !== -1) fail(file, '신문 금지어', `"${word}"`, lineOf(text, idx));
      }
    }
  }
  return docCount;
}

function checkPublicFiles() {
  const dir = path.join(PUBLIC, 'files');
  if (!existsSync(dir)) return;
  for (const file of walk(dir)) {
    const base = path.basename(file);
    if (!/^[A-Za-z0-9][A-Za-z0-9-_.]*$/.test(base)) fail(file, '파일 이름', `"${base}" — 영문·숫자·하이픈(-)·밑줄(_)만 씁니다. ${RENAME_HINT}`);
    const size = statSync(file).size;
    if (size > MAX_FILE_BYTES) fail(file, '파일 크기', `${(size / 1024 / 1024).toFixed(1)}MB — 15MB 이하로 줄이세요`);
  }
}

function checkSiteLinks() {
  const file = path.join(ROOT, 'src', 'data', 'site.json');
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/"(resume|github)":\s*"(\/[^"]+)"/g)) {
    if (!existsSync(path.join(PUBLIC, decodeURI(m[2]))))
      fail(file, '깨진 링크', `${m[1]}: ${m[2]} 파일이 없습니다. "PDF·파일 올리기"로 public${m[2]}에 올리세요`, lineOf(text, m.index));
  }
}

function checkPlaceholders() {
  for (const { file, hits } of scanRepo(ROOT)) {
    for (const h of hits) {
      const detail = `${h.label}: ${h.text}`;
      if (UNLISTED) warn(path.join(ROOT, file), '아직 채울 곳', detail, h.line);
      else fail(path.join(ROOT, file), '아직 채울 곳', `${detail} — 정식 공개 중에는 자리표시를 남길 수 없습니다`, h.line);
    }
  }
}

// ---- GitHub PR 화면에 남기기 ----
const esc = (s) => String(s).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
function annotate(kind, item) {
  if (!inCI) return;
  const loc = `file=${item.file}${item.line ? `,line=${item.line}` : ''}`;
  console.log(`::${kind} ${loc},title=${esc(item.rule)}::${esc(item.detail)}`);
}
function summary(md) {
  if (inCI && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
}
const table = (items) =>
  ['| 파일 | 행 | 종류 | 내용 |', '|---|---|---|---|', ...items.map((e) => `| \`${e.file}\` | ${e.line ?? ''} | ${e.rule} | ${e.detail.replaceAll('|', '\\|')} |`)].join('\n');

// 빌드 단계 오류를 한국어 힌트로 바꾼다.
const HINTS = [
  { re: /does not match collection schema|InvalidContentEntryDataError/i, hint: '글 맨 위(--- 사이) 항목이 양식과 다릅니다. 아래 원문에서 **굵은 항목 이름**을 찾아 고치세요. Required = 빠진 항목, Expected = 값의 형식이 틀림.' },
  { re: /length.*3|exactly 3|must contain exactly/i, hint: '프로젝트의 key_decisions는 정확히 3개여야 합니다.' },
  { re: /at most 160|160 character/i, hint: 'summary는 160자 이하로 줄이세요.' },
  { re: /ImageNotFound|Could not find requested image|image.*not.*found/i, hint: '대표 이미지(cover) 파일을 찾지 못했습니다. 글과 같은 이름의 폴더에 이미지를 올렸는지, cover 줄의 파일 이름·확장자(.png/.jpg)가 같은지 확인하세요. 아직 없으면 cover를 "../../assets/cover-placeholder.png"로 두세요.' },
  { re: /YAML|YAMLException|frontmatter|end of the stream|bad indentation/i, hint: '글 맨 위(--- 사이)의 형식이 깨졌습니다. 따옴표 짝, 콜론(:) 뒤 띄어쓰기, 들여쓰기(스페이스 2칸)를 확인하세요.' },
  { re: /\bproject\b[^\n]*(?:not found|does not exist|Invalid)|does not exist in collection|could not find entry/i, hint: '기획 결정의 project 값이 프로젝트 주소(예: "ggc")와 다릅니다.' },
  { re: /ai_assist/i, hint: 'ai_assist는 "없음", "교정", "초안", "자동 생성" 중 하나입니다.' },
];

function run(label, cmd) {
  console.log(`\n▶ ${label}: ${cmd}`);
  const r = spawnSync(cmd, { cwd: ROOT, shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  process.stdout.write(out);
  if (r.status !== 0) {
    const clean = out.replace(/\x1b\[[0-9;]*m/g, '');
    const hints = HINTS.filter((h) => h.re.test(clean)).map((h) => `- ${h.hint}`);
    console.error(`\n✖ ${label} 실패 (종료 코드 ${r.status})`);
    if (hints.length) console.error(`\n도움말:\n${hints.join('\n')}`);
    if (inCI) console.log(`::error title=${esc(`${label} 실패`)}::${esc(hints.join(' ') || 'Actions 로그의 마지막 부분을 확인하세요')}`);
    summary(
      `## ✖ ${label} 실패\n\n${hints.join('\n') || '아래 원문을 확인하세요.'}\n\n<details><summary>원문(마지막 40줄)</summary>\n\n\`\`\`\n${clean.trim().split('\n').slice(-40).join('\n')}\n\`\`\`\n</details>`,
    );
    process.exit(1);
  }
  console.log(`✔ ${label} 통과`);
}

// 1) 콘텐츠 검사
console.log('▶ 콘텐츠 검사: 파일명·slug·이미지·링크·원시 HTML·비밀값·로컬 경로·신문 금지어·자리표시');
const count = checkContent();
checkPublicFiles();
checkSiteLinks();
checkPlaceholders();

for (const w of warnings) annotate('warning', w);
for (const e of errors) annotate('error', e);

if (warnings.length) {
  console.log(`\n⚠ 아직 채울 곳 ${warnings.length}건 (비공개 링크 모드라 경고만 합니다)`);
  for (const w of warnings) console.log(`  - ${w.file}${w.line ? `:${w.line}` : ''} ${w.detail}`);
}

if (errors.length > 0) {
  console.error(`\n✖ 콘텐츠 검사 실패: ${errors.length}건\n`);
  for (const e of errors) console.error(`  - [${e.rule}] ${e.file}${e.line ? `:${e.line}` : ''}: ${e.detail}`);
  console.error('\n규칙은 CLAUDE.md를, 금지어 목록은 scripts/forbidden.txt를 보세요.');
  summary(`## ✖ 콘텐츠 검사 실패 (${errors.length}건)\n\n고칠 곳을 아래 표에서 확인하세요. PR의 **Files changed** 탭에도 같은 위치에 표시됩니다.\n\n${table(errors)}`);
  if (warnings.length) summary(`\n### ⚠ 아직 채울 곳 (${warnings.length}건)\n\n${table(warnings)}`);
  process.exit(1);
}
console.log(`✔ 콘텐츠 검사 통과 (글 ${count}개)`);

if (contentOnly) process.exit(0);

// 2) 스키마·타입 검사, 3) 빌드
run('스키마·타입 검사', 'npx astro check');
run('빌드', 'npm run build');
console.log('\n✔ npm run check 전체 통과');
summary(
  `## ✔ 검사 통과 — 머지해도 됩니다\n\n머지하면 1~2분 뒤 사이트에 반영됩니다.` +
    (warnings.length ? `\n\n### ⚠ 아직 채울 곳 (${warnings.length}건, 공개 전에 채우세요)\n\n${table(warnings)}` : ''),
);
