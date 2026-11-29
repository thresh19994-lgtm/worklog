// 사이트 기본 정보는 src/data/site.json에 있다. 사이트 편집 화면(/admin)의 "사이트 설정"에서 고친다.
// 이메일만 공개하고 전화·주소·생년월일은 넣지 않는다.
// resume: 공개용 이력서 PDF 경로 (예: '/files/resume.pdf'). 비워 두면 버튼을 숨긴다.
// github: 비워 두면 홈에 표시하지 않는다.
import data from './data/site.json';

export const SITE: {
  name: string;
  title: string;
  description: string;
  role: string;
  strengths: string[];
  email: string;
  resume: string;
  github: string;
} = data;

export const NAV = [
  { href: '/', label: '홈' },
  { href: '/projects/', label: '프로젝트' },
  { href: '/ai-lab/', label: 'AI 활용' },
  { href: '/archive/', label: '아카이브' },
  { href: '/about/', label: '소개' },
];
