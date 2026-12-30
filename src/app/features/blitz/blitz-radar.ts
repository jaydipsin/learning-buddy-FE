import { Component } from '@angular/core';

@Component({
  selector: 'app-blitz-radar',
  template: '<i></i><b>VS</b>',
  styles: `
    :host { display: grid; place-items: center; position: relative; width: 100%; max-width: 160px;
      aspect-ratio: 1; justify-self: center; color: var(--color-primary); }
    :host::before,:host::after,i { content: ''; position: absolute; inset: 7%; border: 2px solid var(--color-primary-border); border-radius: 50%; }
    i { inset: 22%; border-color: var(--color-primary); opacity: .5; }
    b { display: grid; place-items: center; width: 55%; aspect-ratio: 1; position: relative; border-radius: 50%; background: var(--color-surface); box-shadow: 0 0 26px rgba(var(--color-primary-rgb), .28); font: italic 800 36px var(--font-heading); }
    @media (max-width: 620px) { b { font-size: 18px; width: 65%; } }
    @media (prefers-reduced-motion: no-preference) {
      :host::before,:host::after { animation: pulse 2.4s ease-out infinite; }
      :host::after { animation-delay: -1.2s; }
      i { border-top-color: transparent; animation: orbit 5s linear infinite; }
      b { animation: glow 2s ease-in-out infinite alternate; }
      @keyframes pulse { from { transform: scale(.55); opacity: .9; } to { transform: scale(1.2); opacity: 0; } }
      @keyframes orbit { to { transform: rotate(1turn); } }
      @keyframes glow { to { transform: scale(1.06); } }
    }
  `,
})
export class BlitzRadar {}
