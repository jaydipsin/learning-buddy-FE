import { Component, computed, effect, inject, input, linkedSignal, output, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { activeCourseId } from '../../core/services/question-inventory.service';
import { authStore } from '../auth/store/auth.store';
import { DecimalPipe } from '@angular/common';
import { DashboardService } from '../../core/services/dashboard.service';
import { StudyIcon } from '../../shared/components/ui';
import { BattleRules } from './battle-rules';
import { BlitzApi } from './blitz-api';

@Component({
  selector: 'app-blitz-lobby',
  imports: [DecimalPipe, BattleRules, StudyIcon],
  templateUrl: './blitz-lobby.html',
  styleUrl: './blitz-lobby.css',
})
export class BlitzLobby {
  private readonly auth = inject(authStore);
  private readonly api = inject(BlitzApi);
  private readonly dashboard = inject(DashboardService);
  readonly activity = rxResource({
    params: () => this.auth.userData()?.id,
    stream: () => this.dashboard.getDashboardDetails(),
  });
  readonly stats = computed(() => this.activity.hasValue() ? this.activity.value().blitz : null);
  readonly statsCourse = computed(() => this.courses().find(c => c.id === this.stats()?.courseId)?.name);
  readonly blocked = input.required<boolean>();
  readonly busy = input.required<boolean>();
  readonly autoPlay = input(false);
  readonly join = output<{ courseId: string }>();
  readonly courses = computed(() => this.auth.userData()?.course ?? []);
  readonly courseId = linkedSignal(() => activeCourseId(this.auth.userData()));
  readonly config = rxResource({
    params: () => {
      const courseId = this.courseId();
      return courseId ? { courseId, version: this.auth.sessionVersion(), owner: this.auth.userData()?.id } : undefined;
    },
    stream: ({ params }) => this.api.configuration(params.courseId),
  });
  readonly duration = computed(() => !this.config.isLoading() && this.config.hasValue()
    ? this.config.value().at(0) : undefined);
  readonly canJoin = computed(() => !this.busy() && !this.blocked() && !!this.courseId() && !!this.duration());

  constructor() {
    effect(() => {
      if (this.autoPlay() && this.canJoin()) untracked(() => this.find());
    });
  }

  find() {
    const courseId = this.courseId();
    if (this.canJoin() && courseId) {
      this.join.emit({ courseId });
    }
  }
}
