import {
  AfterViewInit, ChangeDetectionStrategy, Component, DestroyRef, ElementRef,
  computed, inject, model, OnInit, signal, viewChild,
} from '@angular/core';
import { moodAvatars, isMoodAvatar } from './mood-avatars';
import { AvatarComponent } from './avatar';
import { StudyIcon } from '../study-icon';

@Component({
  selector: 'app-mood-picker',
  imports: [StudyIcon, AvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mood-picker.html',
  styleUrl: './mood-picker.css',
})
export class MoodPicker implements OnInit, AfterViewInit {
  readonly value = model.required<string>();
  readonly track = viewChild.required<ElementRef<HTMLDivElement>>('track');
  private readonly destroyRef = inject(DestroyRef);
  private readonly photo = signal('');
  readonly options = computed(() => this.photo()
    ? [{ label: 'Current photo', url: this.photo() }, ...moodAvatars]
    : moodAvatars);
  readonly selected = computed(() => this.options().findIndex(item => item.url === this.value()));

  ngOnInit(): void {
    if (!isMoodAvatar(this.value())) this.photo.set(this.value());
  }

  ngAfterViewInit(): void {
    const track = this.track().nativeElement;
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => this.center(this.selected(), false));
    observer.observe(track);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  select(index: number, focus = false): void {
    const item = this.options()[index];
    if (!item) return;
    this.value.set(item.url);
    if (focus) this.track().nativeElement.querySelectorAll('button')[index]?.focus({ preventScroll: true });
    this.center(index, true);
  }

  onKey(event: KeyboardEvent): void {
    const last = this.options().length - 1;
    const current = this.selected();
    const position = {
      ArrowLeft: Math.max(0, current - 1), ArrowRight: Math.min(last, current + 1),
      Home: 0, End: last,
    }[event.key];
    if (position === undefined) return;
    event.preventDefault();
    this.select(position, true);
  }

  onScroll(): void {
    const track = this.track().nativeElement;
    if (track.scrollWidth <= track.clientWidth) return;
    const middle = track.scrollLeft + track.clientWidth / 2;
    const buttons = Array.from(track.querySelectorAll('button'));
    const nearest = buttons.findIndex(button =>
      Math.abs(button.offsetLeft + button.offsetWidth / 2 - middle) <= button.offsetWidth / 2);
    if (nearest >= 0 && nearest !== this.selected()) this.value.set(this.options()[nearest].url);
  }

  private center(index: number, animate: boolean): void {
    const track = this.track().nativeElement;
    const button = track.querySelectorAll('button')[index];
    if (!button || track.scrollWidth <= track.clientWidth) return;
    const left = button.offsetLeft + (button.offsetWidth - track.clientWidth) / 2;
    track.scrollTo({ left, behavior: animate && !matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'smooth' : 'instant' });
  }
}
