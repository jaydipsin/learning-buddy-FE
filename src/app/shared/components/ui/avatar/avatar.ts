import { Component, Input, ChangeDetectionStrategy, signal } from '@angular/core';
import { avatarSource, defaultAvatar } from './mood-avatars';
import { CommonModule } from '@angular/common';

export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

@Component({
  selector: 'app-avatar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './avatar.html',
  styleUrl: './avatar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarComponent {
  @Input({ required: true }) name = '';
  @Input() imageUrl?: string;
  readonly failedImage = signal<string | undefined>(undefined);

  get source(): string {
    const url = avatarSource(this.imageUrl);
    return url === this.failedImage() ? defaultAvatar : url;
  }

  @Input() size: AvatarSize = 'md';
  @Input() isPremium: boolean = false;
}
