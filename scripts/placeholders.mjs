// 아직 채우지 않은 자리표시를 찾는다. check.mjs와 편집 패널(EditBar)이 함께 쓴다.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';

// 대괄호 자리표시([이름], [YYYY.MM – ...], [핵심 기획 결정 1] 등)와 새 글 양식의 기본 문구.
export const PLACEHOLDER_PATTERNS = [
  // 마크다운 링크 [글자](주소)는 제외한다.
  { re: /\[[^\]\n]*(?:이름|직접|작성|예:|예시|YYYY|\bN\]|N명|자리|교체|담당|핵심|소개|결과|회고|요약|주제|버린 안|무엇을|왜 그렇게|필요하면|운영 후|스크린샷|경험|방식|왜 이)[^\]\n]*\](?!\()/, label: '대괄호 자리표시' },
  { re: /you@example\.com/, label: '예시 이메일' },
  { re: /한 줄 요약 \(160자 이하\)/, label: '양식 기본 요약' },
  { re: /"핵심 결정 [123]"/, label: '양식 기본 핵심 결정' },
  { re: /\/files\/파일명\.pdf/, label: '양식 기본 PDF 경로' },
  { re: /YYYY\.MM – YYYY\.MM/, label: '양식 기본 기간' },
  { re: /cover-placeholder\.png/, label: '임시 대표 이미지' },
  { re: /"내 역할"|"대표 이미지 설명"|retrospective: "회고"/, label: '양식 기본값' },
];

/** 한 파일의 자리표시 목록 (frontmatter의 draft: true 글은 건너뛴다). */
export function scanText(text) {
  if (/^---[\s\S]*?^draft:\s*true\b[\s\S]*?^---/m.test(text)) return [];
  const hits = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const { re, label } of PLACEHOLDER_PATTERNS) {
      const m = re.exec(line);
      if (m) {
        hits.push({ line: i + 1, label, text: m[0].slice(0, 60) });
        break;
      }
    }
  });
  return hits;
}

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

/** 저장소 기준 경로로 자리표시가 남은 파일 목록. 자동 생성 신문은 뺀다. */
export function scanRepo(root) {
  const targets = [path.join(root, 'src', 'data', 'site.json')];
  const content = path.join(root, 'src', 'content');
  if (existsSync(content)) {
    for (const f of walk(content)) {
      const rel = path.relative(content, f).replaceAll('\\', '/');
      if (rel.startsWith('news-')) continue;
      if (f.endsWith('.md')) targets.push(f);
    }
  }
  const result = [];
  for (const file of targets) {
    if (!existsSync(file)) continue;
    const hits = scanText(readFileSync(file, 'utf8'));
    if (hits.length) result.push({ file: path.relative(root, file).replaceAll('\\', '/'), hits });
  }
  return result;
}
