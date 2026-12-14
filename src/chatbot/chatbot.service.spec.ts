import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { ChatbotService } from './chatbot.service';
import {
  VULNERABILITY_FLAGS,
  VULNERABILITY_FLAG_POINTS,
  computeVulnerabilityScore,
  describeVulnerabilityScore,
} from '../common/vulnerability-score';

const DONATION_MARKER = 'faire un don directement';
const VOLUNTEER_MARKER = 'Merci pour votre engagement';
const FAMILY_MARKER = 'Nous accompagnons actuellement';
const TRACEABILITY_MARKER = 'système de traçabilité permet';
const CONTACT_MARKER = 'nous contacter à contact@omnia.org';
const GREETING_MARKER = "Je suis l'assistant virtuel";
const FALLBACK_MARKER = "Je n'ai pas de réponse précise";

describe('ChatbotService', () => {
  let service: ChatbotService;
  let apiKey: string | undefined;
  const fetchMock = jest.fn();
  const originalFetch = global.fetch;

  beforeEach(async () => {
    apiKey = undefined;
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChatbotService,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === 'OPENAI_API_KEY' ? apiKey : undefined,
          },
        },
      ],
    }).compile();

    service = module.get(ChatbotService);
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  const reply = async (message: string) => (await service.chat(message)).reply;

  describe('détection par mots entiers', () => {
    it.each([
      'pardon',
      'Pardon ?',
      'abandon',
      'je vous demande pardon pour le dérangement',
      'condoléances',
      'random',
    ])('« %s » ne déclenche pas la réponse sur les dons', async (message) => {
      expect(await reply(message)).not.toContain(DONATION_MARKER);
    });

    it('renvoie la réponse par défaut pour « pardon » sans clé OpenAI, sans appel réseau', async () => {
      expect(await reply('pardon')).toContain(FALLBACK_MARKER);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
      'don',
      'Je voudrais faire un don',
      'Comment faire un don ?',
      'Où puis-je donner ?',
      'Quels sont vos dons ?',
      'je veux faire une donation',
      'Ma contribution',
    ])('« %s » déclenche la réponse sur les dons', async (message) => {
      expect(await reply(message)).toContain(DONATION_MARKER);
    });

    it('déclenche la réponse sur les dons même si le mot est suivi de ponctuation ou en majuscules', async () => {
      expect(await reply('DON!')).toContain(DONATION_MARKER);
      expect(await reply('un don, merci')).toContain(DONATION_MARKER);
    });

    it.each([
      ['salutation distinguée', GREETING_MARKER],
      ['contacts utiles', CONTACT_MARKER],
      ['argenterie ancienne', TRACEABILITY_MARKER],
      ['familiale', FAMILY_MARKER],
    ])(
      '« %s » ne déclenche pas une réponse par mot partiel',
      async (message, marker) => {
        expect(await reply(message)).not.toContain(marker);
      },
    );

    it.each([
      ['Je suis bénévole', VOLUNTEER_MARKER],
      ['je voudrais être benevole', VOLUNTEER_MARKER],
      ['Comment aider ?', VOLUNTEER_MARKER],
      ['TRAÇABILITÉ', TRACEABILITY_MARKER],
      ["où va l'argent ?", TRACEABILITY_MARKER],
      ['votre email ?', CONTACT_MARKER],
      ['Bonjour', GREETING_MARKER],
      ['salut', GREETING_MARKER],
      ['Combien de familles ?', FAMILY_MARKER],
    ])('« %s » déclenche la bonne réponse', async (message, marker) => {
      expect(await reply(message)).toContain(marker);
    });
  });

  describe('explication du score', () => {
    it.each([
      'Comment est calculé le score ?',
      'Quel est le score de vulnérabilité ?',
      'vulnerabilite',
      "Qu'est-ce qui fait la priorité d'une famille ?",
      "Comment est calculé le score d'une famille ?",
    ])(
      "« %s » renvoie l'explication tirée de common/vulnerability-score",
      async (message) => {
        expect(await reply(message)).toBe(describeVulnerabilityScore());
      },
    );

    it("l'emporte sur la réponse générique « famille » quand le score est demandé", async () => {
      const answer = await reply(
        "Comment est calculé le score d'une famille ?",
      );

      expect(answer).not.toContain(FAMILY_MARKER);
      expect(answer).toBe(describeVulnerabilityScore());
    });

    it('cite chaque critère et le nombre de points définis dans le module de calcul', async () => {
      const answer = await reply('score');

      for (const flag of VULNERABILITY_FLAGS) {
        expect(answer).toContain(flag.label);
      }
      expect(answer).toContain(`${VULNERABILITY_FLAG_POINTS} point`);
      expect(answer).toContain('nombre de personnes du foyer');
    });

    it('donne un exemple chiffré identique au résultat de computeVulnerabilityScore', async () => {
      const expected = computeVulnerabilityScore({
        numberOfMembers: 4,
        containsElderlyMember: true,
      });

      expect(await reply('score')).toContain(`obtient un score de ${expected}`);
    });

    it("n'utilise plus l'ancienne formule inventée (+25, +20, +10, +8 à +15)", async () => {
      const answer = await reply('score');

      for (const outdated of ['+25', '+20', '+10', '+8', '+15', '8 à 15']) {
        expect(answer).not.toContain(outdated);
      }
    });

    it('la réponse sur les familles reprend les critères du module de calcul', async () => {
      const answer = await reply('parlez-moi des familles');

      for (const flag of VULNERABILITY_FLAGS) {
        expect(answer).toContain(flag.label);
      }
    });
  });

  describe('repli sur OpenAI', () => {
    const openAiResponse = (content: string) => ({
      json: () => Promise.resolve({ choices: [{ message: { content } }] }),
    });

    it("n'appelle pas OpenAI quand une règle correspond, même avec une clé configurée", async () => {
      apiKey = 'sk-test';

      await service.chat('un don');

      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('appelle OpenAI pour une question hors règles quand une clé est configurée', async () => {
      apiKey = 'sk-test';
      fetchMock.mockResolvedValue(openAiResponse('Réponse du modèle'));

      const result = await service.chat('Quelle est la météo ?');

      expect(result.reply).toBe('Réponse du modèle');
      const [url, options] = fetchMock.mock.calls[0];
      expect(url).toBe('https://api.openai.com/v1/chat/completions');
      expect(options.headers.Authorization).toBe('Bearer sk-test');
    });

    it("transmet à OpenAI les 4 derniers messages de l'historique puis la question", async () => {
      apiKey = 'sk-test';
      fetchMock.mockResolvedValue(openAiResponse('ok'));
      const history = Array.from({ length: 6 }, (_, i) => ({
        role: 'user',
        content: `m${i}`,
      }));

      await service.chat('Quelle heure est-il ?', history);

      const { messages } = JSON.parse(fetchMock.mock.calls[0][1].body);
      expect(
        messages.map((m: { content: string }) => m.content).slice(1),
      ).toEqual(['m2', 'm3', 'm4', 'm5', 'Quelle heure est-il ?']);
      expect(messages[0].role).toBe('system');
    });

    it('donne au modèle la même explication du score que les règles', async () => {
      apiKey = 'sk-test';
      fetchMock.mockResolvedValue(openAiResponse('ok'));

      await service.chat('Quelle est la météo ?');

      const { messages } = JSON.parse(fetchMock.mock.calls[0][1].body);
      expect(messages[0].content).toContain(describeVulnerabilityScore());
    });

    it("ne s'appuie pas sur OpenAI pour « pardon » (pas de faux positif vers les dons)", async () => {
      apiKey = 'sk-test';
      fetchMock.mockResolvedValue(openAiResponse('Aucun souci !'));

      const result = await service.chat('pardon');

      expect(result.reply).toBe('Aucun souci !');
      expect(result.reply).not.toContain(DONATION_MARKER);
    });

    it.each([
      [
        'une erreur réseau',
        () => fetchMock.mockRejectedValue(new Error('network down')),
      ],
      [
        'une réponse sans choix',
        () =>
          fetchMock.mockResolvedValue({
            json: () => Promise.resolve({ error: 'quota' }),
          }),
      ],
    ])(
      'retombe sur la réponse par défaut après %s',
      async (_label, arrange) => {
        apiKey = 'sk-test';
        arrange();

        expect(await reply('Quelle est la météo ?')).toContain(FALLBACK_MARKER);
      },
    );

    it('renvoie la réponse par défaut sans clé configurée', async () => {
      expect(await reply('Quelle est la météo ?')).toContain(FALLBACK_MARKER);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
