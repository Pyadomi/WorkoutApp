# Project memory

## Product intent & audience

- Aplicação web Vite + React + TypeScript com módulos funcionais incrementais; "Módulo 1" já implementado deve ser preservado integralmente.
- Integra com Supabase (banco e políticas não devem ser alterados).
- Branch ativa de trabalho: `feature/registro-historico-treinos`.
- Usuário exige resolução definitiva, sem diagnósticos longos; validação obrigatória é a prévia com CSS aplicado (build bem-sucedido sozinho não aceito como conclusão).

## Brand personality & voice

- Tom do usuário: direto, técnico, sem paciência para explicações extensas; delega autonomia total para correções técnicas.

## Visual design & UX direction

- Tailwind CSS v4 (plugin `@tailwindcss/vite`), tema próprio (`theme.css`) além de `tailwind.css`.
- Tokens semânticos em uso: `bg-background`, `text-primary`, `animate-fadeIn` (convenção tipo shadcn + animações customizadas).
- Estrutura: `src/main.tsx` → `src/styles/index.css` → importa `tailwind.css` e `theme.css`.
- CSS de build gera ~94 kB com classes presentes.

## Decisions, constraints & rationale

- Stack: React, TypeScript, Vite 6.4.6, Tailwind CSS 4.1.12 (`@tailwindcss/vite` + `@tailwindcss/oxide`), Node 22, pnpm.
- Restrições (detalhes em `.bolt/prompt`): não recriar projeto, não mudar arquitetura, não alterar Supabase/credenciais/env vars, não tocar na branch `main`, não remover arquivos/dependências sem justificativa, preservar o Módulo 1. Alterações de configuração devem ser as mais simples e estáveis possíveis.
- Correção anterior (build validado): `node_modules` dessincronizado — overrides de `pnpm.overrides` movidos para `pnpm-workspace.yaml` + `onlyBuiltDependencies` para `@tailwindcss/oxide` e `esbuild`. Não resolveu o problema na prévia.
- Correção atual (em validação): falha persistia mesmo com build OK; hipótese adotada — carregamento de CSS via JavaScript falha no ambiente da prévia. Solução aplicada: injetar `<link>` direto para a folha de estilos no HTML da prévia (carregamento independente de JS) e eliminar carregamento duplicado via JS. Prévia passou a servir a folha de estilos (94 kB) sem erros no navegador; confirmação final do usuário pendente.

## Open questions & assumptions

- Pendente: confirmação do usuário de que a prévia agora renderiza com layout correto após a correção do link direto de CSS.
- Incerto se o ambiente Bolt/WebContainer reintroduz a falha de carregamento de CSS (já falhou em múltiplas rodadas); se persistir, considerar abordagem de build estático servido diretamente.
- A causa raiz exata da falha do carregamento via JS na prévia não foi confirmada — apenas contornada.