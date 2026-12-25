import { Injectable } from '@angular/core';
import {
  IAuthResponse,
  ICompleteProfilePayload,
  ILoginPayload,
  IProfileUpdatePayload,
  Iregistrationpayload,
  IRegisterResponse,
  ITokenResponse,
} from '../../shared/models/auth.interface';
import { map, Observable } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { BASE_BACKEND_URL } from '../../../enviroment/enviroment';
import { IUserProfile } from '../../shared/models/global.interface';

@Injectable({ providedIn: 'root' })
export class AuthService {
  constructor(private http: HttpClient) { }
  register(payload: Iregistrationpayload): Observable<IRegisterResponse> {
    return this.http.post<IRegisterResponse>(BASE_BACKEND_URL + '/auth/register', payload);
  }
  login(payload: ILoginPayload): Observable<IAuthResponse> {
    return this.http.post<IAuthResponse>(BASE_BACKEND_URL + '/auth/login', payload);
  }
  logout() {
    return this.http.post(BASE_BACKEND_URL + '/auth/logout', {});
  }

  verifyOtp(email: string, otp: string): Observable<ITokenResponse> {
    return this.http.post<ITokenResponse>(BASE_BACKEND_URL + '/auth/verify-otp', { email, otp });
  }

  resendOtp(email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(BASE_BACKEND_URL + '/auth/resend-otp', { email });
  }

  refreshToken(): Observable<ITokenResponse> {
    return this.http.get<ITokenResponse>(
      BASE_BACKEND_URL + '/auth/refresh',
    );
  }

  getProfile(): Observable<IUserProfile> {
    return this.http.get<{ message: string; data: { userData: IUserProfile } }>(
      BASE_BACKEND_URL + '/api/user/profile',
    ).pipe(map(res => res.data.userData));
  }

  // Need to change api calling place this
  getAllCourses(): Observable<{ message: string; courses: any[] }> {
    return this.http.get<{ message: string; courses: any[] }>(
      BASE_BACKEND_URL + '/api/learning-buddy/courses',
    );
  }

  completeProfile(payload: ICompleteProfilePayload) {
    return this.http.put(BASE_BACKEND_URL + '/api/complete-profile', payload);
  }

  forgotPassword(email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(BASE_BACKEND_URL + '/auth/forgot-password', { email });
  }

  updateProfile(payload: IProfileUpdatePayload) {
    return this.http.patch<{ message: string }>(BASE_BACKEND_URL + '/api/profile', payload);
  }

  resetPassword(token: string, newPassword: string, confirmNewPassword: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${BASE_BACKEND_URL}/auth/reset-password/${encodeURIComponent(token)}`, {
      newPassword,
      confirmNewPassword,
    });
  }
}
