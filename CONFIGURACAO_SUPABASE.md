# Configuração do Supabase - Forge Tracker

## Passos para configurar o banco de dados

### 1. Acesse o painel do Supabase
Vá para [https://supabase.com/dashboard](https://supabase.com/dashboard) e faça login na sua conta.

### 2. Selecione seu projeto
Escolha o projeto que está conectado a este aplicativo.

### 3. Execute o script SQL
1. No menu lateral, clique em **"SQL Editor"**
2. Clique em **"New Query"**
3. Copie todo o conteúdo do arquivo `SUPABASE_SETUP.sql`
4. Cole no editor SQL
5. Clique em **"Run"** ou pressione `Ctrl+Enter`

Aguarde a execução completar. Você verá mensagens de sucesso indicando que as tabelas foram criadas.

### 4. Verifique as tabelas criadas
1. No menu lateral, clique em **"Table Editor"**
2. Você deve ver as seguintes tabelas:
   - `users` - Perfis de usuários
   - `cycles` - Fichas de treino
   - `sessions` - Sessões de treino registradas
   - `posts` - Posts do feed social
   - `post_likes` - Curtidas do feed
   - `post_comments` - Comentários do feed
   - `following` - Lista de usuários seguidos

### 5. Configure o Storage (Opcional)
Para upload de fotos:
1. No menu lateral, clique em **"Storage"**
2. Verifique se o bucket `forge-photos` foi criado
3. Se não foi criado automaticamente, crie manualmente:
   - Clique em **"New bucket"**
   - Nome: `forge-photos`
   - Marque como **"Public"**
   - Clique em **"Create bucket"**

### 6. Teste a aplicação
Agora você pode:
1. Criar uma conta na aplicação
2. Fazer login
3. Começar a registrar seus treinos
4. Compartilhar progressão no feed

### Atualização para fichas personalizadas

Se o banco já estava configurado, execute novamente o arquivo completo
`SUPABASE_SETUP.sql`. A migração:

- preserva todas as fichas e sessões existentes;
- adiciona `is_active`, `sort_order` e `updated_at` em `cycles`;
- marca uma ficha existente por usuário como ativa;
- cria a função segura `activate_cycle` para trocar a ficha ativa.

### Módulo 02: registro e histórico de treinos

Para um banco que já está configurado, **não execute novamente o setup inicial**.
No SQL Editor, execute somente:

`supabase/migrations/202506120001_workout_history.sql`

Essa migração incremental:

- preserva a tabela `sessions` e todos os registros existentes;
- adiciona status, horários, duração e snapshots da ficha e divisão;
- cria `session_exercises` e `session_sets` para registrar cada série separadamente;
- converte o conteúdo legado de `sets_data` quando disponível;
- habilita RLS nas novas tabelas e restringe cada registro ao proprietário da sessão.

Depois de executar a migração, recarregue o aplicativo. Os novos treinos passam a
ser salvos desde o momento em que o botão **Iniciar treino** é acionado.

## Variáveis de Ambiente

Configure estas variáveis no ambiente de publicação (o cliente usa os valores do arquivo apenas como fallback):

- `VITE_SUPABASE_URL` - URL do seu projeto
- `VITE_SUPABASE_ANON_KEY` - Chave anônima pública
- `VITE_SUPABASE_PROJECT_ID` - ID do projeto

## Segurança (RLS - Row Level Security)

O script SQL configurou automaticamente políticas de segurança que garantem:

- ✅ Usuários só podem ver e editar seus próprios dados
- ✅ Posts são visíveis para todos os usuários autenticados
- ✅ Apenas o dono pode deletar/editar seus próprios posts
- ✅ Upload de fotos protegido por autenticação

## Solução de Problemas

### Erro: "relation already exists"
Isso é normal se você executar o script mais de uma vez. As tabelas já existem e o script usa `IF NOT EXISTS` para evitar erros.

### Erro ao fazer login
1. Verifique se a tabela `users` foi criada
2. Tente criar uma nova conta
3. Verifique os logs no painel do Supabase em **"Authentication" > "Logs"**

### Posts não aparecem no feed
1. Verifique se a tabela `posts` foi criada
2. Complete pelo menos um treino para gerar um post automaticamente
3. Verifique as políticas RLS em **"Authentication" > "Policies"**

## Próximos Passos

Após configurar o banco de dados, você pode:

1. **Personalizar fichas de treino** - Crie suas próprias divisões de treino
2. **Registrar progressão** - Acompanhe carga e repetições semana a semana
3. **Compartilhar resultados** - Publique fotos e conquistas no feed
4. **Analisar evolução** - Veja gráficos de progressão de carga

---

**Desenvolvido com ⚔️ para atletas que buscam progressão constante**
