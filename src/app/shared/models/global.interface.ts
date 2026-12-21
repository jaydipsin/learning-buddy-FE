export type GlobalAppState = {
  isLoading: boolean;
  error: string | null;
  appData: IAppData | null;
};

export interface IAppData {
  userDetails: IUserProfile | null;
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
