export type GlobalAppState = {
  isLoading: boolean;
  error: string | null;
  appData: IAppData | null;
};

export interface IAppData {
  userDetails: IUserProfile | null;
}

export interface StudyStreak {
  days: number;
  best: number;
  today: number;
  lastDay: number | null;
  recentStudyDays: number[];
  brokenDays: number;
  resetsInMs: number;
}

export interface IUserProfile {
  id: string;
  email: string;
  avatar?: string;
  userName: string;
  role: Role | Lowercase<Role> | null;
  themePreference?: 'light' | 'dark';
  course: {
    id: string;
    name: string;
    isCurrentlyActive: boolean;
    subjects: {
      id: string;
      name: string;
    }[];
  }[];
  streak: number;
  studyStreak?: StudyStreak;
  isPremium: boolean;
  isUserVerified: boolean;
}

// Local storage interface

export interface IStateData {
  userData: IUserProfile | null;
  accessToken: string | null;
  themePreference: 'light' | 'dark';
}

export enum Role {
  Admin = 'ADMIN',
  Student = 'STUDENT',
}
