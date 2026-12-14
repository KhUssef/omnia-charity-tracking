import { Component, Suspense } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

function PageLoader() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center" role="status" aria-live="polite">
      <div className="w-8 h-8 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
      <span className="sr-only">Chargement de la page…</span>
    </div>
  );
}

/**
 * Attrape l'échec de chargement d'une page chargée à la demande : après un déploiement, les
 * fichiers d'une ancienne version n'existent plus et l'import dynamique échoue.
 */
class LoadErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Échec du chargement de la page :', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-4 px-4 text-center" role="alert">
        <p className="text-ink-700">Impossible de charger cette page. Une nouvelle version est peut-être disponible.</p>
        <button type="button" onClick={() => window.location.reload()} className="btn-primary">
          Recharger
        </button>
      </div>
    );
  }
}

/** Affiche un indicateur pendant le chargement d'une page et un message si ce chargement échoue. */
export function PageBoundary({ children }: { children: ReactNode }) {
  return (
    <LoadErrorBoundary>
      <Suspense fallback={<PageLoader />}>{children}</Suspense>
    </LoadErrorBoundary>
  );
}
