import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { authStore } from '../../../features/auth/store/auth.store';
import { AvatarComponent } from '../ui/avatar/avatar';
import { StudyIcon } from '../ui/study-icon';
import { WorkspaceNavigation } from './workspace-navigation';
import { studyLinks, WorkspaceLink } from './workspace-links';

@Component({
  selector: 'app-header',
  imports: [NgTemplateOutlet, RouterLink, WorkspaceNavigation, AvatarComponent, StudyIcon],
  templateUrl: './header.html',
  styleUrl: './header.css',
  host: {
    '(document:keydown)': 'shortcut($event)',
    '(window:resize)': 'checkDrawer()',
    '(document:click)': 'outsideAccount($event)',
  },
})
export class HeaderComponent implements OnInit {
  readonly auth = inject(authStore);
  private readonly router = inject(Router);
  private readonly navigation = this.router.events.pipe(filter(e => e instanceof NavigationEnd));
  private readonly currentUrl = toSignal(this.navigation.pipe(map(e => e.urlAfterRedirects)), { initialValue: this.router.url });
  readonly drawer = viewChild.required<ElementRef<HTMLDialogElement>>('drawer');
  readonly search = viewChild.required<ElementRef<HTMLDialogElement>>('search');
  readonly account = viewChild.required<ElementRef<HTMLDetailsElement>>('account');
  readonly query = signal('');
  readonly isDark = signal(false);
  readonly admin = computed(() => this.auth.userData()?.role?.toLowerCase() === 'admin');
  readonly home = computed(() => this.admin() ? '/admin/dashboard' : '/student/dashboard');
  readonly links = computed<WorkspaceLink[]>(() => this.admin()
    ? [{ label: 'Dashboard', icon: 'home', path: this.home() }]
    : studyLinks);
  readonly course = computed(() => {
    const courses = this.auth.userData()?.course ?? [];
    return (courses.find(c => c.isCurrentlyActive) ?? courses[0])?.name || 'Study courses';
  });
  readonly name = computed(() => this.auth.userData()?.userName || 'Account');
  readonly results = computed(() => [...this.links(), { label: 'Course settings', icon: 'book' as const, path: '/profile' }]
    .filter(link => link.path && link.label.toLowerCase().includes(this.query().trim().toLowerCase())));
  readonly title = computed(() => this.links().find(link => link.path && this.currentUrl().startsWith(link.path))?.label ?? 'Profile');

  constructor() {
    this.navigation.pipe(takeUntilDestroyed()).subscribe(() => this.closeMenus());
  }
  ngOnInit() {
    const saved = localStorage.getItem('theme');
    this.isDark.set(saved ? saved === 'dark' : document.body.classList.contains('dark'));
    document.body.classList.toggle('dark', this.isDark());
  }
  toggleTheme() {
    this.isDark.update(dark => !dark);
    document.body.classList.toggle('dark', this.isDark());
    localStorage.setItem('theme', this.isDark() ? 'dark' : 'light');
  }
  closeMenus() {
    for (const dialog of [this.drawer().nativeElement, this.search().nativeElement]) {
      if (dialog.open) dialog.close();
    }
    this.account().nativeElement.open = false;
  }
  openSearch() {
    this.closeMenus();
    this.query.set('');
    this.search().nativeElement.showModal();
  }
  shortcut(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.openSearch();
    }
    if (event.key === 'Escape' && this.account().nativeElement.open) {
      this.account().nativeElement.open = false;
      this.account().nativeElement.querySelector('summary')?.focus();
    }
  }
  outsideAccount(event: Event) {
    if (!this.account().nativeElement.contains(event.target as Node)) this.account().nativeElement.open = false;
  }
  checkDrawer() {
    if (innerWidth >= 769 && this.drawer().nativeElement.open) this.drawer().nativeElement.close();
  }
}
