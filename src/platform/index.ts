import { classify, linkResultFrom, type ApiAnswer, type LinkResult, type ReadRequest, sendDocumentRequest, sendMessageRequest, type SendOutcome, type TelegramConfig, type TelegramRequest } from '../lib/telegram';

/**
 * Thin seam for platform features (spec §13), so a native shell can
 * replace the web implementations without touching the app.
 * M2 may add notifications here.
 */
export interface Platform {
  /** Save a text file on the device. Must not use the network. */
  saveTextFile(name: string, content: string, type?: string): Promise<void>;
  /**
   * Let the user pick a text file on the device. Resolves to the file, or to
   * null when the picker is dismissed. Needs a user gesture; never rejects.
   */
  openTextFile(accept: string): Promise<File | null>;
  /** True when the system share sheet is available (mostly phones). */
  canShare(): boolean;
  /**
   * Hand the session to the system share sheet (Telegram, mail, notes...).
   * Sends it as a file when the platform takes files, else as text. The file
   * must be of a type browsers share: `.txt` is, `.md` is not (`asPlainText`).
   * The app itself makes no network request. Needs a user gesture.
   */
  share(file: { name: string; content: string; type: string }, title: string): Promise<'shared' | 'cancelled' | 'failed'>;
  /**
   * The opt-in archive (M5). The only network requests the app makes, and
   * only once the user has linked a bot. Never rejects.
   */
  channel: {
    sendFile(config: TelegramConfig, file: { name: string; content: string; type: string }, caption: string): Promise<SendOutcome>;
    sendMessage(config: TelegramConfig, text: string): Promise<SendOutcome>;
    /** The test message on linking, with Telegram's reason if it refuses. */
    sendTest(config: TelegramConfig, text: string): Promise<LinkResult>;
    /**
     * A read-only Bot API call (getMe, getUpdates) while the user links a
     * bot, only on their press. Never rejects.
     */
    ask(request: ReadRequest | TelegramRequest): Promise<ApiAnswer>;
  };
  /** Put text on the system clipboard. Rejects if the platform refuses. */
  copyText(text: string): Promise<void>;
  /** Keep the screen on. Resolves to a release function; never rejects. */
  keepAwake(): Promise<() => void>;
  /** Ask the platform not to evict local data. Never rejects. */
  persistStorage(): Promise<boolean>;
  /** Fill the screen, hiding browser and system bars. */
  fullscreen: {
    /** False on iPhone, where web pages cannot go full screen. */
    supported(): boolean;
    active(): boolean;
    /** Needs a user gesture. Never rejects. */
    toggle(): Promise<void>;
    /** Also reports exits the app did not ask for (Esc, back gesture). */
    onChange(listener: () => void): () => void;
  };
}

async function post({ url, body }: TelegramRequest): Promise<SendOutcome> {
  try {
    // FormData and no headers: a simple request, with no CORS preflight.
    const res = await fetch(url, { method: 'POST', body, credentials: 'omit', referrerPolicy: 'no-referrer' });
    return classify(res.status);
  } catch {
    return classify('network');
  }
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

  openTextFile(accept) {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true });
      input.addEventListener('cancel', () => resolve(null), { once: true });
      input.click();
    });
  },

  canShare: () => typeof navigator.share === 'function',

  async share(file, title) {
    if (typeof navigator.share !== 'function') return 'failed';
    let data: ShareData = { title, text: file.content };
    try {
      const asFile = new File([file.content], file.name, { type: file.type.split(';')[0] });
      if (navigator.canShare?.({ files: [asFile] })) data = { title, files: [asFile] };
    } catch {
      // No File constructor or no file sharing: fall back to text.
    }
    try {
      await navigator.share(data);
      return 'shared';
    } catch (e) {
      return e instanceof DOMException && e.name === 'AbortError' ? 'cancelled' : 'failed';
    }
  },

  channel: {
    sendFile: (config, file, caption) => post(sendDocumentRequest(config, file, caption)),
    sendMessage: (config, text) => post(sendMessageRequest(config, text)),
    sendTest: async (config, text) => linkResultFrom(await webPlatform.channel.ask(sendMessageRequest(config, text))),
    async ask(request) {
      const body = 'body' in request ? request.body : undefined;
      try {
        // A GET for reads, a FormData POST for the test message: both simple requests.
        const res = await fetch(request.url, { method: body ? 'POST' : 'GET', body, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
        return { status: res.status, json: await res.json().catch(() => null) };
      } catch {
        return { status: 'network', json: null };
      }
    },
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

  fullscreen: {
    supported: () => document.fullscreenEnabled === true,
    active: () => document.fullscreenElement !== null && document.fullscreenElement !== undefined,
    async toggle() {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      } catch {
        // Refused: the page stays as it is.
      }
    },
    onChange(listener) {
      document.addEventListener('fullscreenchange', listener);
      return () => document.removeEventListener('fullscreenchange', listener);
    },
  },
};

export const platform: Platform = webPlatform;
