import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  VULNERABILITY_FLAGS,
  describeVulnerabilityScore,
} from '../common/vulnerability-score';
import { containsKeyword } from './keyword-matcher';

interface Intent {
  name: string;
  /** Mots entiers (casse et accents ignorés) ; les formes plurielles sont listées explicitement. */
  keywords: readonly string[];
  reply: () => string;
}

/**
 * Intentions testées dans l'ordre : la première qui correspond répond.
 * « score » précède « famille », sinon « comment est calculé le score d'une famille ? »
 * recevrait la réponse générique sur les familles.
 */
const INTENTS: readonly Intent[] = [
  {
    name: 'don',
    keywords: [
      'don',
      'dons',
      'donner',
      'donne',
      'donnez',
      'donation',
      'donations',
      'contribution',
      'contributions',
      'contribuer',
    ],
    reply: () =>
      `Vous pouvez faire un don directement via notre plateforme. Chaque dinar est tracé jusqu'à la famille bénéficiaire grâce à notre système de traçabilité. Rendez-vous sur la page Traçabilité pour voir où va votre argent. Souhaitez-vous être mis en relation avec un responsable ?`,
  },
  {
    name: 'benevole',
    keywords: [
      'bénévole',
      'bénévoles',
      'bénévolat',
      'volontaire',
      'volontaires',
      'volontariat',
      'aider',
    ],
    reply: () =>
      `Merci pour votre engagement ! Nous recherchons toujours des bénévoles pour les visites sur le terrain, la logistique et la coordination. Vous pouvez vous inscrire via la page Visites ou contacter notre équipe à contact@omnia.org.`,
  },
  {
    name: 'score',
    keywords: [
      'score',
      'scores',
      'vulnérabilité',
      'vulnérabilités',
      'priorité',
      'priorités',
    ],
    reply: () => describeVulnerabilityScore(),
  },
  {
    name: 'famille',
    keywords: ['famille', 'familles'],
    reply: () =>
      `Nous accompagnons actuellement plusieurs familles en situation de vulnérabilité. Chaque famille reçoit un score objectif basé sur la taille du foyer et sur des critères comme : ${VULNERABILITY_FLAGS.map((flag) => flag.label).join(', ')}. Consultez la page Familles pour en savoir plus.`,
  },
  {
    name: 'tracabilite',
    keywords: ['traçabilité', 'argent', 'fonds'],
    reply: () =>
      `Notre système de traçabilité permet de suivre chaque aide depuis son origine jusqu'à la famille bénéficiaire. Vous pouvez explorer l'arborescence complète sur la page Traçabilité. C'est notre engagement envers la transparence totale.`,
  },
  {
    name: 'contact',
    keywords: ['contact', 'contacter', 'email', 'emails', 'téléphone'],
    reply: () =>
      `Vous pouvez nous contacter à contact@omnia.org ou via nos réseaux sociaux. Notre siège est situé à Tunis.`,
  },
  {
    name: 'salutation',
    keywords: ['bonjour', 'salut', 'hello'],
    reply: () =>
      `Bonjour ! Je suis l'assistant virtuel d'Omnia. Je peux vous renseigner sur les dons, les familles accompagnées, la traçabilité des fonds, ou comment devenir bénévole. Que souhaitez-vous savoir ?`,
  },
];

@Injectable()
export class ChatbotService {
  constructor(private readonly configService: ConfigService) {}

  async chat(
    message: string,
    history?: { role: string; content: string }[],
  ): Promise<{ reply: string }> {
    // Rule-based responses first
    const intent = INTENTS.find((candidate) =>
      containsKeyword(message, candidate.keywords),
    );
    if (intent) {
      return { reply: intent.reply() };
    }

    // Try external AI if API key is configured
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (apiKey) {
      try {
        const response = await fetch(
          'https://api.openai.com/v1/chat/completions',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model: 'gpt-3.5-turbo',
              messages: [
                {
                  role: 'system',
                  content: `Tu es l'assistant virtuel d'Omnia, une association caritative tunisienne. Tu réponds en français de manière chaleureuse, concise et professionnelle. Tu parles de la transparence des dons, du score de vulnérabilité des familles, et de la planification des visites. ${describeVulnerabilityScore()} N'invente aucune autre formule de score.`,
                },
                ...(history || []).slice(-4),
                { role: 'user', content: message },
              ],
              temperature: 0.7,
              max_tokens: 300,
            }),
          },
        );
        const data = (await response.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const content = data.choices?.[0]?.message?.content;
        if (content) {
          return { reply: content };
        }
      } catch {
        // Fallback to default
      }
    }

    return {
      reply: `Je n'ai pas de réponse précise à cette question, mais je peux vous aider sur :
• Les dons et la traçabilité
• Les familles accompagnées et leurs scores
• Comment devenir bénévole
• La planification des visites

N'hésitez pas à reformuler ou à nous contacter directement.`,
    };
  }
}
