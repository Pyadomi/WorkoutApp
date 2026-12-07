# Project memory

## Product intent & audience

- Aplicação web Vite + React + TypeScript com módulos funcionais incrementais; "Módulo 1" já implementado deve ser preservado integralmente.
- Integra com Supabase (banco e políticas não devem ser alterados).
- Usuário valoriza diagnóstico antes de mudanças extensas e validação prática (build + teste da prévia), não apenas sugestões.

## Brand personality & voice

- Nada inferido além do tom do usuário: direto, técnico, exige explicação da causa antes de correções extensas.

## Visual design & UX direction

- Estilização via Tailwind CSS v4 (plugin `@tailwindcss/vite`), com tema próprio (`theme.css`) além do `tailwind.css`.
- Classes/tokens em uso incluem `bg-background`, `text-primary`, `animate-fadeIn` (convenção de tokens semânticos tipo shadcn + animações customizadas).
- Estrutura de estilos: `src/main.tsx` → `src/styles/index.css` → importa `tailwind.css` e `theme.css`.

## Decisions, constraints & rationale

- Stack: React, TypeScript, Vite 6.4.6, Tailwind CSS 4.1.12 (`@tailwindcss/vite` + `@tailwindcss/oxide` 4.1.12), Node 22, gerenciador pnpm.
- Restrições do usuário (regras de trabalho, não repetir em detalhe): não recriar o projeto, não mudar arquitetura/tecnologias, não alterar Supabase/credenciais, não mexer na branch `main`, não remover arquivos/dependências sem justificativa, preservar o Módulo 1. Ver `.bolt/prompt` para instruções globais.
- Correção aplicada (2025, build validado): a causa da prévia sem CSS e do erro `WebAssembly.Memory` no `@tailwindcss/oxide` era `node_modules` dessincronizado — o pnpm atual não lê mais `pnpm.overrides` no `package.json` (movido para `pnpm-workspace.yaml`) e bloqueava scripts nativos de `@tailwindcss/oxide` e `esbuild`.
  - Migrou overrides para `pnpm-workspace.yaml`.
  - Autorizou scripts de instalação (`onlyBuiltDependencies`) de `@tailwindcss/oxide` e `esbuild` no `pnpm-workspace.yaml`.
  - Reinstalou dependências; build gera CSS de ~94 kB com classes do Tailwind presentes e referenciado no HTML; servido e verificado via HTTP.
- Versões eram compatíveis entre si — o problema era o ambiente de instalação, não incompatibilidade.

## Open questions & assumptions

- Assume-se que recarregar a prévia resolve resíduos de estado antigo sem estilo; não confirmado pelo usuário.
- Não verificado se o ambiente Bolt/WebContainer pode perder `node_modules` novamente (já ocorreu uma vez); pode ser necessário reprocessar `pnpm install` se a prévia voltar a ficar sem CSS ou travar em "Working on it...".