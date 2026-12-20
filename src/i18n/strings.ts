import type { Locale } from '../types';

/** UI copy, spec §9. `it` is canonical; `en` must have the same keys. */
const it = {
  'label.yesterday': 'Ieri ti sei fermato qui',
  'label.example': 'Riga di esempio. Dopo la prima sessione qui comparirà la tua.',
  'hint.start': 'Tocca la pagina e scrivi. «Non so cosa scrivere» va bene come prima frase.',
  'chip.30': '30 s · prova',
  'chip.2': '2 min · oggi poco',
  'chip.10': '10 min',
  'chips.label': 'Durata della sessione',
  'btn.stuck': 'Non so cosa scrivere',
  'btn.anotherPrompt': 'Un’altra',
  'btn.done': 'Ho finito',
  'write.label': 'Scrittura',
  'write.aria': 'Scrivi qui. Il testo non si può cancellare.',
  'timeup.title': 'Tempo. Puoi fermarti qui.',
  'timeup.more': 'Ancora 5 minuti',
  'timeup.close': 'Chiudi',
  'next.label': 'Riga per domani',
  'next.title': 'Cosa succede subito dopo?',
  'next.help': 'Scrivi una riga sola. Domani la pagina si apre da qui e non ricominci da zero.',
  'next.placeholder': 'Una riga, anche imperfetta',
  'next.ok': 'Avanti',
  'next.skip': 'Non lo so ancora',
  'seed.label': 'Frase da tenere',
  'seed.title': 'Tieni una frase.',
  'seed.help': 'Il resto sfuma. Scegli quella che ti fa venire voglia di tornare.',
  'seed.keep': 'Tieni questa',
  'seed.none': 'Non tenere niente',
  'end.label': 'Fine sessione',
  'end.title': 'A domani.',
  'end.next': 'Domani riparti da qui',
  'end.seed': 'La frase che resta',
  'end.stats.one': '{words} parola in {time}. Il resto è sfumato.',
  'end.stats.other': '{words} parole in {time}. Il resto è sfumato.',
  'end.download': 'Scarica il testo (.md)',
  'end.downloadNote': 'Il testo intero resta solo su questa pagina. Con «Fatto» sparisce.',
  'end.downloaded': 'Scaricato · scarica di nuovo',
  'end.downloadedNote': '{file} è sul tuo dispositivo. Qui il testo sparisce con «Fatto».',
  'end.copy': 'Copia il testo',
  'end.copied': 'Copiato',
  'end.copyFailed': 'Non sono riuscito a copiare',
  'end.done': 'Fatto',
  'end.tomorrow': 'Simula domani',
  'time.min': '{m} min {s} s',
  'time.sec': '{s} s',
  'toast.noDelete': 'Qui non si cancella. Vai avanti.',
  'toast.noPaste': 'Qui si scrive, non si incolla.',
  'draft.recovered': 'Hai una sessione interrotta',
  'draft.close': 'Chiudi la sessione',
  'install.label': 'Installa l’app',
  'install.text': 'Aggiungila alla Home: si apre con un tocco, senza barra del browser.',
  'install.cta': 'Aggiungi alla Home',
  'install.dismiss': 'No, grazie',
  'install.iosSteps': 'Tocca Condividi, poi «Aggiungi alla schermata Home».',
  'install.ok': 'Ho capito',
  'reminder.label': 'Promemoria',
  'reminder.title': 'Vuoi un promemoria ogni giorno?',
  'reminder.help': 'Il calendario del telefono te lo ricorda all’ora che scegli, con un link che riapre la pagina. Lo cambi o lo togli da lì quando vuoi.',
  'reminder.time': 'Ora',
  'reminder.add': 'Aggiungi al calendario',
  'reminder.skip': 'No, grazie',
  'reminder.added': 'Apri il file e conferma: il calendario te lo ricorderà ogni giorno alle {time}.',
  'reminder.eventSummary': 'Undurable Words',
  'reminder.eventDescription': 'Una riga, anche imperfetta.',
  'dev.note': 'Build di sviluppo. Quello che scrivi resta solo in questo browser.',
  'dev.reset': 'Azzera',
  example: 'Marta apre il cassetto e trova un biglietto scritto con la sua stessa calligrafia.',
} as const;

export type StringKey = keyof typeof it;

