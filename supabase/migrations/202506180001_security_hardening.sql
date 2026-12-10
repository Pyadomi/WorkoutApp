-- Módulo 07. Revisar e aprovar antes de executar; não modifica registros.
BEGIN;

-- O calendário está dentro do app autenticado. Sem acesso anônimo à rotina diária.
REVOKE EXECUTE ON FUNCTION public.get_profile_activity(uuid) FROM PUBLIC, anon;

-- Os grants diretos de anon podem existir por privilégios padrão do projeto.
REVOKE EXECUTE ON FUNCTION public.activate_cycle(text),
  public.get_profile_counts(uuid), public.get_profile_connections(uuid, text),
  public.get_feed_posts(), public.search_profiles(text) FROM PUBLIC, anon;

-- São funções de trigger, não RPCs. O trigger continua sendo executado pelo banco.
REVOKE EXECUTE ON FUNCTION public.handle_new_user(), public.sync_profile_to_posts(),
  public.prepare_follow_relationship(), public.sync_profile_to_following()
  FROM PUBLIC, anon, authenticated;

-- As referências da aplicação já são qualificadas; não procure em schemas graváveis.
ALTER FUNCTION public.handle_new_user() SET search_path = pg_catalog, pg_temp;
ALTER FUNCTION public.sync_profile_to_posts() SET search_path = pg_catalog, pg_temp;
ALTER FUNCTION public.prepare_follow_relationship() SET search_path = pg_catalog, pg_temp;
ALTER FUNCTION public.sync_profile_to_following() SET search_path = pg_catalog, pg_temp;
ALTER FUNCTION public.get_profile_counts(uuid) SET search_path = pg_catalog, pg_temp;
ALTER FUNCTION public.get_profile_connections(uuid, text) SET search_path = pg_catalog, pg_temp;
ALTER FUNCTION public.search_profiles(text) SET search_path = pg_catalog, pg_temp;
ALTER FUNCTION public.get_profile_activity(uuid) SET search_path = pg_catalog, pg_temp;
ALTER FUNCTION public.get_feed_posts() SET search_path = pg_catalog, pg_temp;
ALTER FUNCTION public.activate_cycle(text) SET search_path = pg_catalog, pg_temp;

-- RLS não é aplicado a TRUNCATE. Nenhuma dessas operações é usada pelo cliente.
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.users, public.cycles, public.sessions,
  public.session_exercises, public.session_sets, public.user_body_metrics,
  public.posts, public.post_likes, public.post_comments, public.following
  FROM PUBLIC, anon, authenticated;

-- O cadastro cria perfis pelo trigger; inserir diretamente não é necessário.
REVOKE INSERT, DELETE ON public.users FROM PUBLIC, anon, authenticated;
REVOKE SELECT, UPDATE ON public.users FROM PUBLIC;

COMMIT;
