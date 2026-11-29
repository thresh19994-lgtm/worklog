// 편집 버튼이 여는 GitHub 화면 주소와 새 글 템플릿.
// 실제 권한은 GitHub 로그인으로 확인된다. main은 룰셋으로 보호되어 있어서
// GitHub 웹 편집기에서 저장하면 자동으로 새 브랜치와 PR이 만들어지고, npm run check를 통과해야 머지된다.

export const REPO = 'thresh19994-lgtm/worklog';
export const BRANCH = 'main';
const GH = `https://github.com/${REPO}`;

const encodePath = (p: string) => p.split('/').map(encodeURIComponent).join('/');

/** 파일을 GitHub 웹 편집기로 연다. */
export const editUrl = (path: string) => `${GH}/edit/${BRANCH}/${encodePath(path)}`;
/** 폴더에 파일을 올리는 화면. */
export const uploadUrl = (dir: string) => `${GH}/upload/${BRANCH}/${encodePath(dir)}`;
/** 폴더 내용을 보는 화면. */
export const treeUrl = (dir: string) => `${GH}/tree/${BRANCH}/${encodePath(dir)}`;
export const pullsUrl = `${GH}/pulls`;
export const actionsUrl = `${GH}/actions`;

/** 새 파일 화면. 파일 이름과 내용을 미리 채운다. */
export function newFileUrl(dir: string, filename: string, value: string): string {
  const q = new URLSearchParams({ filename, value });
  return `${GH}/new/${BRANCH}/${encodePath(dir)}?${q.toString()}`;
}

/** 엔트리의 filePath(예: src/content/ai-lab/x.md)를 슬래시 경로로. */
export const normalizePath = (p: string | undefined) => (p ? p.replaceAll('\\', '/') : undefined);

/** 프로젝트 이미지 폴더: 글 파일과 같은 이름의 폴더. */
export const imageDirFor = (filePath: string) => filePath.replace(/\.md$/, '');

export type NewCollection = 'ai-lab' | 'log' | 'study' | 'projects' | 'decisions';

export const NEW_LABEL: Record<NewCollection, string> = {
  'ai-lab': 'AI 활용 사례',
  log: '작업 일지·분석',
  study: '스터디 기록',
  projects: '프로젝트',
  decisions: '기획 결정',
};

/**
 * 새 글 템플릿. {{date}}, {{title}}, {{slug}}, {{project}}는 버튼을 누를 때 채운다.
 * ai_assist는 기본 "없음" — AI 도움을 받았다면 직접 바꾼다.
 * 모든 양식은 그대로 저장해도 검사를 통과한다(남은 기본 문구는 "아직 채울 곳"으로 표시된다).
 */
const TIPS = `# 문장 안에 큰따옴표가 필요하면 ‘ ’를 쓴다. 날짜는 "YYYY-MM-DD".`;
const IMAGE_TIP = `<!-- 이미지: 편집 도구의 "이미지 올리기"로 이 글 이름의 폴더에 올린 뒤 아래처럼 쓴다.
![이미지 설명](./{{date}}-{{slug}}/shot-1.png) -->`;

export const TEMPLATES: Record<NewCollection, string> = {
  'ai-lab': `---
${TIPS}
title: "{{title}}"
date: "{{date}}"
tags: ["AI 활용"]
summary: "한 줄 요약 (160자 이하)"
ai_assist: "없음" # 없음 | 교정 | 초안 | 자동 생성
draft: false
---

## 문제

## 선택지

## 결정과 이유

## 검증

## 전후 비교

## 배운 점

${IMAGE_TIP}
`,
  log: `---
${TIPS}
title: "{{title}}"
date: "{{date}}"
tags: []
summary: "한 줄 요약 (160자 이하)"
ai_assist: "없음" # 없음 | 교정 | 초안 | 자동 생성
draft: false
---

## 한 일

## 막힌 점

## 다음에 할 것

${IMAGE_TIP}
`,
  study: `---
${TIPS}
title: "{{title}}"
date: "{{date}}"
tags: ["스터디"]
summary: "한 줄 요약 (160자 이하)"
ai_assist: "없음" # 없음 | 교정 | 초안 | 자동 생성
draft: false
---

<!-- 과제 답안·개인 학습 기록은 올리지 않는다. 운영 방식과 결과물 중심으로. -->

## 이번 회차 주제

## 운영하며 바꾼 점
`,
  projects: `---
${TIPS}
title: "{{title}}"
date: "{{date}}"
tags: []
summary: "한 줄 요약 (160자 이하)"
ai_assist: "없음" # 없음 | 교정 | 초안 | 자동 생성
draft: true # 이미지를 올린 뒤 false로 바꾼다
role: "내 역할"
team: ["기획 N명"] # 실명 대신 역할명
period: "YYYY.MM – YYYY.MM"
status: "진행 중" # 진행 중 | 완료
featured: false # 홈 대표작이면 true (하나만)
key_decisions:
  - "핵심 결정 1"
  - "핵심 결정 2"
  - "핵심 결정 3"
# 결과물 링크. PDF는 "PDF·파일 올리기"로 public/files에 올린 뒤 아래 주석을 풀고 이름을 맞춘다.
outputs:
  - label: "기획 결정 로그"
    url: "#decision-log"
#  - label: "기획서 PDF"
#    url: "/files/my-design-doc.pdf"
# 대표 이미지: 지금은 임시 이미지. "이미지 올리기"로 {{date}}-{{slug}}/ 폴더에 cover.png(또는 .jpg)를 올린 뒤
# 아래 줄을 "./{{date}}-{{slug}}/cover.png"로 바꾼다 (확장자도 맞춘다).
cover: "../../assets/cover-placeholder.png"
cover_alt: "대표 이미지 설명"
retrospective: "회고"
---

## 프로젝트 소개

## 내가 맡은 부분

## 스크린샷

${IMAGE_TIP}
`,
  decisions: `---
${TIPS}
title: "{{title}}"
date: "{{date}}"
tags: []
summary: "한 줄 요약 (160자 이하)"
ai_assist: "없음" # 없음 | 교정 | 초안 | 자동 생성
project: "{{project}}"
decision: "무엇을 정했는가"
rationale: "왜 — 근거, 데이터, 테스트 결과"
rejected: ["버린 안 1", "버린 안 2"]
outcome: "결과 (아직이면 '검증 예정')"
---

`,
};
