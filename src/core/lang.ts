/** Current UI language, shared by core and UI modules (Spanish by default). The UI owns the choice; core only reads it for user-facing messages. */
export type Lang = 'es' | 'en';

let lang: Lang = 'es';
export function setLang(l: Lang) { lang = l; }
export function getLang(): Lang { return lang; }
/** Pick the Spanish or English text of a user-facing message. */
export const tr = (es: string, en: string): string => (lang === 'en' ? en : es);
