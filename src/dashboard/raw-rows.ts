/**
 * Types des valeurs renvoyées par `getRawMany()` / `getRawOne()` : TypeORM ne connaît pas les alias
 * des `select()`, et le pilote MySQL renvoie les agrégats (COUNT, SUM, AVG) sous forme de chaîne.
 */

/** Colonne ou expression texte, éventuellement nulle (jointure externe). */
export type RawText = string | null;

/** Agrégat SQL : nombre ou chaîne numérique selon le pilote, nul si aucune ligne. */
export type RawNumber = string | number | null;
