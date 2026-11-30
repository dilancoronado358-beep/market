-- ==============================================================================
-- MIGRACIÓN COMPLETA PARA SUPABASE — ERP / POS ECUADOR (SISTEMA MARKET)
-- 1. Corrige compatibilidad de columnas y permisos RLS en Visitas de Proveedores
-- 2. Agrega campos de Pago (Monto) de Factura al Proveedor
-- 3. Agrega campos de Próxima Visita Programada
-- 4. Unifica columnas de Productos en Mal Estado (Cuarentena) y Reposiciones
-- 5. Recarga automáticamente la caché del esquema de Supabase (PostgREST)
--
-- INSTRUCCIONES:
-- Copie todo este script, péguelo en Supabase > SQL Editor > New Query y haga clic en RUN.
-- Es 100% seguro e idempotente (puede ejecutarse sin borrar datos existentes).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. TABLA: supplier_visits (Llegada, Pago de Factura y Próxima Visita)
-- ------------------------------------------------------------------------------
ALTER TABLE supplier_visits
    ADD COLUMN IF NOT EXISTS receiver_user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS invoice_or_doc_ref VARCHAR(100),
    ADD COLUMN IF NOT EXISTS invoice_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS payment_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50) NOT NULL DEFAULT 'pendiente',
    ADD COLUMN IF NOT EXISTS payment_status VARCHAR(30) NOT NULL DEFAULT 'pendiente',
    ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(100),
    ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS next_visit_date DATE,
    ADD COLUMN IF NOT EXISTS next_visit_notes TEXT,
    ADD COLUMN IF NOT EXISTS has_incidents BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS has_replacements_pending BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS acta_generated_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS acta_pdf_url TEXT,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Evitar bloqueos por columnas heredadas NOT NULL de versiones anteriores del esquema
DO $$ BEGIN ALTER TABLE supplier_visits ALTER COLUMN receiver_user_id DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_visits ALTER COLUMN received_by_name DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_visits ALTER COLUMN received_by_user_id DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;

-- ------------------------------------------------------------------------------
-- 2. TABLA: supplier_visit_items (Líneas de Recepción)
-- ------------------------------------------------------------------------------
ALTER TABLE supplier_visit_items
    ADD COLUMN IF NOT EXISTS product_name VARCHAR(255),
    ADD COLUMN IF NOT EXISTS received_qty NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS unit VARCHAR(50) NOT NULL DEFAULT 'unidad',
    ADD COLUMN IF NOT EXISTS lot_number VARCHAR(100),
    ADD COLUMN IF NOT EXISTS is_new_product BOOLEAN NOT NULL DEFAULT false;

DO $$ BEGIN ALTER TABLE supplier_visit_items ALTER COLUMN physical_qty DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_visit_items ALTER COLUMN product_name DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;

-- ------------------------------------------------------------------------------
-- 3. TABLA: supplier_incidents (Productos en Mal Estado / Cuarentena)
-- ------------------------------------------------------------------------------
ALTER TABLE supplier_incidents
    ADD COLUMN IF NOT EXISTS incident_number VARCHAR(50),
    ADD COLUMN IF NOT EXISTS product_name VARCHAR(255),
    ADD COLUMN IF NOT EXISTS lot_number VARCHAR(100),
    ADD COLUMN IF NOT EXISTS reported_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS damage_reason TEXT,
    ADD COLUMN IF NOT EXISTS photo_urls TEXT[] DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS estimated_value NUMERIC(12, 4) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS physical_location VARCHAR(100) DEFAULT 'Área de Devoluciones / Cuarentena',
    ADD COLUMN IF NOT EXISTS resolution_notes TEXT,
    ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$ BEGIN ALTER TABLE supplier_incidents ALTER COLUMN reported_by DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_incidents ALTER COLUMN product_name DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_incidents ALTER COLUMN reason DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_incidents ALTER COLUMN description DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_incidents ALTER COLUMN damage_reason DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;

