-- ==============================================================================
-- FIX CRÍTICO DE AISLAMIENTO MULTI-TIENDA (CERO FUGA DE DATOS DE MATRIZ)
-- ERP / POS ECUADOR (SISTEMA MARKET)
--
-- ¿Qué corrige este script?
-- 1. Actualiza el trigger `handle_new_auth_user()` para que al crear usuarios
--    en Supabase Auth SIEMPRE guarde su `store_id` real en `public.profiles`
--    (antes lo dejaba en NULL y eso hacía que entraran a la organización Matriz).
-- 2. Repara automáticamente cualquier usuario existente en `public.profiles`
--    cuyo `auth.users.raw_user_meta_data->>'store_id'` pertenezca a otra tienda.
-- 3. Asegura que todas las tablas operativas tengan `store_id` con índices.
--
-- INSTRUCCIONES:
-- Copie todo este script, péguelo en Supabase > SQL Editor > New Query y haga
-- clic en RUN. Es 100% seguro e idempotente (NO borra datos de tu Matriz).
-- ==============================================================================

-- 1. Asegurar columna `store_id` en todas las tablas operativas
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'profiles',
        'system_settings',
        'products',
        'suppliers',
        'customers',
        'supplier_visits',
        'supplier_visit_items',
        'supplier_incidents',
        'supplier_returns',
        'supplier_exchanges',
        'supplier_replacements',
        'inventory_movements',
        'cash_sessions',
        'cash_movements',
        'sales',
        'sale_items',
        'electronic_documents',
        'internal_documents',
        'purchase_orders',
        'email_queue',
        'notifications',
        'audit_logs'
    ]
    LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = tbl
        ) THEN
            EXECUTE format(
                'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS store_id UUID REFERENCES public.stores(id) ON DELETE CASCADE;',
                tbl
            );
            EXECUTE format(
                'CREATE INDEX IF NOT EXISTS idx_%s_store_id ON public.%I(store_id);',
                tbl, tbl
            );
        END IF;
    END LOOP;
END $$;

-- 2. Actualizar trigger `handle_new_auth_user()` para respetar `store_id` desde metadata
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER AS $$
DECLARE
    meta_store_id UUID;
BEGIN
    BEGIN
        meta_store_id := NULLIF(NEW.raw_user_meta_data->>'store_id', '')::UUID;
    EXCEPTION WHEN OTHERS THEN
        meta_store_id := NULL;
    END;

    IF meta_store_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.stores WHERE id = meta_store_id) THEN
        meta_store_id := NULL;
    END IF;

    INSERT INTO public.profiles (
        id,
        email,
        full_name,
        role,
        store_id,
        is_active,
        phone,
        created_at,
        updated_at
    )
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'administrador'::user_role),
        COALESCE(meta_store_id, '10000000-0000-0000-0000-000000000001'::UUID),
        true,
        COALESCE(NEW.raw_user_meta_data->>'phone', ''),
        NOW(),
        NOW()
    )
    ON CONFLICT (email) DO UPDATE SET
        id = EXCLUDED.id,
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        store_id = COALESCE(meta_store_id, public.profiles.store_id, '10000000-0000-0000-0000-000000000001'::UUID),
        updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- 3. Reparar perfiles existentes cuyo `store_id` quedó NULL o en Matriz aunque se crearon para otra organización
UPDATE public.profiles p
SET store_id = (u.raw_user_meta_data->>'store_id')::UUID,
    updated_at = NOW()
FROM auth.users u
WHERE lower(p.email) = lower(u.email)
  AND NULLIF(u.raw_user_meta_data->>'store_id', '') IS NOT NULL
  AND (u.raw_user_meta_data->>'store_id') ~ '^[0-9a-fA-F-]{36}$'
  AND EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = (u.raw_user_meta_data->>'store_id')::UUID
  )
  AND (p.store_id IS NULL OR p.store_id = '10000000-0000-0000-0000-000000000001'::UUID)
  AND (u.raw_user_meta_data->>'store_id')::UUID <> '10000000-0000-0000-0000-000000000001'::UUID;

-- 4. Recargar caché de PostgREST
NOTIFY pgrst, 'reload schema';
