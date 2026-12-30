import { Component, input } from '@angular/core';
import { StudyIcon } from '../../shared/components/ui';

@Component({
  selector: 'app-blitz-hero',
  imports: [StudyIcon],
  template: `
    <div class="copy">
      <span class="badge-minimal"><app-study-icon name="bolt" />Competitive Quiz Battle</span>
      <h1><app-study-icon name="bolt" />Blitz</h1>
      <strong>Real-time 1v1 quiz battle.</strong>
      @if (!compact()) { <p>Test your knowledge, challenge real opponents and improve your accuracy.</p> }
    </div>
    <img src="/blitz/banner.webp" width="1440" height="720" alt="" fetchpriority="high" />
  `,
  styleUrl: './blitz-hero.css',
  host: { '[class.compact]': 'compact()' },
})
export class BlitzHero {
  readonly compact = input(false);
}
