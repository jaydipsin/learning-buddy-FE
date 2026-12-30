import { afterNextRender, Component, ElementRef, input, output, viewChild } from '@angular/core';
import { StreakEvent, streakBadges } from '../../../core/services/study-streak.service';
import { StudyIcon } from '../ui/study-icon';

@Component({
  selector: 'app-streak-celebration',
  imports: [StudyIcon],
  templateUrl: './streak-celebration.html',
  styleUrl: './streak-celebration.css',
})
export class StreakCelebration {
  readonly event = input.required<StreakEvent>();
  readonly dismiss = output<void>();
  readonly badges = streakBadges;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }
}
