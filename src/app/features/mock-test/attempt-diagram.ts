import { HttpClient } from '@angular/common/http';
import { Component, effect, inject, input, output, signal } from '@angular/core';
import { timeout } from 'rxjs';
import { BASE_BACKEND_URL } from '../../../enviroment/enviroment';

@Component({
  selector: 'app-attempt-diagram',
  template: `
    @if (imageUrl(); as url) {
      <a [href]="url" target="_blank" rel="noopener noreferrer">
        <img [src]="url" [alt]="description()" (load)="availabilityChange.emit(true)" (error)="imageFailed()" />
        <span>Open full-size image</span>
      </a>
    } @else if (failed()) {
      <p role="alert">The question image could not be loaded.</p>
      <button class="btn-secondary" type="button" (click)="retry.set(retry() + 1)">Retry image</button>
    } @else {
      <p role="status">Loading question image…</p>
    }
  `,
  styles: [`
    :host { display: block; }
    a { display: grid; justify-items: center; gap: var(--space-2); color: var(--color-primary-text); }
    img { display: block; max-width: 100%; height: auto; border-radius: var(--radius-sm); }
    p { margin: 0; color: var(--color-text-muted); }
    button { margin-top: var(--space-2); }
  `],
})
export class AttemptDiagram {
  private readonly http = inject(HttpClient);
  readonly attemptId = input.required<string>();
  readonly ref = input.required<string>();
  readonly description = input('Question image');
  readonly availabilityChange = output<boolean>();
  readonly imageUrl = signal<string | null>(null);
  readonly failed = signal(false);
  readonly retry = signal(0);

  constructor() {
    effect(onCleanup => {
      this.retry();
      const attemptId = this.attemptId();
      const path = /^\/media\/pyq\/([a-z0-9_-]+\/q\d+-asset-\d+-[a-f0-9]{10}\.png)$/i.exec(this.ref())?.[1];
      this.imageUrl.set(null);
      this.failed.set(false);
      this.availabilityChange.emit(false);
      if (!attemptId || !path) {
        this.failed.set(true);
        return;
      }

      let objectUrl: string | null = null;
      const request = this.http.get(
        `${BASE_BACKEND_URL}/api/test/attempts/${encodeURIComponent(attemptId)}/diagrams/${path}`,
        { responseType: 'blob' },
      ).pipe(timeout(10000)).subscribe({
        next: blob => {
          objectUrl = URL.createObjectURL(blob);
          this.imageUrl.set(objectUrl);
        },
        error: () => this.failed.set(true),
      });
      onCleanup(() => {
        request.unsubscribe();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      });
    });
  }

  imageFailed(): void {
    this.imageUrl.set(null);
    this.failed.set(true);
    this.availabilityChange.emit(false);
  }
}
