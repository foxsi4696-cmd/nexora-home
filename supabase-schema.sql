-- ==============================================================================
-- NEXORA HOME — Hardened Supabase Production Database Schema & RLS Security
-- Version: 2.0 (Security Hardened & Fully Idempotent / Re-runnable)
-- ==============================================================================
-- Инструкция по применению:
-- 1. Откройте панель управления Supabase: https://supabase.com/dashboard
-- 2. Перейдите в ваш проект -> вкладка "SQL Editor"
-- 3. Нажмите "New Query", скопируйте и вставьте весь текст этого скрипта
-- 4. Нажмите "Run" (Запустить)
-- Скрипт можно запускать повторно сколько угодно раз без ошибок.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ТАБЛИЦА ПРОЕКТОВ (projects)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.projects (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL DEFAULT 'Новый проект',
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    thumbnail TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE public.projects IS 'Архитектурные 3D-проекты пользователей NEXORA HOME';
COMMENT ON COLUMN public.projects.id IS 'Уникальный строковый идентификатор проекта (например proj_123456789)';
COMMENT ON COLUMN public.projects.user_id IS 'Идентификатор владельца из auth.users';
COMMENT ON COLUMN public.projects.data IS 'Полный JSON-снимок состояния проекта (стены, мебель, помещения, сметы)';

-- ------------------------------------------------------------------------------
-- 2. ТАБЛИЦА ПОДЛОЖЕК ПЛАНОВ (project_underlays)
-- Связана строгим внешним ключом с public.projects
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_underlays (
    project_id TEXT PRIMARY KEY REFERENCES public.projects(id) ON DELETE CASCADE,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE public.project_underlays IS 'CAD-подложки, калибровки масштаба и растровые сканы планов этажей';
COMMENT ON COLUMN public.project_underlays.project_id IS 'Идентификатор связанного проекта (FOREIGN KEY на public.projects)';

-- ------------------------------------------------------------------------------
-- 3. ИНДЕКСЫ ДЛЯ ПРОИЗВОДИТЕЛЬНОСТИ
-- ------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON public.projects(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_updated_at ON public.projects(updated_at DESC);

-- ------------------------------------------------------------------------------
-- 4. ТРИГГЕРЫ АВТОМАТИЧЕСКОГО ОБНОВЛЕНИЯ updated_at
-- Гарантируют серверную фиксацию времени изменений в UTC
-- ------------------------------------------------------------------------------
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

-- ------------------------------------------------------------------------------
-- 5. ПРАВА ДОСТУПА В СХЕМЕ И ЧЕРЕЗ SUPABASE DATA API (PostgREST)
-- ------------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Разрешаем доступ только аутентифицированным пользователям
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.projects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.project_underlays TO authenticated;

-- Анонимной роли anon запрещаем любые действия с данными
REVOKE ALL ON TABLE public.projects FROM anon;
REVOKE ALL ON TABLE public.project_underlays FROM anon;

-- ------------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS) — СТРОГАЯ ИЗОЛЯЦИЯ ПОЛЬЗОВАТЕЛЕЙ
-- ------------------------------------------------------------------------------

-- Включаем RLS
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_underlays ENABLE ROW LEVEL SECURITY;

-- Удаляем старые политики для полной идемпотентности
DROP POLICY IF EXISTS "Users can view own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can insert own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can update own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can delete own projects" ON public.projects;

DROP POLICY IF EXISTS "Users can view own underlays" ON public.project_underlays;
DROP POLICY IF EXISTS "Users can insert own underlays" ON public.project_underlays;
DROP POLICY IF EXISTS "Users can update own underlays" ON public.project_underlays;
DROP POLICY IF EXISTS "Users can delete own underlays" ON public.project_underlays;

-- ПОЛИТИКИ ДЛЯ public.projects:
-- Чтение: только если запись принадлежит текущему пользователю
CREATE POLICY "Users can view own projects"
    ON public.projects
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Создание: только со своим user_id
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

-- ПОЛИТИКИ ДЛЯ public.project_underlays:
-- Безопасность 100%: доступ разрешен ТОЛЬКО если пользователь является владельцем
-- связанного проекта в таблице public.projects (p.user_id = auth.uid()).
-- Невозможно создать, прочитать или изменить подложку для чужого project_id!

-- Чтение подложки:
CREATE POLICY "Users can view own underlays"
    ON public.project_underlays
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.projects p
            WHERE p.id = project_underlays.project_id
              AND p.user_id = auth.uid()
        )
    );

-- Создание подложки: невозможно создать для чужого или несуществующего project_id
CREATE POLICY "Users can insert own underlays"
    ON public.project_underlays
    FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.projects p
            WHERE p.id = project_underlays.project_id
              AND p.user_id = auth.uid()
        )
    );

-- Обновление подложки: только владелец проекта
CREATE POLICY "Users can update own underlays"
    ON public.project_underlays
    FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.projects p
            WHERE p.id = project_underlays.project_id
              AND p.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.projects p
            WHERE p.id = project_underlays.project_id
              AND p.user_id = auth.uid()
        )
    );

-- Удаление подложки: только владелец проекта
CREATE POLICY "Users can delete own underlays"
    ON public.project_underlays
    FOR DELETE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.projects p
            WHERE p.id = project_underlays.project_id
              AND p.user_id = auth.uid()
        )
    );

-- ------------------------------------------------------------------------------
-- 7. ТАБЛИЦА ПОЛЬЗОВАТЕЛЬСКИХ ЦЕН (user_prices)
-- Перекрывает базовый prices.json индивидуальными ценами пользователя
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_prices (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    price_kzt NUMERIC NOT NULL CHECK (price_kzt >= 0),
    source TEXT DEFAULT 'не указан',
    status TEXT DEFAULT 'ориентировочно',
    price_date DATE NOT NULL DEFAULT CURRENT_DATE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    PRIMARY KEY (user_id, item_id)
);

ALTER TABLE public.user_prices ADD COLUMN IF NOT EXISTS price_date DATE NOT NULL DEFAULT CURRENT_DATE;

COMMENT ON TABLE public.user_prices IS 'Индивидуальные пользовательские цены материалов и мебели';
COMMENT ON COLUMN public.user_prices.user_id IS 'Идентификатор пользователя из auth.users';
COMMENT ON COLUMN public.user_prices.item_id IS 'Идентификатор позиции из каталога цен (item id)';
COMMENT ON COLUMN public.user_prices.price_kzt IS 'Пользовательская цена в тенге (неотрицательная)';
COMMENT ON COLUMN public.user_prices.price_date IS 'Дата актуальности цены позиции';

CREATE INDEX IF NOT EXISTS idx_user_prices_user_id ON public.user_prices(user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_prices TO authenticated;
REVOKE ALL ON TABLE public.user_prices FROM anon;

ALTER TABLE public.user_prices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own prices" ON public.user_prices;
DROP POLICY IF EXISTS "Users can insert own prices" ON public.user_prices;
DROP POLICY IF EXISTS "Users can update own prices" ON public.user_prices;
DROP POLICY IF EXISTS "Users can delete own prices" ON public.user_prices;

CREATE POLICY "Users can view own prices"
    ON public.user_prices
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own prices"
    ON public.user_prices
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own prices"
    ON public.user_prices
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own prices"
    ON public.user_prices
    FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

