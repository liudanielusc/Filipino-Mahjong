// Haptics through Capacitor (native on iOS; navigator.vibrate on the web where supported).

import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export type Buzz = 'light' | 'medium' | 'success';

export function buzz(kind: Buzz): void {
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
