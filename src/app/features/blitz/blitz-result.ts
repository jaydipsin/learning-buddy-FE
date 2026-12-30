import { DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { StudyIcon } from '../../shared/components/ui';
import { BlitzContender } from './blitz-contender';
import { QuestionPrompt } from '../mock-test/question-prompt';
import { StudyText } from '../mock-test/study-text';
import { BlitzResult } from './blitz-state';

@Component({
  selector: 'app-blitz-result',
  imports: [DecimalPipe, QuestionPrompt, StudyText, StudyIcon, BlitzContender],
  templateUrl: './blitz-result.html',
  styleUrl: './blitz-result.css',
})
export class BlitzResultView {
  readonly result = input.required<BlitzResult>();
  readonly questionCount = input.required<number>();
  readonly opponent = input.required<string>();
  readonly myName = input('You');
  readonly myAvatar = input<string>();
  readonly opponentAvatar = input<string>();
  readonly titles = { win: 'You won', loss: 'You lost', draw: 'Match drawn', 'no-contest': 'No contest' };
}
