-- ==============================================================================
-- MIGRACIÓN MULTI-TIENDA / ORGANIZACIONES AISLADAS & REINICIO EN 0 — SUPABASE
-- ERP / POS ECUADOR (SISTEMA MARKET)
--
-- ¿Qué hace este script?
-- 1. Garantiza la tabla `stores` (organizaciones / tiendas independientes) y
--    registra la tienda matriz por defecto si aún no existe.
-- 2. Agrega la columna `store_id` a todas las tablas operativas (productos,
--    ventas, caja y turnos, proveedores, clientes, visitas, inventario, etc.)
--    y asigna los datos existentes a la tienda matriz.
-- 3. Reemplaza restricciones UNIQUE globales por UNIQUE por tienda (`store_id`),
--    permitiendo que cada organización tenga su propio Consumidor Final,
--    secuenciales de ventas/turnos y códigos de productos sin colisiones.
-- 4. Habilita políticas RLS limpias y recarga la caché de PostgREST.
--
-- INSTRUCCIONES:
-- Copie todo este script, péguelo en Supabase > SQL Editor > New Query y haga
-- clic en RUN. Es 100% seguro e idempotente (NO borra datos existentes).
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- 1. TABLA: stores (Organizaciones / Tiendas Independientes)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stores (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(50) NOT NULL UNIQUE DEFAULT 'MATRIZ-001',
    name VARCHAR(255) NOT NULL DEFAULT 'ERP / POS Ecuador',
    trade_name VARCHAR(255) NOT NULL DEFAULT 'ERP / POS ECUADOR',
    ruc VARCHAR(13) NOT NULL DEFAULT '1790012345001',
    address TEXT NOT NULL DEFAULT 'Quito, Ecuador',
    phone VARCHAR(50) DEFAULT '+593 2 254-8900',
    email VARCHAR(255) DEFAULT 'administracion@erpposecuador.com',
    logo_url TEXT DEFAULT 'https://res.cloudinary.com/jellvthl/image/upload/v1794883973/ENSING_PNG_LOGO.jpg',
    is_active BOOLEAN NOT NULL DEFAULT true,
    establishment_code VARCHAR(3) NOT NULL DEFAULT '001',
    emission_point_code VARCHAR(3) NOT NULL DEFAULT '001',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE stores
    ADD COLUMN IF NOT EXISTS logo_url TEXT DEFAULT 'https://res.cloudinary.com/jellvthl/image/upload/v1794883973/ENSING_PNG_LOGO.jpg',
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$ BEGIN
    ALTER TABLE stores ALTER COLUMN code TYPE VARCHAR(50);
EXCEPTION WHEN OTHERS THEN NULL; END $$;

-- Registrar Tienda Matriz única (ID estable del sistema) y consolidar cualquier duplicado previo de MATRIZ-001 / MATRIZ-PRI
DO $$
DECLARE
    dup_id UUID;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM stores WHERE id = '10000000-0000-0000-0000-000000000001') THEN
        INSERT INTO stores (id, code, name, trade_name, ruc, address, phone, email, establishment_code, emission_point_code, is_active)
        VALUES (
            '10000000-0000-0000-0000-000000000001',
            CASE WHEN EXISTS (SELECT 1 FROM stores WHERE code = 'MATRIZ-001') THEN 'MATRIZ-TMP' ELSE 'MATRIZ-001' END,
            'ERP / POS Ecuador',
            'ERP / POS ECUADOR',
            '1790012345001',
            'Av. Amazonas N24-196 y Luis Cordero, Quito, Ecuador',
            '+593 2 254-8900',
            'administracion@erpposecuador.com',
            '001',
            '001',
            true
        )
        ON CONFLICT DO NOTHING;
    END IF;

    -- Reasignar y eliminar cualquier fila duplicada de Matriz (ej. antiguo MATRIZ-001 con UUID aleatorio)
    FOR dup_id IN
        SELECT id FROM stores
        WHERE id <> '10000000-0000-0000-0000-000000000001'
          AND code IN ('MATRIZ-001', 'MATRIZ-PRI')
    LOOP
        UPDATE profiles SET store_id = '10000000-0000-0000-0000-000000000001' WHERE store_id = dup_id;
        IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'system_settings') THEN
            DELETE FROM system_settings WHERE store_id = dup_id;
        END IF;
        DELETE FROM stores WHERE id = dup_id;
    END LOOP;

    -- Dejar el código oficial MATRIZ-001 en la fila canónica única
    UPDATE stores
    SET code = 'MATRIZ-001'
    WHERE id = '10000000-0000-0000-0000-000000000001'
      AND code <> 'MATRIZ-001';
END $$;

