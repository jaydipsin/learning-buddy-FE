import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { StudyText } from './study-text';

@Component({
  selector: 'app-answer-options',
  imports: [StudyText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './answer-options.css',
  template: `
    <!-- Native radios supply arrow-key navigation. Only the original label goes to the API. -->
    <fieldset [disabled]="saved() || blocked()">
      <legend>{{ saved() ? 'Saved answer' : 'Choose one answer' }}</legend>
      <div class="options">
        @for (option of options(); track option.label) {
          <label class="option" [class.selected]="chosen() === option.label">
            <input type="radio" [name]="questionId()" [value]="option.label"
              [checked]="chosen() === option.label" (change)="choose.emit(option.label)" />
            <span class="option-letter">{{ option.label }}</span>
            <app-study-text [text]="option.text" />
            <svg class="selected-check" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m5 12 4 4 10-10" />
            </svg>
          </label>
        }
      </div>
    </fieldset>
  `,
})
export class AnswerOptions {
  readonly questionId = input.required<string>();
  readonly options = input.required<readonly { label: string; text: string }[]>();
  readonly chosen = input<string>();
  readonly saved = input.required<boolean>();
  readonly blocked = input.required<boolean>();
  readonly choose = output<string>();
}
