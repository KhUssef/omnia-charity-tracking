/**
 * Détection de mots-clés par mot entier.
 *
 * `String.includes` déclenchait « don » dans « pardon » ou « abandon », et `\b` de JavaScript ne
 * reconnaît pas les lettres accentuées comme des lettres. On normalise donc le texte (minuscules,
 * accents retirés) puis on exige que le mot-clé soit délimité par autre chose qu'une lettre ou un chiffre.
 */

export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Vrai si l'un des mots-clés apparaît dans `text` comme mot entier (ou suite de mots entiers). */
export function containsKeyword(
  text: string,
  keywords: readonly string[],
): boolean {
  const haystack = normalizeText(text);
  return keywords.some((keyword) => {
    const needle = normalizeText(keyword).trim();
    if (!needle) return false;
    return new RegExp(`(?<![a-z0-9])${escapeRegExp(needle)}(?![a-z0-9])`).test(
      haystack,
    );
  });
}
