# Módulos 8 e 9 — implantação e validação

## Supabase

Executar manualmente, **primeiro em homologação**, `supabase/migrations/202506190001_body_evolution_goals.sql`. Pré-requisito: `SUPABASE_SETUP.sql` e migrations funcionais dos módulos anteriores já aplicados. Se o endurecimento do módulo 7 (`202506180001_security_hardening.sql`) ainda estiver pendente, ele continua sujeito à aprovação própria.

A migration nova preserva `user_body_metrics` como medida atual do perfil, cuja chave primária é o usuário. Ela cria; não substitui nem apaga tabelas ou medições existentes. O histórico de pesagens recebe uma entrada por medida já cadastrada, datada pelo `updated_at` disponível em UTC. Não há pesagens sintéticas. Alterações de peso no perfil alimentam o histórico, e o último registro volta a atualizar a medida do perfil quando existe uma linha de métricas. Excluir a última entrada esvazia o histórico, mas preserva a última medida legada e a altura do perfil. Uma pesagem pode ser registrada antes do preenchimento de altura.

Pesagens e metas são privadas por RLS, com leitura e gravação vinculadas a `auth.uid()` e sem acesso anônimo. Os triggers são executados como invocador. A melhor carga considera séries concluídas e válidas de treinos concluídos; a chave combina ficha, divisão, ID e nome do exercício para não fundir variações. Histórico legado sem vínculo inequívoco não entra no cálculo. Uma meta pode ser marcada como concluída pelo usuário; “Alvo alcançado” é um estado calculado a partir dos registros atuais.

## Preview da Vercel (Supabase de homologação)

1. Aplicar a migration no ambiente de teste. Entrar com dois usuários e validar isolamento de SELECT/INSERT/UPDATE/DELETE para pesagens e metas, inclusive sem sessão. Confirmar com uma conta existente que o peso original foi importado e que altura e perfil continuam intactos.
2. Em `#/peso`, verificar cada intervalo, inclusive sem registros, fronteiras de calendário, edição/exclusão, recarga da página e várias pesagens no mesmo dia. Confirmar peso atual, primeira pesagem e diferença dentro do período. Alterar o peso pelo perfil e conferir a nova entrada; alterar só a altura não deve gerar pesagem.
3. Em `#/metas`, verificar ganho e perda de peso, primeira pesagem obrigatória, progresso regressivo, alvo alcançado, edição, conclusão, reabertura e exclusão. Criar metas de carga para exercícios homônimos em fichas diferentes, registrar séries válidas e inválidas e confirmar que a melhor carga não mistura exercícios. Excluir um treino e verificar o recálculo.
4. Em 320–390 px, tablet e desktop, verificar navegação, teclado, rolagem, alvos de toque, gráficos e safe areas. Regressão: ficha, início/execução/conclusão do treino, histórico, perfil, seguidores, feed, comentários, autenticação e recuperação. Recarregar links diretos de todas as áreas.
5. Em HTTPS, inspecionar o manifest e os ícones, adicionar à tela inicial e verificar a abertura em `#/inicio` em modo standalone nos navegadores que permitem instalação. Não há service worker ou cache offline de operações; a disponibilidade da instalação depende do navegador.

Ajuste de validação e documentação.
