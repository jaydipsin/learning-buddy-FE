export const moodAvatars = [
  { label: 'Naughty', url: '/assets/avatars/naughty.webp' },
  { label: 'Surprised', url: '/assets/avatars/surprised.webp' },
  { label: 'Happy', url: '/assets/avatars/happy.webp' },
  { label: 'Sad', url: '/assets/avatars/sad.webp' },
  { label: 'Angry', url: '/assets/avatars/angry.webp' },
] as const;

export const defaultAvatar = '/assets/avatars/happy.webp';

export function isMoodAvatar(value?: string | null): boolean {
  return moodAvatars.some(mood => mood.url === value);
}

// Older profiles stored animal emoji. Only load bundled avatars or existing web photos.
export function avatarSource(value?: string | null): string {
  return value && (isMoodAvatar(value) || /^https?:\/\//i.test(value)) ? value : defaultAvatar;
}
