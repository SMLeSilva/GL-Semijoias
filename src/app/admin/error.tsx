'use client';

import { ErrorFallback } from '@/components/common/ErrorFallback';

// Captura erros do painel sem derrubar o layout do admin (cabeçalho, botão Sair)
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorFallback error={error} reset={reset} homeHref="/" homeLabel="Ir para a loja" />;
}
