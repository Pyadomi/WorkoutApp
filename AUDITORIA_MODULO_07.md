# Módulo 7 — revisão de segurança e validação

Escopo: `SUPABASE_SETUP.sql`, migrations dos módulos 2–6 e código cliente/Edge Function versionados. Esta é uma auditoria estática, não uma afirmação sobre o catálogo do banco implantado. Nenhum dado de produção, configuração de Auth ou definição de banco foi alterado.

| Superfície | Resultado da revisão dos SQLs versionados |
| --- | --- |
| Fichas e treinos | `cycles` e `sessions` têm RLS e políticas CRUD do proprietário. `session_exercises` e `session_sets` herdam a propriedade via sessão. No PostgreSQL, UPDATE sem `WITH CHECK` explícito reutiliza a expressão `USING`. |
| Métricas e desempenho | `user_body_metrics` limita as quatro operações ao proprietário e revoga os privilégios de `anon` e `PUBLIC`. Carga, repetições, duração e notas ficam nas tabelas privadas. A RPC de atividade retorna somente datas e contagens diárias, mas tinha `EXECUTE` explícito para `anon`. As notas deixaram de ser copiadas nas novas publicações; publicações antigas não foram modificadas. |
| Perfis | A leitura de outros perfis é intencional, limitada a seis colunas por grants (exclui e-mail, Instagram e campos corporais legados). A política de SELECT apenas do proprietário é redundante diante da política permissiva de perfis autenticados; não é ela que oculta campos privados. UPDATE é restrito ao próprio perfil e às colunas editáveis. |
| Posts, curtidas, comentários e seguidores | SELECT social é compartilhado entre autenticados; o filtro do feed por seguidos não é uma barreira de autorização. INSERT/DELETE estão sujeitos à propriedade da linha; UPDATE de posts é do autor, sem política de UPDATE para curtidas, comentários e relações. A exclusão autorizada de um post também remove seus itens dependentes por cascata. Nomes de autor desnormalizados em posts/comentários não são credenciais ou prova de identidade; sua canonicalização pode ser tratada separadamente. |
| Storage | Escrita, substituição e exclusão dependem da pasta do proprietário. `forge-photos` é público e sua política SELECT é ampla; URLs diretas podem ser lidas sem login e devem conter somente imagens destinadas à divulgação. Tornar o bucket privado exige migração de URLs e um fluxo de entrega autorizado; não foi incluído para não quebrar avatares/posts existentes. Retirar uma foto de um post não implica que cópias ou caches externos desapareçam. |
| RPCs e privilégios | `activate_cycle` e `get_feed_posts` usam `SECURITY INVOKER`. Busca, contagens, conexões e atividade são `SECURITY DEFINER` com saídas sociais limitadas. Os quatro outros `SECURITY DEFINER` são triggers. A Edge Function versionada só expõe `/health` e a chave de serviço aparece apenas em código de servidor, lida do ambiente. Confirmar no projeto implantado as funções, grants e credenciais realmente presentes. |

## Migration proposta — não executada

`supabase/migrations/202506180001_security_hardening.sql`:

1. Revoga `EXECUTE` de `anon` e `PUBLIC` para atividade e outras RPCs internas. O calendário de perfis permanece acessível no app autenticado.
2. Revoga execução direta de funções de trigger pelas roles cliente e fixa `search_path` das funções revisadas em `pg_catalog, pg_temp`. Referências a dados e Auth já qualificam seus schemas; o acionamento normal dos triggers é preservado.
3. Retira privilégios de `TRUNCATE`, `REFERENCES` e `TRIGGER` das roles cliente nas tabelas do app, além de bloquear criação/exclusão direta de perfis e grants de tabela de leitura/edição para `PUBLIC`. O cadastro continua usando o trigger; os grants de colunas para autenticados não mudam.

Não rodar o SQL sem aprovação. Em homologação, confirmar o histórico de migrations, comparar `pg_policies`, `pg_class.relrowsecurity`, grants de tabela/coluna e `pg_proc.proacl`, `prosecdef` e `proconfig` antes/depois. Usar `anon`, dois usuários autenticados distintos e o proprietário: confirmar ausência de acesso cruzado a métricas e histórico detalhado, testar as quatro operações permitidas/negadas por relação, e validar as RPCs e os triggers legítimos após a mudança. Se houver políticas extras no ambiente, avaliá-las em conjunto: políticas permissivas são combinadas com `OR`.

## Roteiro de regressão em homologação

Checks locais realizados: TypeScript, build de produção e `git diff --check`. No Preview, sem envio de formulários, foram verificados os modos de cadastro e recuperação e a preservação das quatro rotas protegidas enquanto não há sessão. Os cenários abaixo dependem de conta de teste e Supabase de homologação.

- Cadastro com e sem confirmação habilitada, cadastro repetido e resposta com erro; link válido, expirado e reutilizado; login inválido, ainda não confirmado e bem-sucedido; recuperação com e-mail existente/inexistente, redefinição e nova senha. Confirmar as URLs de redirecionamento autorizadas no Supabase sem alterá-las em produção.
- Verificar carregamento inicial, erros de rede e retry; repetir cliques durante gravações. Em fichas, testar criar, editar, ativar e excluir a ativa mantendo o histórico.
- Iniciar, salvar séries, cancelar, concluir com foto e sem foto, simular falha de upload/publicação e excluir do histórico. Confirmar que as observações privadas não aparecem na legenda.
- Editar perfil/medidas/avatar; publicar e editar legenda, substituir/remover foto, excluir post, curtir, comentar, compartilhar e seguir/deixar de seguir. Verificar estados parciais quando uma gravação subsequente falhar.
- Recarregar e abrir diretamente `#/profile/:username`, `#/post/:postId`, `#/evolucao` e `#/historico`; verificar Voltar, navegação do navegador, teclado e layout móvel/desktop.

## Ajustes de segurança no Supabase

- Revogadas as permissões diretas de anon nas tabelas do aplicativo.
- Removidos privilégios de TRUNCATE, REFERENCES e TRIGGER de authenticated.
- Restauradas as permissões SELECT e UPDATE de authenticated na tabela users.
- Mantido o RLS nas tabelas, com políticas de acesso por usuário.
- Revisadas as permissões de execução das RPCs utilizadas pela aplicação.
