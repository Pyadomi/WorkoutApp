# Forge Tracker Premium - Sistema de Treino com Supabase

Aplicação completa de rastreamento de treinos em TypeScript/React com autenticação e banco de dados Supabase.

## 🚀 Características

- ✅ **Autenticação completa** - Login e registro com Supabase Auth
- ✅ **Rastreamento de treinos** - Registre séries, repetições e carga
- ✅ **Fichas personalizadas** - Crie, edite, ordene e ative seus próprios planejamentos
- ✅ **Progressão semanal** - Acompanhe sua evolução semana a semana
- ✅ **Feed social** - Compartilhe seus treinos e progressão
- ✅ **Upload de fotos** - Registre sua transformação visual
- ✅ **Banco de dados em nuvem** - Seus dados sincronizados e seguros
- ✅ **Interface mobile-first** - Otimizada para uso no celular

## 📋 Pré-requisitos

1. **Conta no Supabase** - [supabase.com](https://supabase.com)
2. **Projeto Supabase conectado** - Você já conectou via Figma Make

## 🛠️ Configuração do Banco de Dados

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

## 🎯 Como Usar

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
   - Use os botões + e - para ajustar rapidamente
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

## 📱 Funcionalidades por Tab

### 🏋️ TREINAR (hoje)
- Seleção de ficha ativa
- Navegação por semanas
- Escolha de treino do dia
- Registro de séries com carga e reps
- Upload de foto de progressão
- Observações por sessão
- Finalização e publicação automática

### 📱 FEED
- Posts de treinos concluídos
- Fotos de progressão
- Sistema de curtidas
- Comentários
- Data e treino realizado

### 👤 PERFIL
- Informações do usuário
- Estatísticas de treinos
- Total de posts
- Bio personalizável

## 🎨 Fichas de Treino Incluídas

As fichas abaixo continuam disponíveis para contas que já as possuíam. Novas contas
não recebem divisões obrigatórias: cada usuário monta suas próprias fichas na aba
**FICHAS**.

### Hipertrofia (Cutting) - 8 semanas
Divisão Upper/Lower focada em manter massa muscular:
- **Upper A** - Peito, costas, ombros, braços
- **Lower A** - Agachamento, posterior, panturrilha
- **Upper B** - Variação de superiores
- **Lower B** - Variação de inferiores

### Powerbuilding (Bulking) - 10 semanas
Foco híbrido força + hipertrofia:
- **Upper A (Força)** - 3-5 reps compostos
- **Lower A (Força)** - 3-5 reps agachamento/terra
- **Upper B (Hipertrofia)** - 8-12 reps
- **Lower B (Hipertrofia)** - 8-12 reps

## 🔒 Segurança

O sistema usa **Row Level Security (RLS)** do Supabase:

- ✅ Usuários só veem seus próprios dados
- ✅ Posts são públicos para usuários autenticados
- ✅ Ninguém pode editar dados de outros
- ✅ Upload de fotos protegido por autenticação

## 🐛 Solução de Problemas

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

## 📁 Estrutura do Projeto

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

## 🎯 Próximos Passos

Após configurar tudo:

1. **Crie sua conta** no app
2. **Faça login**
3. **Complete seu primeiro treino**
4. **Veja o post aparecer no feed**
5. **Acompanhe sua progressão** semana a semana

## 💡 Dicas de Uso

- **Progressão gradual**: Aumente 2-5% de carga por semana
- **Registre sempre**: Mesmo treinos ruins são dados valiosos
- **Compare semanalmente**: Veja suas cargas da semana anterior
- **Use fotos**: Progressão visual motiva muito
- **Seja consistente**: O app mostra claramente sua frequência

## ⚔️ Filosofia Forge Tracker

> "Transforme seu treino em progressão contínua"

O Forge Tracker foi criado para atletas que:
- ✅ Levam o treino a sério
- ✅ Querem ver progressão real em carga
- ✅ Buscam constância acima de perfeição
- ✅ Valorizam dados objetivos

---

**Desenvolvido com ⚔️ para guerreiros da força**

## 🆘 Suporte

Problemas com:
- **Supabase**: Consulte `CONFIGURACAO_SUPABASE.md`
- **SQL**: Verifique o arquivo `SUPABASE_SETUP.sql`
- **Funcionalidades**: Leia este README completamente

## 📝 Notas Importantes

⚠️ **Este é um ambiente de prototipagem**
- Não use para dados altamente sensíveis
- Não armazene informações médicas críticas
- Ideal para uso pessoal e pequenos grupos

✅ **Perfeito para**
- Rastreamento pessoal de treinos
- Grupos de treino e amigos
- Acompanhamento de progressão
- Motivação e consistência

---

Bons treinos! 🔥💪
