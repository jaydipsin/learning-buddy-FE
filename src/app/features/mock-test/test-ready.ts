import { Component, input, output } from '@angular/core';
import { StudyIcon } from '../../shared/components/ui';

@Component({
  selector: 'app-test-ready',
  imports: [StudyIcon],
  templateUrl: './test-ready.html',
  styleUrl: './test-ready.css',
})
export class TestReady {
  readonly details = input.required<{
    questionCount: number;
    maximumMarks: number;
    correctMarks?: number;
    negativeMarks?: number;
  }>();
  readonly duration = input.required<string>();
  readonly busy = input.required<boolean>();
  readonly confirming = input.required<boolean>();
  readonly start = output<void>();
  readonly discard = output<void>();
}
