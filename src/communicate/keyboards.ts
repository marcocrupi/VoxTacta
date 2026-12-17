import type { Language } from '../preferences';

const latin = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
type KeyboardProfile = {
  readonly main: string;
  readonly extra: string;
  readonly names: Readonly<Record<string, string>>;
};

/** Store literal characters in the message. Speak their local names only for key feedback. */
function profile(
  main: string,
  names: string,
  extras: Record<string, string> = {},
): KeyboardProfile {
  const spoken = names.split(' ');
  return {
    main,
    extra: Object.keys(extras).join(''),
    names: {
      ...Object.fromEntries(
        Array.from(main, (letter, i) => [letter, spoken[i]]),
      ),
      ...extras,
    },
  };
}
export const keyboards: Record<Language, KeyboardProfile> = {
  it: profile(
    'ABCDEFGHILMNOPQRSTUVZ',
    'a bi ci di e effe gi acca i elle emme enne o pi cu erre esse ti u vu zeta',
    {
      J: 'i lunga',
      K: 'cappa',
      W: 'doppia vu',
      X: 'ics',
      Y: 'ipsilon',
      À: 'a con accento grave',
      È: 'e con accento grave',
      É: 'e con accento acuto',
      Ì: 'i con accento grave',
      Ò: 'o con accento grave',
      Ù: 'u con accento grave',
    },
  ),
  en: profile(
    latin,
    'ay bee see dee ee eff gee aitch eye jay kay el em en oh pee cue are ess tee you vee double-u ex why zee',
  ),
  es: profile(
    'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ',
    'a be ce de e efe ge hache i jota ka ele eme ene eñe o pe cu erre ese te u uve dobleuve equis ye zeta',
    {
      Á: 'a con tilde',
      É: 'e con tilde',
      Í: 'i con tilde',
      Ó: 'o con tilde',
      Ú: 'u con tilde',
      Ü: 'u con diéresis',
    },
  ),
  fr: profile(
    latin,
    'a bé cé dé e effe gé hache i ji ka elle emme enne o pé ku erre esse té u vé double-vé ix i-grec zède',
    {
      À: 'a accent grave',
      Â: 'a accent circonflexe',
      Æ: 'a e liés',
      Ç: 'c cédille',
      É: 'e accent aigu',
      È: 'e accent grave',
      Ê: 'e accent circonflexe',
      Ë: 'e tréma',
      Î: 'i accent circonflexe',
      Ï: 'i tréma',
      Ô: 'o accent circonflexe',
      Œ: 'o e liés',
      Ù: 'u accent grave',
      Û: 'u accent circonflexe',
      Ü: 'u tréma',
      Ÿ: 'i grec tréma',
    },
  ),
  de: profile(
    latin,
    'ah be ce de eh eff ge ha ih Jott ka ell em en oh pe ku er ess te uh fau we iks Ypsilon zett',
    {
      Ä: 'A Umlaut',
      Ö: 'O Umlaut',
      Ü: 'U Umlaut',
      ß: 'Eszett',
    },
  ),
};

export function qwertyRows(language: Language) {
  return [
    'QWERTYUIOP',
    language === 'es' ? 'ASDFGHJKLÑ' : 'ASDFGHJKL',
    'ZXCVBNM',
  ];
}
