import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { activeCourseId, availableBenchmark, availableSubject, QuestionInventoryService } from '../../../core/services/question-inventory.service';
import { ActiveMockTestService } from '../../../core/services/active-mock-test.service';
import {
  ProgressBarComponent,
  ProgressRingComponent,
  SkeletonLoaderComponent,
  StatCardComponent,
  StudyIcon,
} from '../../../shared/components/ui';
import { TimeFormatPipe } from '../../../shared/pipes';
import { authStore } from '../../auth/store/auth.store';
import { ChatComponent } from '../../chat/component/chat.component';
import { dashboardStore } from '../store/dashboard.store';
import { comparisonRange } from '../interface';
import { StudyMomentum } from './study-momentum';
import { RecentTests } from './recent-tests';
import { DashboardPracticeCard } from './dashboard-practice-card';
import { DashboardMotion } from './dashboard-motion';
import { ScoreTrend } from './score-trend';

@Component({
  selector: 'app-dashboard',
  providers: [dashboardStore],
  imports: [DatePipe, DecimalPipe, NgTemplateOutlet, RouterLink, ProgressBarComponent,
    ProgressRingComponent, SkeletonLoaderComponent, StatCardComponent, TimeFormatPipe, ChatComponent,
    DashboardPracticeCard, StudyMomentum, RecentTests, StudyIcon, DashboardMotion, ScoreTrend],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  readonly today = new Date();
  readonly store = inject(dashboardStore);
  readonly activeMockTest = inject(ActiveMockTestService);
  private readonly auth = inject(authStore);
  private readonly questionInventory = inject(QuestionInventoryService);
  private readonly courseId = computed(() => activeCourseId(this.auth.userData()));
  readonly canPlayBlitz = computed(() => this.auth.userData()?.role?.toLowerCase() === 'student');
  readonly blitz = computed(() => {
    const activity = this.store.blitz();
    return activity?.courseId === this.courseId() ? activity : null;
  });
  readonly blitzOutcomes = { win: 'Win', loss: 'Loss', draw: 'Draw', 'no-contest': 'No contest' };
  private readonly inventoryResource = rxResource({
    params: () => this.courseId(),
    stream: ({ params }) => this.questionInventory.getConfiguration(params),
  });
  private readonly inventory = computed(() => {
    if (this.inventoryResource.isLoading() || !this.inventoryResource.hasValue()) return undefined;
    const data = this.inventoryResource.value();
    return data.courseId === this.courseId() ? data : undefined;
  });
  readonly historicalPaper = computed(() => availableBenchmark(this.inventory()));
  readonly historicalPaperAvailable = computed(() => !!this.historicalPaper());

  practiceSubject(name: string | undefined): string | undefined {
    return availableSubject(this.inventory(), name)?.name;
  }
  readonly name = computed(() => this.store.userName() || this.auth.userData()?.userName);
  readonly analyticsPage = !!inject(ActivatedRoute).snapshot.data['analytics'];
  readonly greeting = this.today.getHours() < 12 ? 'Good morning' : this.today.getHours() < 18 ? 'Good afternoon' : 'Good evening';
  readonly courseName = computed(() => {
    const courses = this.auth.userData()?.course ?? [];
    return (courses.find(c => c.isCurrentlyActive) || courses[0])?.name || '';
  });
  readonly chatOpen = signal(false);
  readonly chatDraft = signal('');
  readonly statusMessage = computed(() => {
    if (this.store.isLoading()) return 'Loading your dashboard…';
    if (this.store.loadFailed()) return 'Couldn’t load this information.';
    return '';
  });

  readonly subjectReport = computed(() => {
    const details = this.store.lastMockTestDetails();
    if (!details?.date) return null;
    const subjects = (details.subjectWisePerformance ?? []).filter(subject => subject.score != null);
    return subjects.length ? { date: details.date, subjects } : null;
  });

  readonly additionalWeakTopics = computed(() => {
    const scored = new Set(this.store.needsImprovementAreas().map(item => item.topic));
    return this.store.recommendations().weakTopics.filter(topic => !scored.has(topic));
  });

  readonly range = comparisonRange;
  readonly result = computed(() => {
    const history = this.store.recentMockTests();
    const details = this.store.lastMockTestDetails();
    const latestDate = [details?.date, ...history.map(test => test.date)]
      .filter((date): date is string => !!date)
      .sort((a, b) => Date.parse(b) - Date.parse(a))[0];
    if (!latestDate) return null;

    const rows = history.filter(test => test.date === latestDate);
    const row = rows.find(r => r._id === details?.attemptId) ?? rows[0];
    const matching = details?.attemptId ? (details.attemptId === row?._id ? details : null) : details?.date === latestDate && rows.length <= 1 ? details : null;
    const score = row?.score ?? matching?.scoreDetails?.score;
    // The API uses zero while cohort percentiles are unavailable.
    const percentile = [row?.percentile, matching?.scoreDetails?.percentile]
      .find(value => value != null && value > 0 && value <= 100);
    return {
      title: row?.mockTestLabel,
      date: latestDate,
      score: typeof score === 'number' && Number.isFinite(score) ? score : null,
      percentile,
      details: matching,
    };
  });

  readonly trend = computed(() => {
    const rows = this.store.recentMockTests();
    const latest = rows.find(r => r.date && r.score != null);
    return latest ? rows.filter(r => r.courseId === latest.courseId && r.mockTestType === latest.mockTestType) : [];
  });

  ngOnInit(): void {
    this.store.getDashboardData();
  }
}
