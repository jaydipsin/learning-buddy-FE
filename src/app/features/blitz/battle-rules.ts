import { Component, input } from '@angular/core';
import { StudyIcon } from '../../shared/components/ui';

@Component({
  selector: 'app-battle-rules',
  imports: [StudyIcon],
  template: `
    <div class="facts">
      @if (course()) {
        <div><app-study-icon name="book" /><span><strong>{{ course() }}</strong><small>Course</small></span></div>
      }
      <div><app-study-icon name="papers" /><span><strong>{{ count() }}</strong><small>Questions</small></span></div>
      <div><app-study-icon name="clock" /><span><strong>{{ seconds() }} s</strong><small>Time limit</small></span></div>
      @if (!course()) {
        <div><app-study-icon name="users" /><span><strong>1v1</strong><small>Real opponent</small></span></div>
      }
      <div><app-study-icon name="target" /><span><strong>Most correct wins</strong><small>Accuracy decides the winner</small></span></div>
    </div>
    <p><app-study-icon name="trophy" /><span>In a tie, the <b>faster finish</b> wins.</span></p>
  `,
  styleUrl: './battle-rules.css',
})
export class BattleRules {
  readonly course = input<string>();
  readonly count = input(10);
  readonly seconds = input.required<number>();
}
