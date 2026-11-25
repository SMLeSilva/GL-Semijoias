'use client';

import './globals.css';
import { ErrorFallback } from '@/components/common/ErrorFallback';

// Último recurso: erros no layout raiz. Precisa renderizar <html> e <body>.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body className="bg-black text-white font-sans">
        <ErrorFallback error={error} reset={reset} />
      </body>
    </html>
  );
}
