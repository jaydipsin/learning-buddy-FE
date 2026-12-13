import { afterRenderEffect, Directive, ElementRef, inject, input } from '@angular/core';
import type { gsap } from 'gsap';

@Directive({ selector: '[appDashboardMotion]' })
export class DashboardMotion {
  readonly content = input.required<unknown>({ alias: 'appDashboardMotion' });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    afterRenderEffect(cleanup => {
      this.content();
      const element = this.host.nativeElement;
      const preference = matchMedia('(prefers-reduced-motion: no-preference)');
      let generation = 0;
      let context: gsap.Context | undefined;
      const animate = async () => {
        const version = ++generation;
        context?.revert();
        if (!preference.matches) return;
        const { gsap } = await import('gsap');
        if (generation !== version) return;
        context = gsap.context(() => {
          const fills = element.querySelectorAll('.clean-progress-fill');
          if (fills.length) gsap.from(fills, {
            scaleX: 0, transformOrigin: 'left', duration: 0.5, ease: 'power2.out', clearProps: 'transform,transformOrigin',
          });
          const line = element.querySelector('[data-score-curve]');
          if (line) gsap.fromTo(line, { strokeDasharray: 1, strokeDashoffset: 1 }, {
            strokeDashoffset: 0, duration: 0.75, ease: 'power2.out', clearProps: 'strokeDasharray,strokeDashoffset',
          });
          const chat = element.querySelector('.chat-panel');
          if (chat) gsap.from(chat, { y: 8, opacity: 0.7, duration: 0.24, clearProps: 'transform,opacity' });
        }, element);
      };
      const update = () => { void animate().catch(() => { /* All content is visible without motion. */ }); };
      preference.addEventListener('change', update);
      update();
      cleanup(() => {
        ++generation;
        preference.removeEventListener('change', update);
        context?.revert();
      });
    });
  }
}