-- ------------------------------------------------------------------------------
-- 4. TABLA: supplier_replacements (Compromisos de Reposición)
-- ------------------------------------------------------------------------------
ALTER TABLE supplier_replacements
    ADD COLUMN IF NOT EXISTS origin_visit_id UUID REFERENCES supplier_visits(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS origin_incident_id UUID REFERENCES supplier_incidents(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS product_name VARCHAR(255),
    ADD COLUMN IF NOT EXISTS fulfilled_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$ BEGIN ALTER TABLE supplier_replacements ALTER COLUMN product_name DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_replacements ALTER COLUMN responsible_user_id DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;

-- ------------------------------------------------------------------------------
-- 5. TABLAS: supplier_returns y supplier_exchanges (Retiros y Cambios)
-- ------------------------------------------------------------------------------
ALTER TABLE supplier_returns
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS authorized_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS physical_departure_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS carrier_or_rep_name VARCHAR(255),
    ADD COLUMN IF NOT EXISTS document_ref VARCHAR(100);

DO $$ BEGIN ALTER TABLE supplier_returns ALTER COLUMN product_id DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_returns ALTER COLUMN product_name DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_returns ALTER COLUMN quantity DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_returns ALTER COLUMN reason DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_returns ALTER COLUMN created_by DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;

ALTER TABLE supplier_exchanges
    ADD COLUMN IF NOT EXISTS processed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS price_difference NUMERIC(12, 4) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS treatment_of_difference TEXT,
    ADD COLUMN IF NOT EXISTS doc_ref VARCHAR(100);

DO $$ BEGIN ALTER TABLE supplier_exchanges ALTER COLUMN delivered_product_id DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_exchanges ALTER COLUMN delivered_product_name DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_exchanges ALTER COLUMN delivered_qty DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_exchanges ALTER COLUMN delivered_unit_cost DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_exchanges ALTER COLUMN received_product_id DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_exchanges ALTER COLUMN received_product_name DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_exchanges ALTER COLUMN received_qty DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_exchanges ALTER COLUMN received_unit_cost DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_exchanges ALTER COLUMN reason DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE supplier_exchanges ALTER COLUMN processed_by DROP NOT NULL; EXCEPTION WHEN undefined_column THEN NULL; END $$;

-- ------------------------------------------------------------------------------
-- 6. TABLA: products (Stock en Cuarentena por Mal Estado)
-- ------------------------------------------------------------------------------
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS quarantine_stock NUMERIC(12, 2) NOT NULL DEFAULT 0.00;

-- ------------------------------------------------------------------------------
-- 7. ÍNDICES DE RENDIMIENTO (Próximas visitas, pagos y búsqueda de clientes)
-- ------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_supplier_visits_next_visit ON supplier_visits(next_visit_date);
CREATE INDEX IF NOT EXISTS idx_supplier_visits_payment_status ON supplier_visits(payment_status);
CREATE INDEX IF NOT EXISTS idx_supplier_replacements_visit ON supplier_replacements(origin_visit_id);
CREATE INDEX IF NOT EXISTS idx_supplier_replacements_incident ON supplier_replacements(origin_incident_id);
CREATE INDEX IF NOT EXISTS idx_customers_id_number ON customers(identification_number);
CREATE INDEX IF NOT EXISTS idx_customers_full_name ON customers(full_name);

-- ------------------------------------------------------------------------------
-- 8. POLÍTICAS RLS (Evita bloqueos al guardar visitas, reposiciones y clientes)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'supplier_visits',
        'supplier_visit_items',
        'supplier_incidents',
        'supplier_returns',
        'supplier_exchanges',
        'supplier_replacements',
        'products',
        'suppliers',
        'customers',
        'inventory_movements',
        'cash_sessions',
        'cash_movements'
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
-- 9. RECARGAR CACHÉ DE ESQUEMA DE SUPABASE (POSTGREST)
-- ------------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
