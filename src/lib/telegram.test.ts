import { describe, expect, it } from 'vitest';
import { botFrom, captionFor, linkResultFrom, chatsFrom, classify, getMeRequest, getUpdatesRequest, normalizeConfig, sendDocumentRequest, sendMessageRequest, validChatId, validToken } from './telegram';

const config = { token: ' 123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw ', chatId: '-1001234567890 ' };

describe('validation', () => {
  it('accepts bot tokens and rejects the rest', () => {
    expect(validToken(config.token)).toBe(true);
    expect(validToken('123456789')).toBe(false);
    expect(validToken('abc:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw')).toBe(false);
    expect(validToken('123456789:short')).toBe(false);
    // Pasted with a line break, or copied from a Bot API URL.
    expect(validToken('123456789:AAHdqTcvCH1vGWJx\nfSeofSAs0K5PALDsaw')).toBe(true);
    expect(validToken('bot123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw')).toBe(true);
    expect(getMeRequest('bot123456789:AAHdq TcvCH1vGWJxfSeofSAs0K5PALDsaw').url).toBe('https://api.telegram.org/bot123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw/getMe');
  });
  it('accepts numeric and @name chat ids', () => {
    expect(validChatId('-1001234567890')).toBe(true);
    expect(validChatId('42')).toBe(true);
    expect(validChatId('@mio_archivio')).toBe(true);
    expect(validChatId('@ab')).toBe(false);
    expect(validChatId('archivio')).toBe(false);
  });
});

describe('requests', () => {
  it('sends the session as a document, trimmed config, file name kept', async () => {
    const file = { name: 'undurable-words-2026-12-22-0930.md', content: '# Undurable Words · 2026-12-22\n\nCiao.\n', type: 'text/markdown;charset=utf-8' };
    const { url, body } = sendDocumentRequest(config, file, 'Undurable Words · 2026-12-22');
    expect(url).toBe('https://api.telegram.org/bot123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw/sendDocument');
    expect(body.get('chat_id')).toBe('-1001234567890');
    expect(body.get('caption')).toBe('Undurable Words · 2026-12-22');
    const doc = body.get('document') as File;
    expect(doc.name).toBe(file.name);
    expect(await doc.text()).toBe(file.content);
  });
  it('caps a test message at the Telegram limit', () => {
    const { url, body } = sendMessageRequest(config, 'x'.repeat(5000));
    expect(url.endsWith('/sendMessage')).toBe(true);
    expect((body.get('text') as string).length).toBe(4096);
  });
});

describe('classify', () => {
  it('retries what may pass later, stops on a broken link', () => {
    expect(classify(200)).toBe('sent');
    expect(classify('network')).toBe('retry');
    expect(classify(429)).toBe('retry');
    expect(classify(502)).toBe('retry');
    expect(classify(401)).toBe('config');
    expect(classify(400)).toBe('config');
    expect(classify(403)).toBe('config');
  });
});

describe('captionFor', () => {
  it('uses the file heading', () => {
    expect(captionFor('# Undurable Words · 2026-12-22\n\ntesto')).toBe('Undurable Words · 2026-12-22');
  });
});

describe('finding the chat', () => {
  it('builds getMe and getUpdates without marking updates as read', () => {
    expect(getMeRequest(config.token).url).toBe('https://api.telegram.org/bot123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw/getMe');
    const url = new URL(getUpdatesRequest(config.token).url);
    expect(url.pathname.endsWith('/getUpdates')).toBe(true);
    expect(url.searchParams.get('offset')).toBeNull();
    expect(JSON.parse(url.searchParams.get('allowed_updates') as string)).toContain('channel_post');
  });
  it('reads the bot name', () => {
    expect(botFrom({ ok: true, result: { id: 1, is_bot: true, username: 'mio_archivio_bot' } })).toBe('mio_archivio_bot');
    expect(botFrom({ ok: false })).toBeNull();
    expect(botFrom(null)).toBeNull();
  });
  it('lists chats newest first, each once, with a readable name', () => {
    const json = {
      ok: true,
      result: [
        { update_id: 1, message: { chat: { id: 42, type: 'private', first_name: 'Ada', last_name: 'Lovelace' } } },
        { update_id: 2, my_chat_member: { chat: { id: -1001234567890, type: 'channel', title: 'Archivio' } } },
        { update_id: 3, channel_post: { chat: { id: -1001234567890, type: 'channel', title: 'Archivio' } } },
        { update_id: 4, message: { chat: { id: -5, type: 'supergroup', title: 'Scrittura' } } },
        { update_id: 5, message: { chat: { id: 42, type: 'private', first_name: 'Ada' } } },
        { update_id: 6, callback_query: {} },
      ],
    };
    expect(chatsFrom(json)).toEqual([
      { id: '42', name: 'Ada', kind: 'private' },
      { id: '-5', name: 'Scrittura', kind: 'group' },
      { id: '-1001234567890', name: 'Archivio', kind: 'channel' },
    ]);
    expect(chatsFrom({ ok: true, result: [] })).toEqual([]);
    expect(chatsFrom({ ok: false })).toEqual([]);
  });
  it('keeps the chat name only when there is one', () => {
    expect(normalizeConfig({ token: ' t ', chatId: ' 1 ', chatName: ' Ada ' })).toEqual({ token: 't', chatId: '1', chatName: 'Ada' });
    expect(normalizeConfig({ token: 't', chatId: '1', chatName: ' ' })).toEqual({ token: 't', chatId: '1' });
  });
});

describe('linkResultFrom', () => {
  const refused = (status: number, description: string) => linkResultFrom({ status, json: { ok: false, error_code: status, description } });
  it('passes successes and retries through', () => {
    expect(linkResultFrom({ status: 200, json: { ok: true } })).toEqual({ outcome: 'sent' });
    expect(linkResultFrom({ status: 'network', json: null })).toEqual({ outcome: 'retry' });
  });
  it('names what to fix from Telegram\'s description', () => {
    expect(refused(401, 'Unauthorized').refusal).toBe('token');
    expect(refused(403, "Forbidden: bot can't initiate conversation with a user").refusal).toBe('start');
    expect(refused(403, 'Forbidden: bot was blocked by the user').refusal).toBe('start');
    expect(refused(400, 'Bad Request: chat not found')).toEqual({ outcome: 'config', refusal: 'chat', detail: 'Bad Request: chat not found' });
    expect(refused(403, 'Forbidden: bot is not a member of the channel chat').refusal).toBe('rights');
    expect(refused(400, 'Bad Request: not enough rights to send text messages to the chat').refusal).toBe('rights');
    expect(refused(400, 'Bad Request: something new').refusal).toBe('other');
  });
});
