import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

// Only normalize characters that already encode a raised or lowered position.
// A guess like "CO2 -> CO₂" would also change ordinary identifiers and numbers.
function studyRuns(source: string) {
  const notation = /([⁰¹²³⁴⁵⁶⁷⁸⁹]+)([₀-₉]+)([A-Z][a-z]?)|([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱᴬᴮᵗʰ]+)|([₀-₉₊₋₌₍₎ₐ-ₜᵢᵣᵦ]+)|([a-zA-Z])([\u0302\u0305])|([⇌→])/gu;
  const runs = [];
  let start = 0;
  for (const match of source.matchAll(notation)) {
    if (start < match.index) runs.push({ text: source.slice(start, match.index) });
    const [, mass, atomic, element, raised, lowered, base, accent, arrow] = match;
    if (mass) {
      runs.push({ mass: mass.normalize('NFKC'), atomic: atomic.normalize('NFKC'), element });
    } else if (raised) {
      runs.push({ raised: raised.normalize('NFKC') });
    } else if (lowered) {
      runs.push({ lowered: lowered.normalize('NFKC') });
    } else if (arrow) {
      runs.push({ arrow });
    } else {
      runs.push({ base, hat: accent === '\u0302' });
    }
    start = match.index + match[0].length;
  }
  if (start < source.length) runs.push({ text: source.slice(start) });
  return runs;
}

@Component({
  selector: 'app-study-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (run of runs(); track $index) {
      @if (run.mass) {
        <span class="nuclide"><span class="isotope"><sup>{{ run.mass }}</sup><sub>{{ run.atomic }}</sub></span>{{ run.element }}</span>
      } @else if (run.raised) {
        <sup>{{ run.raised }}</sup>
      } @else if (run.lowered) {
        <sub>{{ run.lowered }}</sub>
      } @else if (run.arrow) {
        <wbr>{{ run.arrow }}<wbr>
      } @else if (run.base) {
        <span role="math" [attr.aria-label]="run.base + (run.hat ? ' hat' : ' bar')"
          [class]="run.hat ? 'hat' : 'bar'">{{ run.base }}</span>
      } @else {
        <ng-container>{{ run.text }}</ng-container>
      }
    }
  `,
  styles: `
    :host {
      font-family: var(--font-study);
      font-synthesis: none;
      letter-spacing: normal;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }
    /* Explicit offsets override the global reset without stretching the line box. */
    sup, sub {
      font-size: var(--text-script);
      line-height: 0;
      position: static;
    }
    sup { vertical-align: 0.45em; }
    sub { vertical-align: -0.24em; }
    /* A combining overbar can look like a separate minus in a fallback font. */
    .bar { text-decoration: overline; text-decoration-skip-ink: none; }
    .hat { position: relative; }
    .hat::before {
      content: 'ˆ';
      position: absolute;
      inset: -0.23em 0 auto;
      line-height: normal;
      text-align: center;
    }
    .nuclide { white-space: nowrap; }
    .isotope {
      display: inline-grid;
      text-align: end;
      vertical-align: middle;
    }
    .isotope :is(sup, sub) { line-height: 0.94; }
  `,
})
export class StudyText {
  readonly text = input.required<string>();
  // Timer ticks don't need to parse the question again.
  protected readonly runs = computed(() => studyRuns(this.text()));
}
