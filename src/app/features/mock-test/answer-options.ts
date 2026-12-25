import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { StudyText } from './study-text';

@Component({
  selector: 'app-answer-options',
  imports: [StudyText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './answer-options.css',
  template: `
    <!-- Native radios supply arrow-key navigation. Only the original label goes to the API. -->
    @for (group of radioGroups(); track group.id) {
    <fieldset [disabled]="blocked()">
      <legend>Choose one answer</legend>
      <div class="options">
        @for (option of options(); track option.label) {
          <label class="option" [class.selected]="chosen() === option.label">
            <input type="radio" [name]="group.id" [value]="option.label"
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
    }
  `,
})
export class AnswerOptions {
  readonly questionId = input.required<string>();
  // A new question needs a fresh native radio group even when option labels match.
  readonly radioGroups = computed(() => [{ id: this.questionId() }]);
  readonly options = input.required<readonly { label: string; text: string }[]>();
  readonly chosen = input<string>();
  readonly blocked = input.required<boolean>();
  readonly choose = output<string>();
}
