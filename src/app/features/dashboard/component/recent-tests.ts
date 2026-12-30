import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SkeletonLoaderComponent, StudyIcon } from '../../../shared/components/ui';
import { IDashboardInitialState } from '../interface';

@Component({
  selector: 'app-recent-tests',
  imports: [DatePipe, DecimalPipe, RouterLink, SkeletonLoaderComponent, StudyIcon],
  templateUrl: './recent-tests.html',
  styleUrl: './recent-tests.css',
})
export class RecentTests {
  readonly tests = input.required<IDashboardInitialState['recentMockTests']>();
  readonly loading = input(false);
  readonly status = input('');
  readonly expanded = signal(false);
  readonly visibleTests = computed(() => this.expanded() ? this.tests() : this.tests().slice(0, 3));
}
