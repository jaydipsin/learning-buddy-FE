import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { IUserProfile } from '../../shared/models/global.interface';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class AppService {
  constructor(private auth: AuthService) { }

  getUserData(): Observable<IUserProfile> {
    return this.auth.getProfile();
  }
}
