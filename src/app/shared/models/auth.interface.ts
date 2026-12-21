import { IUserProfile, Role } from './global.interface';

export interface IProfileUpdatePayload {
  userName?: string;
  avatar?: string;
  course?: string[];
}

export interface Iregistrationpayload {
  email: string;
  userName: string;
  password: string;
  confirmPassword: string;
  course: string[];
  role: Role;
}


export interface ILoginPayload {
  email: string;
  password: string;
}


export interface IAuthResponse {
  message: string;
  data: {
    accessToken: string | null; // if null then user is not verified
    userData: IUserProfile;
  };
}


export interface IRegisterResponse {
  message: string;
  data: {
    userData: IUserProfile;
  };
}

export interface ITokenResponse {
  message: string;
  data: { accessToken: string };
}

export interface ICompleteProfilePayload {
  userName: string;
  course: string[];
  avatar?: string;
}
