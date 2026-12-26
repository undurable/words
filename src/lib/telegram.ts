/**
 * The opt-in Telegram archive (spec §10, M5): requests to the Bot API,
 * built here and sent by the platform. Only "simple" CORS requests work:
 * api.telegram.org answers preflights with 501, so bodies are FormData and
 * no custom header is ever set.
 */

/** `chatName` is only for showing the link: the chat's title, as found. */
export type TelegramConfig = { token: string; chatId: string; chatName?: string };

/** The outcome of one send, as the outbox needs it. */
export type SendOutcome = 'sent' | 'retry' | 'config';

const API = 'https://api.telegram.org';

/**
 * A pasted token, cleaned: no whitespace anywhere (copies from a phone can
 * break the line) and no `bot` left in front from a Bot API URL.
 */
export function cleanToken(token: string): string {
  return token.replace(/\s+/g, '').replace(/^bot(?=\d)/, '');
}

/** Bot tokens look like `123456789:AA…` (35 characters after the colon). */
export function validToken(token: string): boolean {
  return /^\d{5,}:[A-Za-z0-9_-]{30,}$/.test(cleanToken(token));
}

/** A numeric chat id (channels and groups are negative) or a public `@name`. */
export function validChatId(chatId: string): boolean {
  return /^(-?\d+|@[A-Za-z][A-Za-z0-9_]{4,})$/.test(chatId.trim());
}

export function normalizeConfig(config: TelegramConfig): TelegramConfig {
  const next: TelegramConfig = { token: cleanToken(config.token), chatId: config.chatId.trim() };
  const name = config.chatName?.trim();
  if (name) next.chatName = name;
  return next;
}

export type TelegramRequest = { url: string; body: FormData };

/** A read-only call: a plain GET, parameters in the query (never the text). */
export type ReadRequest = { url: string };

/** What a read-only call returned: the HTTP status (or no network) and the JSON. */
export type ApiAnswer = { status: number | 'network'; json: unknown };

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

/** Checks a token before linking: who the bot is. */
export function getMeRequest(token: string): ReadRequest {
  return { url: `${API}/bot${cleanToken(token)}/getMe` };
}

/**
 * The messages the bot has received (kept by Telegram for 24 hours), to find
 * the chat the user just wrote from. No offset: nothing is marked as read.
 */
export function getUpdatesRequest(token: string): ReadRequest {
  const query = new URLSearchParams({ timeout: '0', allowed_updates: JSON.stringify(['message', 'edited_message', 'channel_post', 'my_chat_member']) });
  return { url: `${API}/bot${cleanToken(token)}/getUpdates?${query}` };
}

/** Telegram's own words when it refuses a call, if it gave any. */
export function descriptionFrom(json: unknown): string | undefined {
  const raw = (json as { description?: unknown } | null)?.description;
  return typeof raw === 'string' && raw ? raw : undefined;
}

/** The bot's public user name, from a getMe answer; null if absent. */
export function botFrom(json: unknown): string | null {
  const result = (json as { result?: { username?: unknown } } | null)?.result;
  return typeof result?.username === 'string' && result.username ? result.username : null;
}

export type ChatKind = 'private' | 'group' | 'channel';
export type FoundChat = { id: string; name: string; kind: ChatKind };

type RawChat = { id?: unknown; type?: unknown; title?: unknown; username?: unknown; first_name?: unknown; last_name?: unknown };

function chatOf(raw: RawChat | undefined): FoundChat | null {
  if (!raw || (typeof raw.id !== 'number' && typeof raw.id !== 'string')) return null;
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const person = [str(raw.first_name), str(raw.last_name)].filter(Boolean).join(' ');
  const handle = str(raw.username) ? `@${str(raw.username)}` : '';
  const name = str(raw.title) || person || handle || String(raw.id);
  const kind: ChatKind = raw.type === 'channel' ? 'channel' : raw.type === 'private' ? 'private' : 'group';
  return { id: String(raw.id), name, kind };
}

/**
 * The chats a getUpdates answer mentions, newest first and each once: private
 * chats with the bot, and the groups and channels it was added to or posted in.
 */
export function chatsFrom(json: unknown): FoundChat[] {
  const updates = (json as { result?: unknown } | null)?.result;
  if (!Array.isArray(updates)) return [];
  const seen = new Set<string>();
  const found: FoundChat[] = [];
  for (const u of [...updates].reverse() as Record<string, { chat?: RawChat } | undefined>[]) {
    const raw = u.message?.chat ?? u.edited_message?.chat ?? u.channel_post?.chat ?? u.my_chat_member?.chat;
    const chat = chatOf(raw);
    if (chat && !seen.has(chat.id)) {
      seen.add(chat.id);
      found.push(chat);
    }
  }
  return found;
}

/** Why Telegram refused the test message, read from its `description`. */
export type Refusal = 'token' | 'start' | 'chat' | 'rights' | 'other';

export type LinkResult = { outcome: SendOutcome; refusal?: Refusal; detail?: string };

/** Turns the answer to the test message into what the user must fix. */
export function linkResultFrom(answer: ApiAnswer): LinkResult {
  const outcome = classify(answer.status);
  if (outcome !== 'config') return { outcome };
  const raw = (answer.json as { description?: unknown } | null)?.description;
  const detail = typeof raw === 'string' ? raw : undefined;
  const d = (detail ?? '').toLowerCase();
  const refusal: Refusal =
    answer.status === 401 || answer.status === 404 || d.includes('unauthorized')
      ? 'token'
      : /can't initiate|blocked by the user|user is deactivated/.test(d)
        ? 'start'
        : /not enough rights|administrator|not a member|kicked|have no rights|need_rights/.test(d)
          ? 'rights'
          : d.includes('chat not found')
            ? 'chat'
            : 'other';
  return { outcome, refusal, detail };
}
