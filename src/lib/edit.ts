// 편집 버튼이 여는 주소.
// 기본은 사이트 안 편집 화면(/admin, Decap CMS): 입력 칸으로 고치고, 저장하면 GitHub에 PR이 만들어진다.
// 실제 권한은 GitHub 로그인으로 확인되고, main 보호 규칙과 npm run check는 그대로 적용된다.

export const REPO = 'thresh19994-lgtm/worklog';
export const BRANCH = 'main';
const GH = `https://github.com/${REPO}`;

const encodePath = (p: string) => p.split('/').map(encodeURIComponent).join('/');

// ---- 사이트 편집 화면(/admin) ----
export const ADMIN = '/admin/';

/** 편집 화면에서 다루는 글 종류 (src/content 폴더 이름 = 편집 화면 컬렉션 이름) */
export type NewCollection = 'ai-lab' | 'log' | 'study' | 'projects' | 'decisions';

export const NEW_LABEL: Record<NewCollection, string> = {
  'ai-lab': 'AI 활용 사례',
  log: '작업 일지·분석',
  study: '스터디 기록',
  projects: '프로젝트',
  decisions: '기획 결정',
};

/** 파일 경로 → 편집 화면 주소. 편집 화면에 없는 파일(자동 생성 신문 등)은 undefined. */
export function cmsEditUrl(path: string): string | undefined {
  if (path === 'src/data/site.json') return `${ADMIN}#/collections/settings/entries/site`;
  if (path === 'src/content/pages/about.md') return `${ADMIN}#/collections/pages/entries/about`;
  const m = /^src\/content\/(projects|decisions|ai-lab|log|study)\/([^/]+)\.md$/.exec(path);
  return m ? `${ADMIN}#/collections/${m[1]}/entries/${m[2]}` : undefined;
}

/** 새 글 쓰기. fields로 일부 칸을 미리 채운다 (예: 기획 결정의 프로젝트). */
export function cmsNewUrl(kind: NewCollection, fields: Record<string, string> = {}): string {
  const q = new URLSearchParams(fields).toString();
  return `${ADMIN}#/collections/${kind}/new${q ? `?${q}` : ''}`;
}

export const cmsMediaUrl = `${ADMIN}#/media`;
export const cmsWorkflowUrl = `${ADMIN}#/workflow`;

// ---- GitHub 화면 (예비용) ----
/** 파일을 GitHub 웹 편집기로 연다. */
export const editUrl = (path: string) => `${GH}/edit/${BRANCH}/${encodePath(path)}`;
/** 폴더에 파일을 올리는 화면. */
export const uploadUrl = (dir: string) => `${GH}/upload/${BRANCH}/${encodePath(dir)}`;
/** 폴더 내용을 보는 화면. */
export const treeUrl = (dir: string) => `${GH}/tree/${BRANCH}/${encodePath(dir)}`;
export const pullsUrl = `${GH}/pulls`;
export const actionsUrl = `${GH}/actions`;

/** 엔트리의 filePath(예: src/content/ai-lab/x.md)를 슬래시 경로로. */
export const normalizePath = (p: string | undefined) => (p ? p.replaceAll('\\', '/') : undefined);

/** 글 이미지 폴더: 글 파일과 같은 이름의 폴더. */
export const imageDirFor = (filePath: string) => filePath.replace(/\.md$/, '');
