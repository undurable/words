/**
 * Thin seam for platform features (spec §13), so a native shell can
 * replace the web implementations without touching the app.
 * M2 may add notifications here.
 */
export interface Platform {
  /** Save a text file on the device. Must not use the network. */
  saveTextFile(name: string, content: string, type?: string): Promise<void>;
  /** Put text on the system clipboard. Rejects if the platform refuses. */
  copyText(text: string): Promise<void>;
  /** Keep the screen on. Resolves to a release function; never rejects. */
  keepAwake(): Promise<() => void>;
  /** Ask the platform not to evict local data. Never rejects. */
  persistStorage(): Promise<boolean>;
}

type WakeLockSentinelLike = { release(): Promise<void> };

export const webPlatform: Platform = {
  async saveTextFile(name, content, type = 'text/plain;charset=utf-8') {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Some browsers read the URL after click() returns.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },

  async copyText(text) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    // Older browsers and non-secure contexts: a hidden textarea and execCommand.
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    el.remove();
    if (!ok) throw new Error('copy refused');
  },

  async keepAwake() {
    try {
      const wakeLock = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> } }).wakeLock;
      if (!wakeLock) return () => {};
      const sentinel = await wakeLock.request('screen');
      return () => void sentinel.release().catch(() => {});
    } catch {
      return () => {}; // Spec §6: fail silently.
    }
  },

  async persistStorage() {
    try {
      return (await navigator.storage?.persist?.()) ?? false;
    } catch {
      return false;
    }
  },
};

export const platform: Platform = webPlatform;
