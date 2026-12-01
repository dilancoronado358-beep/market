-- ==============================================================================
-- MIGRACIÓN: ANUNCIOS, PRUEBA 15 DÍAS Y SUSPENSIÓN PROGRAMADA DE ORGANIZACIONES
-- ERP / POS ECUADOR (SISTEMA MARKET)
--
-- INSTRUCCIONES:
-- Copie todo este script, péguelo en Supabase > SQL Editor > New Query y haga
-- clic en RUN. Es 100% seguro e idempotente (NO borra datos existentes).
-- ==============================================================================

ALTER TABLE stores
    ADD COLUMN IF NOT EXISTS announcement_enabled BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS announcement_text TEXT,
    ADD COLUMN IF NOT EXISTS announcement_type VARCHAR(20) NOT NULL DEFAULT 'warning',
    ADD COLUMN IF NOT EXISTS auto_deactivate_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS suspension_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_stores_auto_deactivate_at ON stores(auto_deactivate_at);
CREATE INDEX IF NOT EXISTS idx_stores_is_active ON stores(is_active);

-- Recargar caché de esquema de PostgREST en Supabase
NOTIFY pgrst, 'reload schema';
