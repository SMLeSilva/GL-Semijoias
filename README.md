# GL Semijoias Finas — Catálogo online com painel de gestão

<p align="center">
  <img src="https://gl-semijoias-peach.vercel.app/_next/image?url=%2Fimages%2Fhero-banner.png&w=640&q=75" alt="Conjunto de colar e brincos da GL Semijoias, imagem de destaque da página inicial" width="360">
</p>

Site-catálogo de uma loja de semijoias e peças em aço inox, com atendimento e venda pelo WhatsApp e um painel administrativo para controlar modelos, preços, custos, vendas e lucro sem precisar de planilha.

🔗 **Site no ar:** https://gl-semijoias-peach.vercel.app

## O problema

A loja vendia pelo Instagram e pelo WhatsApp, sem um catálogo organizado para a cliente navegar por categoria, ver preço e chamar no WhatsApp já com a peça escolhida. Do outro lado, o controle de custo, vendas e lucro era manual.

## O que foi construído

**Catálogo público**
- Página inicial com navegação pelas categorias (brincos, colares, pulseiras, anéis e relógios) e peças em destaque
- Página por categoria com foto, descrição e preço de cada peça, e filtro por material (semijoias ou aço inox)
- Botão de WhatsApp em cada peça, com mensagem pré-preenchida identificando o produto
- Layout responsivo, com menu próprio para celular
- Título e descrição de SEO próprios para cada categoria

**Painel administrativo** (`/admin`, com acesso por PIN)
- Cadastro, edição e exclusão de modelos em uma tabela no estilo planilha, com busca por código ou nome
- Preço e custo editáveis, com cálculo automático do lucro unitário
- Registro de vendas por modelo, com opção de diminuir a quantidade para corrigir vendas lançadas a mais
- Resumo financeiro: total faturado, lucro acumulado e peças vendidas

O painel e o catálogo são independentes: alterar um modelo no painel não muda o que aparece no site público.

## Stack

- **Next.js 15** (App Router) + **React 19** + **TypeScript 5**
- **Tailwind CSS 4**
- **Supabase** para persistência dos dados do painel
- **Lucide** para ícones
- Deploy na **Vercel**

## Como rodar localmente

```bash
npm install
npm run dev
```

O site abre em http://localhost:3000.

Variáveis de ambiente (arquivo `.env.local`):

| Variável | Para quê |
|---|---|
| `NEXT_PUBLIC_ADMIN_PIN` | PIN de acesso ao painel administrativo |
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Chave pública (anon) do Supabase |

- **Sem nenhuma delas**, o catálogo público funciona normalmente.
- **Sem o PIN**, o login do painel fica bloqueado: não existe PIN padrão.
- **Sem o Supabase**, o painel abre, mas mostra um aviso de erro no lugar dos dados e não permite cadastrar nada.

O painel usa uma tabela `produtos` no Supabase, que precisa ser criada antes do primeiro uso. As colunas esperadas estão na interface `ProdutoRow`, em `src/lib/supabase.ts`.

## Estrutura

```
src/
  app/            rotas (home, categoria dinâmica e /admin)
  components/     catálogo, home, layout, admin e componentes comuns
  data/           marca, categorias e produtos do catálogo
  lib/            integração com Supabase, WhatsApp e regras do painel
  types/          tipos do catálogo e do painel
public/images/    fotos das peças, logo e banner
```

## Decisões técnicas

- **Catálogo estático, painel dinâmico:** os produtos exibidos vêm de arquivos de dados versionados e as páginas são geradas no build, o que deixa o site rápido e barato de hospedar; os dados que mudam todo dia (vendas, custos, lucro) ficam no Supabase.
- **Venda pelo WhatsApp, sem checkout:** para uma loja pequena que já vende por conversa, um carrinho completo seria fricção. O botão já leva a cliente ao WhatsApp com a peça identificada.
- **Lucro calculado, não digitado:** o painel recebe custo e preço; o lucro unitário e os totais são derivados, evitando divergência entre os números.
