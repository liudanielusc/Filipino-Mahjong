// Haptics through Capacitor, on the native app only. On the web the plugin's fallback lives in a
// lazily loaded chunk that cannot load offline, and iPhone browsers have no vibration API anyway.

import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export type Buzz = 'light' | 'medium' | 'success';

export function buzz(kind: Buzz): void {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const p =
      kind === 'success'
        ? Haptics.notification({ type: NotificationType.Success })
        : Haptics.impact({ style: kind === 'light' ? ImpactStyle.Light : ImpactStyle.Medium });
    void p.catch(() => undefined);
  } catch {
    /* haptics unavailable: ignore */
  }
}
