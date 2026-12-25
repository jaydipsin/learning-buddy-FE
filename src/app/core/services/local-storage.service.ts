import { Injectable } from '@angular/core';
import { IStateData } from '../../shared/models/global.interface';

@Injectable({ providedIn: 'root' })
export class LocalStorageService {
  private storageKey = 'learningBuddyUserData';
  private pendingEmailKey = 'learningBuddyPendingEmail';

  getPendingEmail(): string {
    // Remove legacy access tokens and cached authenticated profiles on upgrade.
    const legacy = this.getUserData();
    this.clearUserData();
    try {
      const email = window.sessionStorage.getItem(this.pendingEmailKey)
        || (!legacy?.accessToken && legacy?.userData?.email ? legacy.userData.email : '');
      if (email) this.savePendingEmail(email);
      return email;
    } catch {
      return '';
    }
  }

  savePendingEmail(email: string): void {
    try {
      if (email) window.sessionStorage.setItem(this.pendingEmailKey, email);
      else window.sessionStorage.removeItem(this.pendingEmailKey);
    } catch {
      // Verification still works in memory if storage is unavailable.
    }
  }

  private getUserData(): IStateData | null {
    try {
      const userData = window.localStorage.getItem(this.storageKey);
      if (!userData || userData === 'undefined' || userData === 'null') return null;
      return JSON.parse(userData);
    } catch (e) {
      return null;
    }
  }

  clearUserData(): void {
    try {
      window.localStorage.removeItem(this.storageKey);
    } catch {
      // In-memory session clearing does not depend on browser storage.
    }
  }

}
