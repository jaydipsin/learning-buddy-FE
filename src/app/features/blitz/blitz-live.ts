import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, input, viewChild, output } from '@angular/core';
import { TimeFormatPipe } from '../../shared/pipes';
import { AvatarComponent, ProgressBarComponent, StudyIcon } from '../../shared/components/ui';
import { AnswerOptions } from '../mock-test/answer-options';
import { QuestionPrompt } from '../mock-test/question-prompt';
import { BlitzState } from './blitz-state';

@Component({
  selector: 'app-blitz-live',
  imports: [AvatarComponent, ProgressBarComponent, StudyIcon, TimeFormatPipe, QuestionPrompt, AnswerOptions],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './blitz-live.html',
  styleUrl: './blitz-live.css',
})
export class BlitzLive {
  readonly state = input.required<BlitzState>();
  readonly seconds = input.required<number | null>();
  readonly opponent = input.required<string>();
  readonly avatar = input<string>();
  readonly options = input.required<readonly { label: string; text: string }[]>();
  readonly chosen = input<string>();
  readonly blocked = input.required<boolean>();
  readonly choose = output<string>();
  private readonly round = computed(() => this.state().roundIndex);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  constructor() {
    // Move focus once per question, including after a long prompt. Progress and
    // clock updates must leave the player's current focus and scroll position alone.
    afterRenderEffect(() => {
      const heading = this.heading()?.nativeElement;
      if (!heading || this.round() == null) return;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView?.({ block: 'nearest' });
    });
  }
}
