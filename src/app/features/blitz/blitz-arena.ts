import { Component, input, output } from '@angular/core';
import { AvatarComponent, StudyIcon } from '../../shared/components/ui';
import { TimeFormatPipe } from '../../shared/pipes';
import { BlitzRadar } from './blitz-radar';
import { BattleRules } from './battle-rules';
import { BlitzState } from './blitz-state';

@Component({
  selector: 'app-blitz-arena',
  imports: [AvatarComponent, StudyIcon, BlitzRadar, BattleRules, TimeFormatPipe],
  templateUrl: './blitz-arena.html',
  styleUrl: './blitz-arena.css',
})
export class BlitzArena {
  readonly state = input.required<BlitzState>();
  readonly name = input.required<string>();
  readonly avatar = input<string>();
  readonly course = input.required<string>();
  readonly elapsed = input.required<number>();
  readonly countdown = input.required<number | null>();
  readonly canAct = input.required<boolean>();
  readonly cancel = output<void>();
}
