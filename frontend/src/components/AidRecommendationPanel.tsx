import { useEffect, useState } from 'react';
import { PackageCheck, PackageX, ChevronDown } from 'lucide-react';
import { api } from '../services/api';
import type { AidProposal, AidRecommendation, RecommendationFactor } from '../types';

const AID_TYPE_LABELS: Record<string, string> = {
  FOOD: 'Aide alimentaire',
  MEDICINE: 'Aide médicale',
  FINANCIAL: 'Aide financière',
  SOCIAL: 'Aide sociale',
  OTHER: 'Autre aide',
};

const formatPoints = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function FactorRow({ factor }: { factor: RecommendationFactor }) {
  const pct = Math.round(factor.value * 100);
  return (
    <li className="space-y-1">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold text-ink-800">{factor.label}</span>
        <span className="font-mono text-xs text-ink-500 shrink-0">
          <span className="font-bold text-ink-900">{formatPoints(factor.contribution)}</span> / {factor.weight} pts
        </span>
      </div>
      <div
        className="h-1.5 rounded-full bg-navy-900/10 overflow-hidden"
        role="meter"
        aria-label={`${factor.label} : ${formatPoints(factor.contribution)} points sur ${factor.weight}`}
        aria-valuemin={0}
        aria-valuemax={factor.weight}
        aria-valuenow={factor.contribution}
      >
        <div className="h-full rounded-full bg-navy-700" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs text-ink-500 leading-relaxed">{factor.reason}</p>
    </li>
  );
}

function ProposalCard({ proposal, defaultOpen }: { proposal: AidProposal; defaultOpen: boolean }) {
  const score = Math.max(0, Math.min(100, proposal.score));
  return (
    <li className="rounded-2xl border border-navy-900/10 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-mono uppercase tracking-wider text-ink-400">Proposition {proposal.rank}</p>
          <p className="font-display font-bold text-ink-900">{AID_TYPE_LABELS[proposal.aidType] ?? proposal.aidType}</p>
          <p className="text-xs text-ink-500">Quantité suggérée : {proposal.suggestedQuantity}</p>
        </div>
        <div className="text-right shrink-0">
          <p className="font-display text-2xl font-bold text-ink-900 leading-none">
            {formatPoints(score)}
            <span className="text-xs font-mono text-ink-400"> /100</span>
          </p>
          {proposal.available ? (
            <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
              <PackageCheck className="w-3 h-3" aria-hidden="true" /> En stock
            </span>
          ) : (
            <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-coral-600">
              <PackageX className="w-3 h-3" aria-hidden="true" /> Rupture de stock
            </span>
          )}
        </div>
      </div>

      <div className="mt-3 h-2 rounded-full bg-navy-900/10 overflow-hidden" aria-hidden="true">
        <div className="h-full rounded-full bg-gradient-to-r from-gold-400 to-coral-400" style={{ width: `${score}%` }} />
      </div>

      <details className="group mt-3" open={defaultOpen}>
        <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-semibold text-navy-700">
          <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
          Pourquoi cette proposition ?
        </summary>
        <ul className="mt-3 space-y-3">
          {proposal.factors.map((factor) => (
            <FactorRow key={factor.key} factor={factor} />
          ))}
        </ul>
        {proposal.stockOptions.length > 0 && (
          <div className="mt-3 rounded-xl bg-ink-50 p-3">
            <p className="eyebrow mb-1">Articles disponibles</p>
            <ul className="space-y-0.5 text-xs text-ink-600">
              {proposal.stockOptions.map((option) => (
                <li key={option.aidId} className="flex justify-between gap-2">
                  <span>
                    {option.name}
                    {option.depositName ? ` — ${option.depositName}` : ''}
                  </span>
                  <span className="font-mono font-semibold">{option.quantity}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </details>
    </li>
  );
}

export function AidRecommendationPanel({ familyId }: { familyId: string }) {
  const [data, setData] = useState<AidRecommendation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    // Le composant est remonté pour chaque famille (key={familyId}) : l'état initial suffit.
    let cancelled = false;
    api
      .getAidRecommendation(familyId)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled) setError('Impossible de charger la recommandation.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [familyId]);

  return (
    <section className="mt-5" aria-live="polite">
      <p className="eyebrow">Aides recommandées</p>

      {loading && <p className="mt-2 text-sm text-ink-500">Calcul de la recommandation…</p>}
      {error && <p className="mt-2 text-sm text-coral-600">{error}</p>}

      {data && (
        <>
          {data.note && <p className="mt-2 rounded-2xl bg-ink-50 p-3 text-sm text-ink-600">{data.note}</p>}
          {data.proposals.length > 0 && (
            <>
              <p className="mt-1 text-xs text-ink-500">
                Score sur 100 = besoin ({data.weights.need}) + vulnérabilité ({data.weights.vulnerability}) + aides déjà
                reçues ({data.weights.recency}) + stock ({data.weights.stock}).
              </p>
              <ul className="mt-3 space-y-3">
                {data.proposals.map((proposal, i) => (
                  <ProposalCard key={proposal.aidType} proposal={proposal} defaultOpen={i === 0} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
