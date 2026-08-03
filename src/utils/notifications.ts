// Audio & Browser Desktop Notifications Helper for InkGuard Studio

/** Play a pleasant Web Audio completion chime */
export function playCompletionChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    
    // First note
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
    gain1.gain.setValueAtTime(0.15, ctx.currentTime);
    gain1.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(ctx.currentTime);
    osc1.stop(ctx.currentTime + 0.25);

    // Second higher note
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(659.25, ctx.currentTime + 0.12); // E5
    gain2.gain.setValueAtTime(0.2, ctx.currentTime + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);

    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(ctx.currentTime + 0.12);
    osc2.stop(ctx.currentTime + 0.45);
  } catch (err) {
    console.warn('[Notifications] Could not play audio chime:', err);
  }
}

/** Check if desktop notifications are supported */
export function isDesktopNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

/** Get current notification permission */
export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isDesktopNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

/** Request notification permission from user */
export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isDesktopNotificationSupported()) return 'unsupported';
  try {
    const permission = await Notification.requestPermission();
    return permission;
  } catch (err) {
    console.warn('[Notifications] Error requesting permission:', err);
    return Notification.permission;
  }
}

/** Trigger system desktop notification if permitted */
export function sendDesktopNotification(title: string, options?: NotificationOptions): boolean {
  if (!isDesktopNotificationSupported()) return false;
  
  if (Notification.permission === 'granted') {
    try {
      const n = new Notification(title, {
        icon: '/favicon.ico',
        badge: '/favicon.ico',
        tag: 'inkguard_sanitization_finish',
        ...options
      });
      
      n.onclick = () => {
        window.focus();
        n.close();
      };
      return true;
    } catch (err) {
      console.warn('[Notifications] Failed to send desktop notification:', err);
    }
  }
  return false;
}

/** Trigger full completion notification (Chime + Desktop notification) */
export function triggerCompletionNotification(totalCount: number, successCount: number): void {
  // 1. Play audio chime
  playCompletionChime();

  // 2. Send desktop notification
  const title = '✨ Saneamiento Completado — InkGuard Studio';
  const body = successCount === 1 
    ? `Se ha saneado 1 imagen con éxito y sin metadatos.`
    : `Se han saneado ${successCount} de ${totalCount} imágenes con éxito.`;

  sendDesktopNotification(title, { body });
}
