-- ==============================================================================
-- NEXORA HOME — Supabase Production Database Schema & RLS Security Policies
-- ==============================================================================
-- Инструкция по применению:
-- 1. Откройте панель управления Supabase: https://supabase.com/dashboard
-- 2. Перейдите в ваш проект -> вкладка "SQL Editor"
-- 3. Нажмите "New Query", скопируйте и вставьте весь текст этого скрипта
-- 4. Нажмите "Run" (Запустить)
-- ==============================================================================

-- 1. Создание таблицы проектов (projects)
CREATE TABLE IF NOT EXISTS public.projects (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL DEFAULT 'Новый проект',
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    thumbnail TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Комментарии к таблице и полям
COMMENT ON TABLE public.projects IS 'Архитектурные 3D-проекты пользователей NEXORA HOME';
COMMENT ON COLUMN public.projects.id IS 'Уникальный строковый идентификатор проекта (например proj_123456789)';
COMMENT ON COLUMN public.projects.user_id IS 'Идентификатор владельца из auth.users';
COMMENT ON COLUMN public.projects.data IS 'Полный JSON-снимок состояния проекта (стены, мебель, помещения, сметы, метаданные)';

-- 2. Создание таблицы подложек и сканов планов (project_underlays)
CREATE TABLE IF NOT EXISTS public.project_underlays (
    project_id TEXT PRIMARY KEY REFERENCES public.projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE public.project_underlays IS 'CAD-подложки, калибровки масштаба и растровые сканы планов этажей';

-- 3. Индексы для высокой производительности выборки
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON public.projects(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_updated_at ON public.projects(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_project_underlays_user_id ON public.project_underlays(user_id);

-- 4. Функция и триггер для автоматического обновления updated_at
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS set_projects_updated_at ON public.projects;
CREATE TRIGGER set_projects_updated_at
    BEFORE UPDATE ON public.projects
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_underlays_updated_at ON public.project_underlays;
CREATE TRIGGER set_underlays_updated_at
    BEFORE UPDATE ON public.project_underlays
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- ==============================================================================
-- 5. ROW LEVEL SECURITY (RLS) — Изоляция данных пользователей
-- ==============================================================================

-- Включаем RLS для обеих таблиц
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_underlays ENABLE ROW LEVEL SECURITY;

-- Удаляем старые политики, если они существовали
DROP POLICY IF EXISTS "Users can view own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can insert own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can update own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can delete own projects" ON public.projects;

DROP POLICY IF EXISTS "Users can view own underlays" ON public.project_underlays;
DROP POLICY IF EXISTS "Users can insert own underlays" ON public.project_underlays;
DROP POLICY IF EXISTS "Users can update own underlays" ON public.project_underlays;
DROP POLICY IF EXISTS "Users can delete own underlays" ON public.project_underlays;

-- Политики для public.projects:
-- Чтение: только свои проекты
CREATE POLICY "Users can view own projects"
    ON public.projects
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Создание: только если user_id соответствует текущему авторизованному пользователю
CREATE POLICY "Users can insert own projects"
    ON public.projects
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

-- Обновление: только своих проектов
CREATE POLICY "Users can update own projects"
    ON public.projects
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Удаление: только своих проектов
CREATE POLICY "Users can delete own projects"
    ON public.projects
    FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- Политики для public.project_underlays:
CREATE POLICY "Users can view own underlays"
    ON public.project_underlays
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own underlays"
    ON public.project_underlays
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own underlays"
    ON public.project_underlays
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own underlays"
    ON public.project_underlays
    FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);
