import { describe, expect, it } from 'vitest';
import { captionFor, classify, sendDocumentRequest, sendMessageRequest, validChatId, validToken } from './telegram';

const config = { token: ' 123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw ', chatId: '-1001234567890 ' };

describe('validation', () => {
  it('accepts bot tokens and rejects the rest', () => {
    expect(validToken(config.token)).toBe(true);
    expect(validToken('123456789')).toBe(false);
    expect(validToken('abc:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw')).toBe(false);
    expect(validToken('123456789:short')).toBe(false);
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
