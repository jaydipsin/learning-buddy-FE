import { Component, input } from '@angular/core';
import { AvatarComponent, StudyIcon } from '../../shared/components/ui';

@Component({
  selector: 'app-blitz-contender',
  imports: [AvatarComponent, StudyIcon],
  host: { '[class.winner]': 'winner()' },
  template: `
    <app-avatar [name]="name()" [imageUrl]="avatar()" size="md" />
    <div><strong>{{ name() }}</strong><small>{{ winner() ? 'Winner' : label() }}</small></div>
    <b>{{ score() }} / {{ total() }}</b>
    @if (winner()) { <app-study-icon class="crown" name="crown" /> }
  `,
  styles: `
    :host { min-width: 0; position: relative; background: #f7f3ff; color: #21183b; border: 2px solid #bda9e3; border-radius: 14px;
      display: flex; align-items: center; gap: 10px; padding: 15px; text-align: left; }
    :host(.winner) { border-color: #c7eb75; background: #f1fbd8; }
    strong,small { display: block; }
    strong,b { font: 750 15px var(--font-heading); }
    strong { overflow-wrap: anywhere; }
    small { font-size: 11px; color: #525067; margin-top: 3px; }
    b { margin-left: auto; white-space: nowrap; }
    .crown { position: absolute; top: -14px; left: 18px; color: #854b03; background: #ffe998; border-radius: 6px; padding: 2px; transform: rotate(-9deg); }
    @media(max-width: 560px) { :host { padding: 12px 8px; min-height: 112px; flex-direction: column; align-items: center; justify-content: center; gap: 5px; text-align: center; }
      b { margin: 0; } .crown { left: calc(50% - 24px); } }
  `,
})
export class BlitzContender {
  readonly name = input.required<string>();
  readonly avatar = input<string>();
  readonly label = input.required<string>();
  readonly score = input.required<number>();
  readonly total = input.required<number>();
  readonly winner = input(false);
}