const en: Record<StringKey, string> = {
  'label.yesterday': 'Yesterday you stopped here',
  'label.example': 'Example line. After your first session, yours will appear here.',
  'hint.start': 'Tap the page and write. “I don’t know what to write” is a fine first sentence.',
  'chip.30': '30 s · test',
  'chip.2': '2 min · not much today',
  'chip.10': '10 min',
  'chips.label': 'Session length',
  'btn.stuck': 'I don’t know what to write',
  'btn.anotherPrompt': 'Another',
  'btn.done': 'I’m done',
  'write.label': 'Writing',
  'write.aria': 'Write here. Text cannot be deleted.',
  'timeup.title': 'Time. You can stop here.',
  'timeup.more': '5 more minutes',
  'timeup.close': 'Close',
  'next.label': 'Line for tomorrow',
  'next.title': 'What happens right after?',
  'next.help': 'Write one line. Tomorrow the page opens here, so you never start from zero.',
  'next.placeholder': 'One line, imperfect is fine',
  'next.ok': 'Next',
  'next.skip': 'I don’t know yet',
  'seed.label': 'Sentence to keep',
  'seed.title': 'Keep one sentence.',
  'seed.help': 'The rest fades. Pick the one that makes you want to come back.',
  'seed.keep': 'Keep this one',
  'seed.none': 'Keep nothing',
  'end.label': 'End of session',
  'end.title': 'See you tomorrow.',
  'end.next': 'Tomorrow you start here',
  'end.seed': 'The sentence that stays',
  'end.stats.one': '{words} word in {time}. The rest has faded.',
  'end.stats.other': '{words} words in {time}. The rest has faded.',
  'end.download': 'Download the text (.md)',
  'end.downloadNote': 'The full text lives only on this page. It disappears with “Done”.',
  'end.downloaded': 'Downloaded · download again',
  'end.downloadedNote': '{file} is on your device. Here the text disappears with “Done”.',
  'end.copy': 'Copy the text',
  'end.copied': 'Copied',
  'end.copyFailed': 'Couldn’t copy',
  'end.done': 'Done',
  'end.tomorrow': 'Simulate tomorrow',
  'time.min': '{m} min {s} s',
  'time.sec': '{s} s',
  'toast.noDelete': 'No deleting here. Keep going.',
  'toast.noPaste': 'You write here, you don’t paste.',
  'draft.recovered': 'You have an interrupted session',
  'draft.close': 'Close the session',
  'install.label': 'Install the app',
  'install.text': 'Add it to your Home Screen: it opens with one tap, without the browser bar.',
  'install.cta': 'Add to Home Screen',
  'install.dismiss': 'No, thanks',
  'install.iosSteps': 'Tap Share, then “Add to Home Screen”.',
  'install.ok': 'Got it',
  'reminder.label': 'Reminder',
  'reminder.title': 'A reminder every day?',
  'reminder.help': 'Your phone’s calendar reminds you at the time you choose, with a link that reopens the page. Change or remove it there whenever you like.',
  'reminder.time': 'Time',
  'reminder.add': 'Add to calendar',
  'reminder.skip': 'No, thanks',
  'reminder.added': 'Open the file and confirm: your calendar will remind you every day at {time}.',
  'reminder.eventSummary': 'Undurable Words',
  'reminder.eventDescription': 'One line, imperfect is fine.',
  'dev.note': 'Development build. What you write stays in this browser only.',
  'dev.reset': 'Reset',
  example: 'Marta opens the drawer and finds a note in her own handwriting.',
};

const PROMPTS: Record<Locale, readonly string[]> = {
  it: [
    'Scrivi «Non so cosa scrivere perché…» e vai avanti senza fermarti.',
    'Descrivi la stanza in cui sei in tre frasi.',
    'Scrivi la frase più brutta che ti viene in mente. Poi un’altra.',
    'Continua la riga con «Ma».',
    'Scrivi come lo diresti a voce a un amico, senza pensare allo stile.',
    'Racconta l’ultima cosa che hai visto uscendo di casa.',
  ],
  en: [
    'Write “I don’t know what to write because…” and keep going without stopping.',
    'Describe the room you are in, in three sentences.',
    'Write the ugliest sentence you can think of. Then another.',
    'Continue the line with “But”.',
    'Write it the way you would say it to a friend, without thinking about style.',
    'Tell the last thing you saw when you left home.',
  ],
};

const TABLES: Record<Locale, Record<StringKey, string>> = { it, en };

export type Translate = (key: StringKey, vars?: Record<string, string | number>) => string;

export function createTranslate(locale: Locale): Translate {
  const table = TABLES[locale];
  return (key, vars) => {
    const s = table[key];
    return vars ? s.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m)) : s;
  };
}

export function prompts(locale: Locale): readonly string[] {
  return PROMPTS[locale];
}

/** "N parole in X" with the right plural and duration format. */
export function statsLine(t: Translate, locale: Locale, words: number, seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  const time = m > 0 ? t('time.min', { m, s }) : t('time.sec', { s });
  const form = new Intl.PluralRules(locale).select(words) === 'one' ? 'end.stats.one' : 'end.stats.other';
  return t(form, { words, time });
}
