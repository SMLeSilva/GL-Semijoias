'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, RefreshCw } from 'lucide-react';

interface ErrorFallbackProps {
  error: Error & { digest?: string };
  reset: () => void;
  homeHref?: string;
  homeLabel?: string;
}

// Erros de arquivo do site ausente/desatualizado (ex.: após um novo deploy
// ou build). Tentar de novo não resolve; é preciso recarregar a página.
function isStaleBundleError(error: Error): boolean {
  return (
    error.name === 'ChunkLoadError' ||
    /Loading chunk|Cannot find module|Failed to fetch dynamically imported module/i.test(error.message)
  );
}

export function ErrorFallback({ error, reset, homeHref = '/', homeLabel = 'Voltar ao Início' }: ErrorFallbackProps) {
  const staleBundle = isStaleBundleError(error);

  useEffect(() => {
    console.error('Erro capturado pela página:', error);
  }, [error]);

  return (
    <div role="alert" className="min-h-[60vh] flex items-center justify-center px-4 py-16">
      <div className="text-center max-w-md space-y-6">
        <div className="w-16 h-16 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h1 className="font-serif text-3xl font-bold text-white">
            {staleBundle ? 'O site foi atualizado' : 'Algo deu errado'}
          </h1>
          <p className="text-neutral-400 text-sm leading-relaxed">
            {staleBundle
              ? 'Uma nova versão do site está disponível. Recarregue a página para continuar.'
              : 'Não foi possível exibir esta página agora. Tente novamente; se o problema continuar, volte mais tarde.'}
          </p>
          {error.digest && (
            <p className="text-[11px] text-neutral-600 font-mono">Código do erro: {error.digest}</p>
          )}
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            onClick={() => (staleBundle ? window.location.reload() : reset())}
            className="w-full sm:w-auto inline-flex items-center justify-center font-semibold text-xs py-3 px-6 rounded-full bg-[#D4AF37] text-neutral-950 hover:bg-[#c49f27] active:scale-95 transition-all gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{staleBundle ? 'Recarregar página' : 'Tentar novamente'}</span>
          </button>

          <Link
            href={homeHref}
            className="w-full sm:w-auto inline-flex items-center justify-center font-semibold text-xs py-3 px-6 rounded-full border border-neutral-700 text-neutral-300 hover:text-white hover:border-neutral-500 transition-all gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{homeLabel}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
