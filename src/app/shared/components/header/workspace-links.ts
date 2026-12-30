import { StudyIconName } from '../ui/study-icon';

export interface WorkspaceLink {
  label: string;
  icon: StudyIconName;
  path?: string;
}

export const studyLinks: WorkspaceLink[] = [
  { label: 'Dashboard', icon: 'home', path: '/student/dashboard' },
  { label: 'Mock Tests', icon: 'papers', path: '/student/mock-test' },
  { label: 'Blitz', icon: 'bolt', path: '/student/blitz' },
  { label: 'AI Buddy', icon: 'chat', path: '/student/chat' },
  { label: 'Analytics', icon: 'chart', path: '/student/analytics' },
  { label: 'Study Plan', icon: 'calendar' },
];
export const libraryLinks: WorkspaceLink[] = [
  { label: 'Notes', icon: 'folder' },
  { label: 'Flashcards', icon: 'cards' },
  { label: 'Question Bank', icon: 'bank' },
];
