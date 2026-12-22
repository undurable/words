/**
 * The opt-in Telegram archive (spec §10, M5): requests to the Bot API,
 * built here and sent by the platform. Only "simple" CORS requests work:
 * api.telegram.org answers preflights with 501, so bodies are FormData and
 * no custom header is ever set.
 */

export type TelegramConfig = { token: string; chatId: string };

/** The outcome of one send, as the outbox needs it. */
export type SendOutcome = 'sent' | 'retry' | 'config';

const API = 'https://api.telegram.org';

/** Bot tokens look like `123456789:AA…` (35 characters after the colon). */
export function validToken(token: string): boolean {
  return /^\d{5,}:[A-Za-z0-9_-]{30,}$/.test(token.trim());
}

/** A numeric chat id (channels and groups are negative) or a public `@name`. */
export function validChatId(chatId: string): boolean {
  return /^(-?\d+|@[A-Za-z][A-Za-z0-9_]{4,})$/.test(chatId.trim());
}

export function normalizeConfig(config: TelegramConfig): TelegramConfig {
  return { token: config.token.trim(), chatId: config.chatId.trim() };
}

export type TelegramRequest = { url: string; body: FormData };

/** The session as a `.md` document: no 4096-character message limit. */
export function sendDocumentRequest(
  config: TelegramConfig,
  file: { name: string; content: string; type: string },
  caption: string,
): TelegramRequest {
  const { token, chatId } = normalizeConfig(config);
  const body = new FormData();
  body.append('chat_id', chatId);
  body.append('caption', caption.slice(0, 1024));
  body.append('document', new Blob([file.content], { type: file.type }), file.name);
  return { url: `${API}/bot${token}/sendDocument`, body };
}

/** A plain message, used to check the link when the user connects. */
export function sendMessageRequest(config: TelegramConfig, text: string): TelegramRequest {
  const { token, chatId } = normalizeConfig(config);
  const body = new FormData();
  body.append('chat_id', chatId);
  body.append('text', text.slice(0, 4096));
  return { url: `${API}/bot${token}/sendMessage`, body };
}

/**
 * Network failures, rate limits and server errors are worth retrying.
 * A wrong token or chat id is not: the user has to fix the link.
 */
export function classify(status: number | 'network'): SendOutcome {
  if (status === 'network') return 'retry';
  if (status >= 200 && status < 300) return 'sent';
  if (status === 429 || status >= 500) return 'retry';
  return 'config';
}

/** The caption under the document: the file's own heading. */
export function captionFor(content: string): string {
  const first = content.split('\n', 1)[0] ?? '';
  return first.replace(/^#\s+/, '');
}
