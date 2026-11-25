'use client';

import { ErrorFallback } from '@/components/common/ErrorFallback';

// Captura erros em qualquer página pública e mostra uma tela amigável
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="bg-black">
      <ErrorFallback error={error} reset={reset} />
    </div>
  );
}
