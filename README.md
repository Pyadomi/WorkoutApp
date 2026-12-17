#  Sistema de Treino

Aplicação completa de rastreamento de treinos em TypeScript/React com autenticação e banco de dados Supabase.

##  Características

- ✅ **Autenticação completa** - Login e registro com Supabase Auth
- ✅ **Rastreamento de treinos** - Registre séries, repetições e carga
- ✅ **Fichas personalizadas** - Crie, edite, ordene e ative seus próprios planejamentos
- ✅ **Progressão semanal** - Acompanhe sua evolução semana a semana
- ✅ **Feed social** - Compartilhe seus treinos e progressão
- ✅ **Upload de fotos** - Registre sua transformação visual
- ✅ **Banco de dados em nuvem** - Seus dados sincronizados e seguros
- ✅ **Interface mobile-first** - Otimizada para uso no celular

##  Pré-requisitos

1. **Conta no Supabase** - [supabase.com](https://supabase.com)
2. **Projeto Supabase conectado** - Você já conectou via Figma Make

##  Configuração do Banco de Dados

### Passo 1: Executar o Script SQL

1. Acesse [Supabase Dashboard](https://supabase.com/dashboard)
2. Selecione seu projeto
3. Vá em **SQL Editor** → **New Query**
4. Copie todo o conteúdo do arquivo `SUPABASE_SETUP.sql`
5. Cole no editor e clique em **Run**

### Passo 2: Verificar Tabelas

Após executar o script, verifique em **Table Editor** se as tabelas foram criadas:

- ✅ `users` - Perfis de usuários
- ✅ `cycles` - Fichas de treino
- ✅ `sessions` - Sessões de treino registradas
- ✅ `posts` - Posts do feed social
- ✅ `following` - Lista de usuários seguidos

### Passo 3: Configurar Storage (Opcional)

Para upload de fotos:

1. Vá em **Storage**
2. Verifique se o bucket `forge-photos` foi criado
3. Se não, crie manualmente e marque como **Public**

## Como Usar

### 1. Criar Conta

1. Abra a aplicação
2. Clique em **Registro**
3. Preencha nome, username, email e senha
4. Faça login

### 2. Criar uma ficha

1. Abra a aba **FICHAS**
2. Clique em **Nova ficha**
3. Informe nome, descrição e duração
4. Adicione livremente as divisões e os exercícios
5. Configure séries, repetições alvo, descanso e observações
6. Salve e ative a ficha que deseja usar

### 3. Registrar Treinos

1. Na aba **TREINAR**:
   - Selecione a semana atual
   - Escolha o treino do dia (Upper A, Lower A, etc)
   - Preencha carga (kg) e repetições para cada série
   - Adicione observações opcionais
   - Anexe uma foto de progressão (opcional)
   - Clique em **Finalizar & Publicar**

### 4. Acompanhar Evolução

- **Barra de progresso** mostra treinos completados
- **Comparação automática** com treinos anteriores
- **Feed social** com todos os seus posts

### 5. Feed Social

- Veja posts de todos os usuários
- Curta e comente progressos
- Inspire-se e seja inspirado

## Funcionalidades por Tab

###  TREINAR (hoje)
- Seleção de ficha ativa
- Navegação por semanas
- Escolha de treino do dia
- Registro de séries com carga e reps
- Upload de foto de progressão
- Observações por sessão
- Finalização e publicação automática

###  FEED
- Posts de treinos concluídos
- Fotos de progressão
- Sistema de curtidas
- Comentários
- Data e treino realizado

###  PERFIL
- Informações do usuário
- Estatísticas de treinos
- Total de posts
- Bio personalizável



## 🔒 Segurança

O sistema usa **Row Level Security (RLS)** do Supabase:

-  Usuários só veem seus próprios dados
-  Posts são públicos para usuários autenticados
-  Ninguém pode editar dados de outros
-  Upload de fotos protegido por autenticação

##  Solução de Problemas

### "Erro ao carregar perfil"
→ Execute o script SQL `SUPABASE_SETUP.sql`

### "relation does not exist"
→ As tabelas não foram criadas. Execute o SQL novamente

### Login não funciona
→ Verifique se a tabela `users` existe

### Posts não aparecem
→ Complete pelo menos um treino para gerar posts

### Fotos não fazem upload
→ Verifique se o bucket `forge-photos` existe e é público

##  Estrutura do Projeto

```
src/
├── app/
│   ├── components/
│   │   ├── Auth.tsx          # Login e registro
│   │   └── Icons.tsx          # Biblioteca de ícones SVG
│   ├── types.ts               # Tipos TypeScript
│   ├── presets.ts             # Fichas de treino pré-configuradas
│   ├── supabaseClient.ts      # Cliente Supabase
│   └── App.tsx                # Componente principal
├── styles/
│   └── theme.css              # Estilos e animações
└── imports/
    └── forge_tracker_premium.html  # Código HTML original

SUPABASE_SETUP.sql             # Script de configuração do BD
CONFIGURACAO_SUPABASE.md       # Guia detalhado de configuração
README.md                      # Este arquivo
```

##  Próximos Passos

Após configurar tudo:

1. **Crie sua conta** no app
2. **Faça login**
3. **Complete seu primeiro treino**
4. **Veja o post aparecer no feed**
5. **Acompanhe sua progressão** semana a semana


 "Transforme seu treino em progressão contínua"

Criado para quem:
-  Leva o treino a sério
-  Quer ver progressão real em carga
-  Busca constância acima de perfeição
-  Valoriza dados objetivos

---


##  Suporte

Problemas com:
- **Supabase**: Consulte `CONFIGURACAO_SUPABASE.md`
- **SQL**: Verifique o arquivo `SUPABASE_SETUP.sql`
- **Funcionalidades**: Leia este README completamente


