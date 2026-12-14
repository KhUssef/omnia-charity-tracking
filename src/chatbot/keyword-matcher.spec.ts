import { containsKeyword, normalizeText } from './keyword-matcher';

describe('normalizeText', () => {
  it('met en minuscules et retire les accents', () => {
    expect(normalizeText('TRAÇABILITÉ Bénévole')).toBe('tracabilite benevole');
  });
});

describe('containsKeyword', () => {
  describe('ne se déclenche pas sur une partie de mot', () => {
    it.each([
      'pardon',
      'Pardon, je me suis trompé',
      'abandon',
      'condoléances',
      'random',
      'abondonner',
      'dondon',
      'Londonien',
    ])('« %s » ne contient pas « don »', (text) => {
      expect(containsKeyword(text, ['don'])).toBe(false);
    });

    it.each([
      ['salutation', 'salut'],
      ['contacts', 'contact'],
      ['bonjourr', 'bonjour'],
      ['scorecard', 'score'],
      ['famillerie', 'famille'],
      ['argenterie', 'argent'],
    ])('« %s » ne contient pas « %s »', (text, keyword) => {
      expect(containsKeyword(text, [keyword])).toBe(false);
    });
  });

  describe('se déclenche sur un mot entier', () => {
    it.each([
      'don',
      'Don',
      'DON',
      'un don',
      'Je veux faire un don.',
      'un don, merci',
      'don!',
      '"don"',
      '(don)',
      'faire-don',
      "j'ai un don",
      "l'don",
    ])('« %s » contient « don »', (text) => {
      expect(containsKeyword(text, ['don'])).toBe(true);
    });

    it('reconnaît un mot-clé en début, au milieu et en fin de phrase', () => {
      expect(containsKeyword('score de la famille', ['score'])).toBe(true);
      expect(
        containsKeyword('quel est le score de la famille', ['score']),
      ).toBe(true);
      expect(containsKeyword('quel est son score', ['score'])).toBe(true);
    });

    it('reconnaît un mot-clé séparé par des retours à la ligne ou des tabulations', () => {
      expect(containsKeyword('bonjour\nje veux un\tdon', ['don'])).toBe(true);
    });

    it("reconnaît un mot-clé après une apostrophe (« l'argent »)", () => {
      expect(containsKeyword("où va l'argent ?", ['argent'])).toBe(true);
    });
  });

  describe('ignore la casse et les accents', () => {
    it.each([
      ['TRAÇABILITÉ', ['traçabilité']],
      ['la tracabilite des dons', ['traçabilité']],
      ['Je suis BÉNÉVOLE', ['bénévole']],
      ['je suis benevole', ['bénévole']],
      ['votre téléphone ?', ['telephone']],
      ['VULNÉRABILITÉ', ['vulnérabilité']],
    ])('« %s » correspond à %j', (text, keywords) => {
      expect(containsKeyword(text, keywords)).toBe(true);
    });
  });

  describe('formes fléchies', () => {
    it('ne devine pas les pluriels : ils doivent figurer dans la liste', () => {
      expect(containsKeyword('mes dons', ['don'])).toBe(false);
      expect(containsKeyword('mes dons', ['don', 'dons'])).toBe(true);
    });
  });

  describe('plusieurs mots-clés et cas limites', () => {
    it("est vrai dès que l'un des mots-clés correspond", () => {
      expect(containsKeyword('je veux donner', ['don', 'donner'])).toBe(true);
    });

    it("est faux quand aucun mot-clé n'apparaît en mot entier", () => {
      expect(containsKeyword('pardon, abandon', ['don', 'donner'])).toBe(false);
    });

    it('est faux pour une liste vide, un texte vide ou un mot-clé vide', () => {
      expect(containsKeyword('don', [])).toBe(false);
      expect(containsKeyword('', ['don'])).toBe(false);
      expect(containsKeyword('don', [''])).toBe(false);
      expect(containsKeyword('don', ['   '])).toBe(false);
    });

    it('prend un mot-clé composé comme une suite de mots entiers', () => {
      expect(
        containsKeyword('je voudrais faire un don', ['faire un don']),
      ).toBe(true);
      expect(containsKeyword('je voudrais faire undon', ['faire un don'])).toBe(
        false,
      );
    });

    it("traite les caractères spéciaux d'expression régulière littéralement", () => {
      expect(() =>
        containsKeyword('a+b', ['a+b', '(', '[', '.*']),
      ).not.toThrow();
      expect(containsKeyword('abc', ['.*'])).toBe(false);
      expect(containsKeyword('a+b', ['a+b'])).toBe(true);
    });
  });
});
