-- Módulo 08: torna global, por usuário, a identidade dos exercícios nas metas.
-- Esta migration não cria, mescla ou exclui metas. Metas duplicadas permanecem
-- como registros distintos para preservar todos os alvos e estados de conclusão.
BEGIN;

DO $migration$
DECLARE
  goal RECORD;
  legacy_key JSONB;
  exercise_name TEXT;
  normalized_name TEXT;
BEGIN
  FOR goal IN
    SELECT id, exercise_key
    FROM public.personal_goals
    WHERE kind = 'load'
      AND exercise_key IS NOT NULL
      AND exercise_key NOT LIKE 'exercise:%'
    FOR UPDATE
  LOOP
    BEGIN
      legacy_key := goal.exercise_key::JSONB;

      -- O formato antigo inequívoco é [cycleId, dayId, exerciseId, name].
      IF jsonb_typeof(legacy_key) = 'array'
        AND jsonb_array_length(legacy_key) >= 4
        AND jsonb_typeof(legacy_key -> 3) = 'string'
      THEN
        exercise_name := regexp_replace(
          btrim(legacy_key ->> 3),
          '[[:space:]]+',
          ' ',
          'g'
        );
        normalized_name := translate(
          lower(exercise_name),
          'áàâãäåéèêëíìîïóòôõöúùûüçñýÿ',
          'aaaaaaeeeeiiiiooooouuuucnyy'
        );

        IF normalized_name <> '' THEN
          UPDATE public.personal_goals
          SET exercise_key = 'exercise:' || normalized_name,
              exercise_label = exercise_name
          WHERE id = goal.id;
        END IF;
      END IF;
    EXCEPTION
      WHEN invalid_text_representation THEN
        -- Chaves que não são JSON legado ficam intactas para revisão manual.
        RAISE NOTICE 'Meta % preservada: chave não reconhecida.', goal.id;
    END;
  END LOOP;

  IF EXISTS (
    SELECT 1
    FROM public.personal_goals
    WHERE kind = 'load'
      AND exercise_key LIKE 'exercise:%'
    GROUP BY user_id, exercise_key
    HAVING count(*) > 1
  ) THEN
    RAISE NOTICE 'Metas duplicadas por exercício foram preservadas como registros distintos.';
  END IF;
END;
$migration$;

COMMIT;
