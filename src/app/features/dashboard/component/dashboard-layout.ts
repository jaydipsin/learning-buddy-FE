import { NgTemplateOutlet } from '@angular/common';
import { Component, TemplateRef, input } from '@angular/core';

interface DashboardSections {
  practice: TemplateRef<unknown>;
  metrics: TemplateRef<unknown>;
  subjects: TemplateRef<unknown>;
  topics: TemplateRef<unknown>;
  nextSteps: TemplateRef<unknown>;
  record: TemplateRef<unknown>;
  mentor: TemplateRef<unknown>;
}

@Component({
  selector: 'app-dashboard-desktop',
  imports: [NgTemplateOutlet],
  template: `
    <ng-container [ngTemplateOutlet]="sections().metrics" />
    <div class="columns">
      <div class="stack">
        <ng-container [ngTemplateOutlet]="sections().record" />
        <ng-container [ngTemplateOutlet]="sections().subjects" />
        <ng-container [ngTemplateOutlet]="sections().topics" />
      </div>
      <aside class="stack" aria-label="Performance and study help">
        <ng-container [ngTemplateOutlet]="sections().practice" />
        <ng-container [ngTemplateOutlet]="sections().mentor" />
        <ng-container [ngTemplateOutlet]="sections().nextSteps" />
      </aside>
    </div>`,
  styles: [`
    :host { display: grid; gap: var(--space-5); }
    .columns { display: grid; grid-template-columns: minmax(0, 2.15fr) minmax(0, 1fr); gap: var(--space-5); }
    .stack { display: grid; align-content: start; gap: var(--space-5); min-width: 0; }
  `],
})
export class DashboardDesktop {
  readonly sections = input.required<DashboardSections>();
}

@Component({
  selector: 'app-dashboard-mobile',
  imports: [NgTemplateOutlet],
  template: `
    <ng-container [ngTemplateOutlet]="sections().practice" />
    <ng-container [ngTemplateOutlet]="sections().metrics" />
    <ng-container [ngTemplateOutlet]="sections().record" />
    <ng-container [ngTemplateOutlet]="sections().subjects" />
    <ng-container [ngTemplateOutlet]="sections().topics" />
    <ng-container [ngTemplateOutlet]="sections().nextSteps" />
    <ng-container [ngTemplateOutlet]="sections().mentor" />`,
  styles: [`:host { display: grid; gap: var(--space-4); }`],
})
export class DashboardMobile {
  readonly sections = input.required<DashboardSections>();
}
