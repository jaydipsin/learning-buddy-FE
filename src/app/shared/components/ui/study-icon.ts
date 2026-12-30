import { Component, input } from '@angular/core';

const paths = {
  home: 'm3 10 9-7 9 7 M5 9v12h5v-7h4v7h5V9',
  bolt: 'm13 2-9 12h7l-1 8 10-13h-7z',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  check: 'm4 12 5 5L20 6',
  play: 'm6 4 13 8-13 8z',
  layers: 'm12 2 10 5-10 5L2 7z M3 12l9 5 9-5 M3 17l9 5 9-5',
  folder: 'M3 6h7l2 2h9v12H3z',
  users: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M17 4a4 4 0 0 1 0 7 M19 15a4 4 0 0 1 3 4v2',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 8-3 10h18c0-2-3-3-3-10z M10 21a2.5 2.5 0 0 0 4 0',
  menu: 'M3 6h18M3 12h18M3 18h18',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z M15 15l6 6',
  close: 'm6 6 12 12M18 6 6 18',
  cards: 'm3 7 12-4 4 12 M8 9h13v12H8z M11 13h7m-7 4h4',
  bank: 'M4 6h16a1 1 0 0 1 1 1v13H3V7a1 1 0 0 1 1-1z M9 6V3h6v3 M3 11h18 M10 11v2h4v-2',
  right: 'm9 5 7 7-7 7',
  crown: 'm2 6 6 4 4-7 4 7 6-4-3 12H5z M6 21h12',
  controller: 'M7 6h10c3 0 4 4 5 10 .5 4-2 5-5 1l-1-1H8l-1 1c-3 4-5.5 3-5-1C3 10 4 6 7 6z M6 11h5m-2.5-2.5v5 M16 10h.1 M19 13h.1',
  book: 'M12 6c-3-2-6-2.5-9-2v14c3-.5 6 0 9 2 3-2 6-2.5 9-2V4c-3-.5-6 0-9 2zm0 0v14',
  dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  papers: 'M8 3h9l3 3v13H8z M16 3v5h4 M5 7H3v15h13 M11 11h6m-6 4h4',
  chat: 'M20 14a3 3 0 0 1-3 3H9l-5 4v-4a3 3 0 0 1-2-3V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3z M7 8h8m-8 4h5',
  chart: 'M4 3v17h17 M8 15v-4m5 4V7m5 8v-6',
  score: 'M7 3h9l3 3v15H5V3z M14 3v5h5 M8 14l3 3 5-6',
  target: 'M20.5 10a9 9 0 1 1-6.5-6.5 M16.5 11a5 5 0 1 1-4-4 M12 12l8-8m0-2v3h3',
  trophy: 'M7 3h10v5c0 4-2 6-5 7-3-1-5-3-5-7z M7 5H3v2c0 3 2 5 5 5m9-7h4v2c0 3-2 5-5 5m-4 3v4m-4 2h8',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v6l4 2',
  calendar: 'M3 6h18v15H3z M7 3v5m10-5v5M3 11h18',
  medal: 'M7 2h10l-3 6h-4L7 2z M12 8a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M12 12v6',
  flame: 'M13 2c1 5-2 6-2 9 2 0 3-2 4-4 3 3 4 5 4 8a7 7 0 1 1-14 0c0-3 1-5 3-7 0 2 1 3 2 3 0-4 3-5 3-9z',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  moon: 'M20.5 14a9 9 0 0 1-11-11A9 9 0 1 0 20.5 14z',
  down: 'm6 9 6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  spark: 'm12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z',
} as const;

export type StudyIconName = keyof typeof paths;

@Component({
  selector: 'app-study-icon',
  host: { 'aria-hidden': 'true' },
  template: `<svg viewBox="0 0 24 24" fill="var(--icon-fill, none)" stroke="currentColor" stroke-width="1.7"
    stroke-linejoin="round" stroke-linecap="round" focusable="false"><path [attr.d]="paths[name()]" /></svg>`,
  styles: [`:host { display: inline-flex; flex: none; width: var(--icon-size, var(--icon-md)); aspect-ratio: 1; }
    svg { width: 100%; height: 100%; }`],
})
export class StudyIcon {
  readonly name = input.required<StudyIconName>();
  protected readonly paths = paths;
}
