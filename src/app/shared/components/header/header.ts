import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { appStore } from '../../../core/store/app.store';
import { AvatarComponent } from '../ui/avatar/avatar';
import { StudyIcon } from '../ui/study-icon';
import { authStore } from '../../../features/auth/store/auth.store';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, RouterModule, AvatarComponent, StudyIcon],
  templateUrl: './header.html',
  styleUrls: ['./header.css']
})
export class HeaderComponent implements OnInit {
  isDarkMode = false;
  isProfileMenuOpen = false;

  private toastr = inject(ToastrService);
  readonly auth = inject(authStore);
  readonly store = inject(appStore);

  get activeCourseName(): string {
    const courses = this.store.appData()?.userDetails?.course;
    if (!courses || courses.length === 0) return '';
    const active = courses.find((c: any) => c.isCurrentlyActive);
    return active?.name || courses[0].name || '';
  }

  get userName(): string {
    const user = this.store.appData()?.userDetails;
    return user?.userName || user?.email?.split('@')[0] || 'Learning Buddy';
  }

  get streak(): number | undefined {
    return this.store.appData()?.userDetails?.streak;
  }

  get isPremium(): boolean {
    return this.store.appData()?.userDetails?.isPremium ?? false;
  }

  ngOnInit() {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
      document.body.classList.add('dark');
      this.isDarkMode = true;
    } else if (savedTheme === 'light') {
      document.body.classList.remove('dark');
      this.isDarkMode = false;
    } else {
      this.isDarkMode = document.body.classList.contains('dark');
    }
  }

  toggleTheme() {
    this.isDarkMode = !this.isDarkMode;
    document.body.classList.toggle('dark', this.isDarkMode);
    localStorage.setItem('theme', this.isDarkMode ? 'dark' : 'light');

  }

  toggleProfileMenu() {
    this.isProfileMenuOpen = !this.isProfileMenuOpen;
  }

  comingSoon(featureName: string) {
    this.isProfileMenuOpen = false;
    this.toastr.info(`${featureName} feature will be available soon!`, 'Coming Soon');
  }

  signOut() {
    this.isProfileMenuOpen = false;
    void this.auth.logOut();
  }
}