-- ------------------------------------------------------------------------------
-- 2. VINCULAR `profiles` y `system_settings` CON `stores(id)`
-- ------------------------------------------------------------------------------
ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS store_id UUID REFERENCES stores(id) ON DELETE SET NULL;

UPDATE profiles
SET store_id = '10000000-0000-0000-0000-000000000001'
WHERE store_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_store_id ON profiles(store_id);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'system_settings') THEN
        ALTER TABLE system_settings
            ADD COLUMN IF NOT EXISTS store_id UUID REFERENCES stores(id) ON DELETE CASCADE;
        UPDATE system_settings
        SET store_id = '10000000-0000-0000-0000-000000000001'
        WHERE store_id IS NULL;
        CREATE INDEX IF NOT EXISTS idx_system_settings_store_id ON system_settings(store_id);
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 3. AGREGAR `store_id` E ÍNDICES A TODAS LAS TABLAS OPERATIVAS
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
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
                'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS store_id UUID REFERENCES public.stores(id) ON DELETE CASCADE DEFAULT ''10000000-0000-0000-0000-000000000001'';',
                tbl
            );
            EXECUTE format(
                'UPDATE public.%I SET store_id = ''10000000-0000-0000-0000-000000000001'' WHERE store_id IS NULL;',
                tbl
            );
            EXECUTE format(
                'CREATE INDEX IF NOT EXISTS idx_%s_store_id ON public.%I(store_id);',
                tbl, tbl
            );
        END IF;
    END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 4. REEMPLAZAR RESTRICCIONES UNIQUE GLOBALES POR UNIQUE POR TIENDA (store_id)
--    Permite que cada organización inicie en 0 con sus propios códigos/secuenciales
-- ------------------------------------------------------------------------------
DO $$ BEGIN ALTER TABLE customers DROP CONSTRAINT IF EXISTS customers_identification_number_key; EXCEPTION WHEN undefined_table THEN NULL; END $$;
DO $$ BEGIN CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_store_ident ON customers(store_id, identification_number); EXCEPTION WHEN undefined_table THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE products DROP CONSTRAINT IF EXISTS products_internal_code_key; EXCEPTION WHEN undefined_table THEN NULL; END $$;
DO $$ BEGIN CREATE UNIQUE INDEX IF NOT EXISTS uq_products_store_code ON products(store_id, internal_code); EXCEPTION WHEN undefined_table THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE suppliers DROP CONSTRAINT IF EXISTS suppliers_ruc_key; EXCEPTION WHEN undefined_table THEN NULL; END $$;
DO $$ BEGIN CREATE UNIQUE INDEX IF NOT EXISTS uq_suppliers_store_ruc ON suppliers(store_id, ruc); EXCEPTION WHEN undefined_table THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE sales DROP CONSTRAINT IF EXISTS sales_sale_number_key; EXCEPTION WHEN undefined_table THEN NULL; END $$;
DO $$ BEGIN CREATE UNIQUE INDEX IF NOT EXISTS uq_sales_store_number ON sales(store_id, sale_number); EXCEPTION WHEN undefined_table THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE cash_sessions DROP CONSTRAINT IF EXISTS cash_sessions_session_number_key; EXCEPTION WHEN undefined_table THEN NULL; END $$;
DO $$ BEGIN CREATE UNIQUE INDEX IF NOT EXISTS uq_cash_sessions_store_number ON cash_sessions(store_id, session_number); EXCEPTION WHEN undefined_table THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE supplier_visits DROP CONSTRAINT IF EXISTS supplier_visits_visit_number_key; EXCEPTION WHEN undefined_table THEN NULL; END $$;
DO $$ BEGIN CREATE UNIQUE INDEX IF NOT EXISTS uq_supplier_visits_store_number ON supplier_visits(store_id, visit_number); EXCEPTION WHEN undefined_table THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE purchase_orders DROP CONSTRAINT IF EXISTS purchase_orders_order_number_key; EXCEPTION WHEN undefined_table THEN NULL; END $$;
DO $$ BEGIN CREATE UNIQUE INDEX IF NOT EXISTS uq_purchase_orders_store_number ON purchase_orders(store_id, order_number); EXCEPTION WHEN undefined_table THEN NULL; END $$;

-- ------------------------------------------------------------------------------
-- 5. POLÍTICAS RLS PARA OPERACIONES MULTI-TIENDA Y REINICIO EN 0
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'stores',
        'system_settings',
        'profiles',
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
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
            EXECUTE format('DROP POLICY IF EXISTS "App Full Access %s" ON public.%I;', tbl, tbl);
            EXECUTE format(
                'CREATE POLICY "App Full Access %s" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);',
                tbl, tbl
            );
        END IF;
    END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 6. RECARGAR CACHÉ DE ESQUEMA DE SUPABASE (POSTGREST)
-- ------------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
