import type { Metadata } from 'next';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactNode } from 'react';
import { Providers } from '../components/Providers';
import './globals.css';

// Gerado por build-web.sh a partir de packages/tokens/bootstrap.js. Vai inline no <head>, antes do CSS.
const bootstrap = readFileSync(join(process.cwd(), 'lib/generated/bootstrap.js'), 'utf8');
// Idioma diferente de pt: esconde a página até o LangProvider aplicar o idioma (com teto de 3 s).
const gate = "(function(){var l=document.documentElement.lang||'';if(l.indexOf('pt')!==0){document.documentElement.classList.add('i18n-pending')}})();";

export const metadata: Metadata = {
  title: 'Painel do time · demonstração',
  description: 'Demonstração com dados fictícios: entrega, capacidade e 1:1s de um time.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: o bootstrap ajusta lang, data-palette e a classe de espera antes da hidratação.
    <html lang="pt-BR" data-demo="team-dashboard" data-palette="navy-gold" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootstrap }} />
        <script dangerouslySetInnerHTML={{ __html: gate }} />
        <noscript><style>{'html.i18n-pending body{visibility:visible!important}'}</style></noscript>
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
