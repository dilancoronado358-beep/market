// ==============================================================================
// MOTOR DE PERSISTENCIA Y ESTADO RELACIONAL TRANSACCIONAL (ERP / POS ECUADOR)
// Conexión directa a Supabase PostgreSQL y Kardex inmutable
// PERSISTENCIA REAL DIRECTA EN SUPABASE — SIN LOCALSTORAGE
// ==============================================================================

import {
  Store,
  Product,
  ProductCategory,
  Supplier,
  SupplierVisit,
  SupplierVisitItem,
  SupplierPaymentMethod,
  SupplierPaymentStatus,
  SupplierIncident,
  SupplierReturn,
  SupplierExchange,
  SupplierReplacement,
  InventoryMovement,
  Customer,
  CashSession,
  CashMovement,
  Sale,
  SaleItem,
  ElectronicDocument,
  InternalDocument,
  PurchaseOrder,
  EmailQueueItem,
  AutomationRule,
  Notification,
  AuditLog,
  SystemSettings,
  UserProfile,
  UserRole,
} from '../types/database';
import { supabase, isSupabaseConfigured } from './supabase';

// Logo insignia oficial del sistema
export const DEFAULT_LOGO_URL = 'https://res.cloudinary.com/jellvthl/image/upload/v1794883973/ENSING_PNG_LOGO.jpg';

// Organización / Tienda principal por defecto (Matriz)
export const DEFAULT_STORE_ID = '10000000-0000-0000-0000-000000000001';

// Determina si el usuario pertenece a la organización principal (ERP / POS Ecuador - MATRIZ-001)
// y es Administrador Maestro (único con acceso a Nueva Tienda, crear y eliminar organizaciones)
export function isMasterAdmin(user?: UserProfile | null, stores?: Store[]): boolean {
  if (!user || user.role !== 'administrador') return false;
  if (!user.store_id || user.store_id === DEFAULT_STORE_ID) return true;
  if (Array.isArray(stores)) {
    const matched = stores.find((s) => s.id === user.store_id);
    if (matched && (matched.id === DEFAULT_STORE_ID || matched.code === 'MATRIZ-001')) {
      return true;
    }
  }
  return false;
}

export function getDaysRemaining(isoDate?: string | null, nowMs: number = Date.now()): number | null {
  if (!isoDate) return null;
  const targetMs = new Date(isoDate).getTime();
  if (Number.isNaN(targetMs)) return null;
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function isStoreEffectivelySuspended(
  store?: Store | null,
  nowMs: number = Date.now()
): { suspended: boolean; reason: string; expiredBySchedule: boolean } {
  if (!store || store.id === DEFAULT_STORE_ID || store.code === 'MATRIZ-001') {
    return { suspended: false, reason: '', expiredBySchedule: false };
  }
  if (store.is_active === false) {
    return {
      suspended: true,
      reason:
        store.suspension_reason?.trim() ||
        'Esta organización ha sido desactivada temporalmente por falta de pago de mensualidad. Comuníquese con administración para reactivar el servicio.',
      expiredBySchedule: false,
    };
  }
  if (store.auto_deactivate_at) {
    const expMs = new Date(store.auto_deactivate_at).getTime();
    if (!Number.isNaN(expMs) && expMs <= nowMs) {
      return {
        suspended: true,
        reason:
          store.suspension_reason?.trim() ||
          'El período de prueba o suscripción programado para esta organización ha finalizado. Comuníquese con administración para renovar y reactivar el acceso.',
        expiredBySchedule: true,
      };
    }
  }
  return { suspended: false, reason: '', expiredBySchedule: false };
}

export const DEFAULT_STORE: Store = {
  id: DEFAULT_STORE_ID,
  code: 'MATRIZ-001',
  name: 'ERP / POS Ecuador',
  trade_name: 'ERP / POS ECUADOR',
  ruc: '1790012345001',
  address: 'Av. Amazonas N24-196 y Luis Cordero, Quito, Ecuador',
  phone: '+593 2 254-8900',
  email: 'administracion@erpposecuador.com',
  establishment_code: '001',
  emission_point_code: '001',
  logo_url: DEFAULT_LOGO_URL,
  is_active: true,
  created_at: new Date().toISOString(),
};

// Generador de UUIDs estándar versión 4 para llaves primarias PostgreSQL de Supabase
export const generateUUID = (): string => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

export const isValidUUID = (val?: string | null): boolean => {
  if (!val) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
};

export interface DatabaseSnapshot {
  stores: Store[];
  activeStoreId: string;
  settings: SystemSettings;
  profiles: UserProfile[];
  categories: ProductCategory[];
  suppliers: Supplier[];
  products: Product[];
  visits: SupplierVisit[];
  visitItems: SupplierVisitItem[];
  incidents: SupplierIncident[];
  returns: SupplierReturn[];
  exchanges: SupplierExchange[];
  replacements: SupplierReplacement[];
  movements: InventoryMovement[];
  customers: Customer[];
  cashSessions: CashSession[];
  cashMovements: CashMovement[];
  sales: Sale[];
  saleItems: SaleItem[];
  electronicDocs: ElectronicDocument[];
  internalDocs: InternalDocument[];
  purchaseOrders: PurchaseOrder[];
  emailQueue: EmailQueueItem[];
  automations: AutomationRule[];
  notifications: Notification[];
  auditLogs: AuditLog[];
}

// Estado inicial limpio en Cero ("EN 0") — Plantilla inicial antes de sincronizar con Supabase
export const cleanZeroData: DatabaseSnapshot = {
  stores: [DEFAULT_STORE],
  activeStoreId: DEFAULT_STORE_ID,
  settings: {
    store_id: DEFAULT_STORE_ID,
    store_name: 'ERP / POS Ecuador',
    trade_name: 'ERP / POS ECUADOR',
    ruc: '1790012345001',
    address: 'Av. Amazonas N24-196 y Luis Cordero, Quito, Ecuador',
    phone: '+593 2 254-8900',
    email: 'administracion@erpposecuador.com',
    establishment_code: '001',
    emission_point_code: '001',
    currency: 'USD',
    default_iva_rate: 15.00,
    sri_environment: '1',
    allow_negative_stock: false,
    require_supervisor_for_discount: true,
    max_cashier_discount: 5.0,
    logo_url: DEFAULT_LOGO_URL,
  },
  profiles: [
    {
      id: 'd0000000-0000-0000-0000-000000000001',
      email: 'admin@erpposecuador.com',
      full_name: 'Administrador Principal',
      role: 'administrador',
      is_active: true,
      phone: '0991234567',
      created_at: new Date().toISOString(),
    },
    {
      id: '34905f53-dedc-4a92-89c1-4c42b7dfea81',
      email: 'dcoronado@ensing.lat',
      full_name: 'DILAN CORONADO',
      role: 'administrador',
      is_active: true,
      phone: '0969930639',
      created_at: new Date().toISOString(),
    },
    {
      id: 'f1196c8b-28d4-4972-84df-3cbd14f306ba',
      email: 'dilancoronado358@gmail.com',
      full_name: 'DILAN CORONADO',
      role: 'administrador',
      is_active: true,
      phone: '0969930639',
      created_at: new Date().toISOString(),
    },
    {
      id: 'ee9ecaf2-3a09-4a1a-af8f-fd417a743628',
      email: 'mfalconi@erpposecuador.com',
      full_name: 'Ing. Mateo Falconi',
      role: 'cajero',
      is_active: true,
      phone: '0981122334',
      created_at: new Date().toISOString(),
    },
    {
      id: 'd0000000-0000-0000-0000-000000000002',
      email: 'gerencia@erpposecuador.com',
      full_name: 'Gerencia General',
      role: 'gerente',
      is_active: true,
      phone: '0997654321',
      created_at: new Date().toISOString(),
    },
    {
      id: 'd0000000-0000-0000-0000-000000000003',
      email: 'supervisor@erpposecuador.com',
      full_name: 'Supervisor de Operaciones',
      role: 'supervisor',
      is_active: true,
      phone: '0988776655',
      created_at: new Date().toISOString(),
    },
    {
      id: 'd0000000-0000-0000-0000-000000000004',
      email: 'bodega@erpposecuador.com',
      full_name: 'Encargado de Inventario',
      role: 'encargado_inventario',
      is_active: true,
      phone: '0966554433',
      created_at: new Date().toISOString(),
    },
    {
      id: 'd0000000-0000-0000-0000-000000000005',
      email: 'compras@erpposecuador.com',
      full_name: 'Responsable de Compras',
      role: 'responsable_compras',
      is_active: true,
      phone: '0955443322',
      created_at: new Date().toISOString(),
    },
    {
      id: 'd0000000-0000-0000-0000-000000000006',
      email: 'auditor@erpposecuador.com',
      full_name: 'Auditor Financiero',
      role: 'auditor',
      is_active: true,
      phone: '0944332211',
      created_at: new Date().toISOString(),
    },
  ],
  categories: [
    { id: 'c0000000-0000-0000-0000-000000000001', name: 'Abarrotes y Alimentos', description: 'Víveres, aceites, granos y no perecibles', is_active: true, created_at: new Date().toISOString() },
    { id: 'c0000000-0000-0000-0000-000000000002', name: 'Bebidas y Refrescos', description: 'Gaseosas, aguas minerales y jugos', is_active: true, created_at: new Date().toISOString() },
    { id: 'c0000000-0000-0000-0000-000000000003', name: 'Lácteos y Huevos', description: 'Leche, quesos, yogures y derivados', is_active: true, created_at: new Date().toISOString() },
    { id: 'c0000000-0000-0000-0000-000000000004', name: 'Limpieza y Desinfección', description: 'Detergentes, jabones y desinfectantes', is_active: true, created_at: new Date().toISOString() },
    { id: 'c0000000-0000-0000-0000-000000000005', name: 'Snacks y Confitería', description: 'Galletas, papas fritas y chocolates', is_active: true, created_at: new Date().toISOString() },
  ],
  suppliers: [],
  products: [],
  visits: [],
  visitItems: [],
  incidents: [],
  returns: [],
  exchanges: [],
  replacements: [],
  movements: [],
  customers: [
    {
      id: 'e0000000-0000-0000-0000-000000000001',
      identification_type: 'consumidor_final',
      identification_number: '9999999999999',
      full_name: 'CONSUMIDOR FINAL',
      address: 'Ecuador',
      is_active: true,
      total_purchases_count: 0,
      total_spent: 0,
      created_at: new Date().toISOString(),
    },
    {
      id: 'cust-cf',
      identification_type: 'consumidor_final',
      identification_number: '9999999999999',
      full_name: 'CONSUMIDOR FINAL',
      address: 'Ecuador',
      is_active: true,
      total_purchases_count: 0,
      total_spent: 0,
      created_at: new Date().toISOString(),
    },
  ],
  cashSessions: [],
  cashMovements: [],
  sales: [],
  saleItems: [],
  electronicDocs: [],
  internalDocs: [],
  purchaseOrders: [],
  emailQueue: [],
  automations: [
    {
      id: 'auto-rule-1',
      name: 'Alerta de Stock Crítico en Kardex',
      event_trigger: 'inventory.low_stock',
      conditions: { threshold: 'current_stock <= min_stock' },
      action_type: 'notify_and_alert',
      action_payload: { channel: 'in_app', severity: 'warning' },
      is_active: true,
      created_at: new Date().toISOString(),
    },
    {
      id: 'auto-rule-2',
      name: 'Seguimiento de Reposiciones de Proveedores',
      event_trigger: 'supplier.replacement_due',
      conditions: { status: 'pendiente_entrega' },
      action_type: 'notify_supervisor',
      action_payload: { channel: 'in_app', escalate: true },
      is_active: true,
      created_at: new Date().toISOString(),
    },
    {
      id: 'auto-rule-3',
      name: 'Envío Automático de Acta Digital de Visita',
      event_trigger: 'visit.closed',
      conditions: { has_supplier_email: true },
      action_type: 'enqueue_email_acta',
      action_payload: { template: 'acta_visita' },
      is_active: true,
      created_at: new Date().toISOString(),
    },
    {
      id: 'auto-rule-4',
      name: 'Auditoría de Diferencias en Arqueo de Caja',
      event_trigger: 'cash.session_closed_diff',
      conditions: { difference_not_zero: true },
      action_type: 'log_audit_alert',
      action_payload: { status: 'auditada', notify_admin: true },
      is_active: true,
      created_at: new Date().toISOString(),
    },
  ],
  notifications: [],
  auditLogs: [],
};

export const initialData: DatabaseSnapshot = cleanZeroData;

// Clase que maneja el motor de base de datos conectado directamente a Supabase
const STATE_STORAGE_KEY = 'erp_pos_ecuador_state_v2';
const DELETED_PROFILES_KEY = 'erp_pos_ecuador_deleted_profiles_v1';
const DELETED_STORES_KEY = 'erp_pos_ecuador_deleted_stores_v1';
const PENDING_SYNC_KEY = 'erp_pos_ecuador_pending_sync_v1';
const ACTIVE_STORE_KEY = 'erp_pos_ecuador_active_store_v1';
const STORE_SETTINGS_KEY = 'erp_pos_ecuador_store_settings_v1';
const VISIT_META_START = '<!--VISIT_META:';
const VISIT_META_END = '-->';
const isTestEnvironment = Boolean(
  (import.meta as { env?: { MODE?: string; VITEST?: unknown } })?.env?.VITEST ||
  (import.meta as { env?: { MODE?: string } })?.env?.MODE === 'test'
);

export function computeVisitPaymentStatus(
  invoiceAmount?: number,
  paymentAmount?: number,
  explicitStatus?: SupplierPaymentStatus
): SupplierPaymentStatus {
  const inv = Math.max(0, Number(invoiceAmount || 0));
  const paid = Math.max(0, Number(paymentAmount || 0));
  if (paid <= 0) {
    return explicitStatus === 'pagado' ? 'pagado' : 'pendiente';
  }
  if (inv > 0 && paid + 0.001 < inv) {
    return 'parcial';
  }
  return 'pagado';
}

interface EncodedVisitMeta {
  invoice_amount?: number;
  payment_amount?: number;
  payment_method?: SupplierPaymentMethod;
  payment_status?: SupplierPaymentStatus;
  payment_reference?: string;
  paid_at?: string;
  next_visit_date?: string;
  next_visit_notes?: string;
  has_incidents?: boolean;
  has_replacements_pending?: boolean;
}

function stripVisitMetaFromNotes(raw?: string | null): { cleanNotes?: string; meta?: EncodedVisitMeta } {
  if (!raw) return { cleanNotes: undefined, meta: undefined };
  const startIdx = raw.indexOf(VISIT_META_START);
  if (startIdx === -1) return { cleanNotes: raw, meta: undefined };
  const endIdx = raw.indexOf(VISIT_META_END, startIdx);
  if (endIdx === -1) return { cleanNotes: raw, meta: undefined };

  const jsonPart = raw.slice(startIdx + VISIT_META_START.length, endIdx);
  const before = raw.slice(0, startIdx).trim();
  const after = raw.slice(endIdx + VISIT_META_END.length).trim();
  const cleanNotes = [before, after].filter(Boolean).join('\n').trim() || undefined;

  try {
    const parsed = JSON.parse(jsonPart) as EncodedVisitMeta;
    return { cleanNotes, meta: parsed };
  } catch {
    return { cleanNotes, meta: undefined };
  }
}

function encodeVisitNotesWithMeta(cleanNotes: string | undefined, visit: SupplierVisit): string | null {
  const { cleanNotes: stripped } = stripVisitMetaFromNotes(cleanNotes);
  const meta: EncodedVisitMeta = {
    invoice_amount: visit.invoice_amount || 0,
    payment_amount: visit.payment_amount || 0,
    payment_method: visit.payment_method || 'efectivo',
    payment_status: visit.payment_status || computeVisitPaymentStatus(visit.invoice_amount, visit.payment_amount),
    payment_reference: visit.payment_reference || undefined,
    paid_at: visit.paid_at || undefined,
    next_visit_date: visit.next_visit_date || undefined,
    next_visit_notes: visit.next_visit_notes || undefined,
    has_incidents: Boolean(visit.has_incidents),
    has_replacements_pending: Boolean(visit.has_replacements_pending),
  };
  const marker = `${VISIT_META_START}${JSON.stringify(meta)}${VISIT_META_END}`;
  return stripped ? `${stripped}\n${marker}` : marker;
}

function isColumnMissingError(err?: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '').toLowerCase();
  return (
    code === 'PGRST204' ||
    code === '42703' ||
    msg.includes('could not find') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function toSafeNumber(val: unknown, fallback = 0): number {
  if (val === null || val === undefined || val === '') return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

function toOptionalNumber(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const num = Number(val);
  return Number.isFinite(num) ? num : undefined;
}

class DatabaseEngine {
  private data: DatabaseSnapshot;
  private listeners: (() => void)[] = [];
  public isInitialized: boolean = false;
  private realtimeChannel: any = null;
  private deletedProfileIds: Set<string> = new Set();
  private deletedStoreIds: Set<string> = new Set();
  private pendingSyncIds: Set<string> = new Set();
  private storeSettings: Record<string, SystemSettings> = {};
  private activeStoreId: string = DEFAULT_STORE_ID;
  private lockedStoreId: string | null = null;
  private isResetting: boolean = false;

  constructor() {
    this.cleanLocalStorage();
    this.deletedProfileIds = this.loadDeletedProfileIds();
    this.deletedStoreIds = this.loadDeletedStoreIds();
    this.pendingSyncIds = this.loadPendingSyncIds();
    this.storeSettings = this.loadStoreSettings();
    const saved = this.loadFromStorage();
    const baseData: DatabaseSnapshot = saved
      ? {
          ...JSON.parse(JSON.stringify(cleanZeroData)),
          ...saved,
          stores:
            Array.isArray(saved.stores) && saved.stores.length > 0
              ? saved.stores.filter((s) => !this.deletedStoreIds.has(s.id))
              : [JSON.parse(JSON.stringify(DEFAULT_STORE))],
          settings: {
            ...JSON.parse(JSON.stringify(cleanZeroData.settings)),
            ...(saved.settings || {}),
          },
        }
      : JSON.parse(JSON.stringify(cleanZeroData));

    baseData.stores = this.consolidateMatrizStores(baseData.stores, false);

    if (!baseData.settings.logo_url || baseData.settings.logo_url.includes('dtmqftcsr')) {
      baseData.settings.logo_url = DEFAULT_LOGO_URL;
    }

    if (this.deletedProfileIds.size > 0) {
      baseData.profiles = (baseData.profiles || []).filter(
        (p) => !this.deletedProfileIds.has(p.id)
      );
    }

    baseData.profiles = (baseData.profiles || []).map((p) => ({
      ...p,
      store_id: p.store_id || DEFAULT_STORE_ID,
    }));

    baseData.visits = (baseData.visits || []).map((v) => this.normalizeVisitRow(v));
    baseData.returns = (baseData.returns || []).map((r) => this.normalizeReturnRow(r));
    baseData.exchanges = (baseData.exchanges || []).map((e) => this.normalizeExchangeRow(e));
    baseData.saleItems = (baseData.saleItems || []).map((si) => this.normalizeSaleItemRow(si, baseData.products || []));
    baseData.sales = (baseData.sales || []).map((s) => this.normalizeSaleRow(s, baseData.saleItems || []));
    baseData.cashMovements = (baseData.cashMovements || []).map((m) => this.normalizeCashMovementRow(m));
    baseData.cashSessions = (baseData.cashSessions || []).map((cs) =>
      this.normalizeCashSessionRow(cs, baseData.profiles || [], baseData.sales || [], baseData.cashMovements || [])
    );

    const savedActiveStore = this.loadActiveStoreId();
    const savedSession = this.loadSavedSessionProfile();

    if (savedSession && !isMasterAdmin(savedSession, baseData.stores)) {
      const sessionStoreId = savedSession.store_id || DEFAULT_STORE_ID;
      if (sessionStoreId !== DEFAULT_STORE_ID) {
        this.lockedStoreId = sessionStoreId;
        this.activeStoreId = sessionStoreId;
        this.purgeNonTenantData(baseData, sessionStoreId);
      } else {
        this.activeStoreId = DEFAULT_STORE_ID;
      }
    } else if (!savedSession && !isTestEnvironment) {
      // Sin sesión iniciada (pantalla de login): no mantener datos operativos de ninguna tienda en RAM
      this.activeStoreId = DEFAULT_STORE_ID;
      this.clearOperationalArrays(baseData);
    } else {
      this.activeStoreId =
        savedActiveStore && baseData.stores.some((s) => s.id === savedActiveStore)
          ? savedActiveStore
          : DEFAULT_STORE_ID;
    }
    baseData.activeStoreId = this.activeStoreId;

    if (!this.storeSettings[DEFAULT_STORE_ID]) {
      this.storeSettings[DEFAULT_STORE_ID] = {
        ...JSON.parse(JSON.stringify(cleanZeroData.settings)),
        ...baseData.settings,
        store_id: DEFAULT_STORE_ID,
      };
    }

    this.data = baseData;
    this.ensureStoreResources(this.activeStoreId);
    this.syncWithSupabase();
    this.initRealtime();
  }

  private loadSavedSessionProfile(): UserProfile | null {
    if (isTestEnvironment) return null;
    try {
      const raw =
        (typeof localStorage !== 'undefined' && localStorage.getItem('erp_pos_ecuador_session')) ||
        (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('erp_pos_ecuador_session')) ||
        null;
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && parsed.email ? (parsed as UserProfile) : null;
    } catch {
      return null;
    }
  }

  private clearOperationalArrays(snapshot: DatabaseSnapshot) {
    snapshot.products = [];
    snapshot.suppliers = [];
    snapshot.customers = [];
    snapshot.visits = [];
    snapshot.visitItems = [];
    snapshot.incidents = [];
    snapshot.returns = [];
    snapshot.exchanges = [];
    snapshot.replacements = [];
    snapshot.movements = [];
    snapshot.cashSessions = [];
    snapshot.cashMovements = [];
    snapshot.sales = [];
    snapshot.saleItems = [];
    snapshot.electronicDocs = [];
    snapshot.internalDocs = [];
    snapshot.purchaseOrders = [];
    snapshot.emailQueue = [];
    snapshot.notifications = [];
    snapshot.auditLogs = [];
  }

  private purgeNonTenantData(snapshot: DatabaseSnapshot, storeId: string) {
    if (!storeId || storeId === DEFAULT_STORE_ID) return;
    const match = (item: { store_id?: string | null } | null | undefined) =>
      Boolean(item && item.store_id === storeId);
    snapshot.products = (snapshot.products || []).filter(match);
    snapshot.suppliers = (snapshot.suppliers || []).filter(match);
    snapshot.customers = (snapshot.customers || []).filter(match);
    snapshot.visits = (snapshot.visits || []).filter(match);
    snapshot.visitItems = (snapshot.visitItems || []).filter(match);
    snapshot.incidents = (snapshot.incidents || []).filter(match);
    snapshot.returns = (snapshot.returns || []).filter(match);
    snapshot.exchanges = (snapshot.exchanges || []).filter(match);
    snapshot.replacements = (snapshot.replacements || []).filter(match);
    snapshot.movements = (snapshot.movements || []).filter(match);
    snapshot.cashSessions = (snapshot.cashSessions || []).filter(match);
    snapshot.cashMovements = (snapshot.cashMovements || []).filter(match);
    snapshot.sales = (snapshot.sales || []).filter(match);
    snapshot.saleItems = (snapshot.saleItems || []).filter(match);
    snapshot.electronicDocs = (snapshot.electronicDocs || []).filter(match);
    snapshot.internalDocs = (snapshot.internalDocs || []).filter(match);
    snapshot.purchaseOrders = (snapshot.purchaseOrders || []).filter(match);
    snapshot.emailQueue = (snapshot.emailQueue || []).filter(match);
    snapshot.notifications = (snapshot.notifications || []).filter(match);
    snapshot.auditLogs = (snapshot.auditLogs || []).filter(match);
  }

  private loadDeletedStoreIds(): Set<string> {
    if (isTestEnvironment) return new Set();
    try {
      if (typeof localStorage === 'undefined') return new Set();
      const raw = localStorage.getItem(DELETED_STORES_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.filter((id) => typeof id === 'string')) : new Set();
    } catch {
      return new Set();
    }
  }

  private markStoreDeleted(storeId: string) {
    if (!storeId || storeId === DEFAULT_STORE_ID) return;
    this.deletedStoreIds.add(storeId);
    if (isTestEnvironment) return;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(DELETED_STORES_KEY, JSON.stringify(Array.from(this.deletedStoreIds)));
      }
    } catch {
      // Ignorar
    }
  }

  // Consolida cualquier registro duplicado heredado de MATRIZ-001 / MATRIZ-PRI en el ID canónico DEFAULT_STORE_ID
  private consolidateMatrizStores(storesList: Store[], cleanupRemote: boolean): Store[] {
    const byId = new Map<string, Store>();
    for (const st of storesList || []) {
      if (!st?.id || this.deletedStoreIds.has(st.id)) continue;
      byId.set(st.id, st);
    }

    const allUnique = Array.from(byId.values());
    const legacyMatrizDuplicates = allUnique.filter(
      (s) => s.id !== DEFAULT_STORE_ID && (s.code === 'MATRIZ-001' || s.code === 'MATRIZ-PRI')
    );

    const existingDefault = byId.get(DEFAULT_STORE_ID);
    const canonicalMatriz: Store = existingDefault
      ? {
          ...existingDefault,
          code: 'MATRIZ-001',
        }
      : legacyMatrizDuplicates[0]
      ? {
          ...legacyMatrizDuplicates[0],
          id: DEFAULT_STORE_ID,
          code: 'MATRIZ-001',
        }
      : JSON.parse(JSON.stringify(DEFAULT_STORE));

    const otherStores = allUnique.filter(
      (s) => s.id !== DEFAULT_STORE_ID && s.code !== 'MATRIZ-001' && s.code !== 'MATRIZ-PRI'
    );

    if (legacyMatrizDuplicates.length > 0) {
      const dupIds = new Set(legacyMatrizDuplicates.map((d) => d.id));
      for (const dupId of dupIds) {
        this.markStoreDeleted(dupId);
        if (this.storeSettings[dupId] && !this.storeSettings[DEFAULT_STORE_ID]) {
          this.storeSettings[DEFAULT_STORE_ID] = { ...this.storeSettings[dupId], store_id: DEFAULT_STORE_ID };
        }
        delete this.storeSettings[dupId];
      }

      if (this.data?.profiles) {
        this.data.profiles = this.data.profiles.map((p) =>
          p.store_id && dupIds.has(p.store_id)
            ? { ...p, store_id: DEFAULT_STORE_ID, store_name: canonicalMatriz.name }
            : p
        );
      }

      if (dupIds.has(this.activeStoreId)) {
        this.activeStoreId = DEFAULT_STORE_ID;
      }

      if (cleanupRemote && isSupabaseConfigured && supabase) {
        const sb = supabase;
        void (async () => {
          for (const dupId of dupIds) {
            await this.execSupabase(
              'Supabase migrate profiles from duplicate matriz',
              sb.from('profiles').update({ store_id: DEFAULT_STORE_ID }).eq('store_id', dupId)
            );
            await this.execSupabase(
              'Supabase delete duplicate matriz settings',
              sb.from('system_settings').delete().eq('store_id', dupId)
            );
            await this.execSupabase(
              'Supabase delete duplicate matriz store',
              sb.from('stores').delete().eq('id', dupId)
            );
          }
          await this.execSupabase(
            'Supabase restore MATRIZ-001 code on default store',
            sb.from('stores').update({ code: 'MATRIZ-001' }).eq('id', DEFAULT_STORE_ID)
          );
        })();
      }
    }

    return [canonicalMatriz, ...otherStores];
  }

  private loadActiveStoreId(): string | null {
    if (isTestEnvironment) return null;
    try {
      if (typeof localStorage === 'undefined') return null;
      return localStorage.getItem(ACTIVE_STORE_KEY);
    } catch {
      return null;
    }
  }

  private saveActiveStoreId(storeId: string) {
    if (isTestEnvironment) return;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(ACTIVE_STORE_KEY, storeId);
      }
    } catch {
      // Ignorar
    }
  }

  private loadStoreSettings(): Record<string, SystemSettings> {
    if (isTestEnvironment) return {};
    try {
      if (typeof localStorage === 'undefined') return {};
      const raw = localStorage.getItem(STORE_SETTINGS_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  private saveStoreSettings() {
    if (isTestEnvironment) return;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORE_SETTINGS_KEY, JSON.stringify(this.storeSettings));
      }
    } catch {
      // Ignorar
    }
  }

  private belongsToStore(item: { store_id?: string | null } | null | undefined, storeId: string): boolean {
    if (!item) return false;
    // Aislamiento estricto: cualquier organización distinta a la Matriz SOLO puede ver filas explícitamente marcadas con su store_id
    if (storeId !== DEFAULT_STORE_ID) {
      return item.store_id === storeId;
    }
    return !item.store_id || item.store_id === DEFAULT_STORE_ID;
  }

  private belongsToActiveStore(item: { store_id?: string | null } | null | undefined): boolean {
    const effectiveStoreId = this.lockedStoreId || this.activeStoreId;
    return this.belongsToStore(item, effectiveStoreId);
  }

  // Bloqueo estricto de organización para usuarios que NO son Administrador Maestro de la Matriz
  public lockTenantStore(storeId: string) {
    if (!storeId || storeId === DEFAULT_STORE_ID) {
      this.lockedStoreId = null;
      return;
    }
    this.lockedStoreId = storeId;
    this.activeStoreId = storeId;
    this.data.activeStoreId = storeId;
    // Purgar inmediatamente de RAM cualquier dato de la Matriz o de otras organizaciones
    this.purgeNonTenantData(this.data, storeId);
    this.ensureStoreResources(storeId);
    this.data.settings = { ...this.storeSettings[storeId] };
    this.saveActiveStoreId(storeId);
    this.saveStoreSettings();
    this.saveToStorage();
    this.notify();
  }

  // Limpia toda la caché operativa en RAM y localStorage al cerrar sesión para evitar mezclas entre usuarios en el mismo navegador
  public clearOperationalCacheOnLogout() {
    this.lockedStoreId = null;
    this.activeStoreId = DEFAULT_STORE_ID;
    this.data.activeStoreId = DEFAULT_STORE_ID;
    this.clearOperationalArrays(this.data);
    this.pendingSyncIds.clear();
    if (!isTestEnvironment) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(STATE_STORAGE_KEY);
          localStorage.removeItem(ACTIVE_STORE_KEY);
          localStorage.removeItem(STORE_SETTINGS_KEY);
          localStorage.removeItem(PENDING_SYNC_KEY);
        }
      } catch {
        // Ignorar
      }
    }
    this.notify();
  }

  public clearTenantLock() {
    this.lockedStoreId = null;
  }

  public getLockedStoreId(): string | null {
    return this.lockedStoreId;
  }

  private createConsumidorFinalForStore(storeId: string): Customer {
    return {
      id: storeId === DEFAULT_STORE_ID ? 'e0000000-0000-0000-0000-000000000001' : generateUUID(),
      store_id: storeId,
      identification_type: 'consumidor_final',
      identification_number: '9999999999999',
      full_name: 'CONSUMIDOR FINAL',
      address: 'Ecuador',
      is_active: true,
      total_purchases_count: 0,
      total_spent: 0,
      created_at: new Date().toISOString(),
    };
  }

  private buildSettingsFromStore(store: Store): SystemSettings {
    return {
      store_id: store.id,
      store_name: store.name,
      trade_name: store.trade_name || store.name,
      ruc: store.ruc || '1790012345001',
      address: store.address || 'Ecuador',
      phone: store.phone || '+593 0 000-0000',
      email: store.email || 'administracion@erpposecuador.com',
      establishment_code: store.establishment_code || '001',
      emission_point_code: store.emission_point_code || '001',
      currency: 'USD',
      default_iva_rate: 15.0,
      sri_environment: '1',
      allow_negative_stock: false,
      require_supervisor_for_discount: true,
      max_cashier_discount: 5.0,
      logo_url: store.logo_url || DEFAULT_LOGO_URL,
    };
  }

  private ensureStoreResources(storeId: string) {
    const resolvedId = storeId || DEFAULT_STORE_ID;
    let store = this.data.stores.find((s) => s.id === resolvedId);
    if (!store) {
      store =
        resolvedId === DEFAULT_STORE_ID
          ? JSON.parse(JSON.stringify(DEFAULT_STORE))
          : {
              ...JSON.parse(JSON.stringify(DEFAULT_STORE)),
              id: resolvedId,
              code: `TDA-${String(this.data.stores.length + 1).padStart(3, '0')}`.slice(0, 10),
              name: `Tienda ${this.data.stores.length + 1}`,
              trade_name: `TIENDA ${this.data.stores.length + 1}`,
              created_at: new Date().toISOString(),
            };
      this.data.stores = [...this.data.stores, store!];
    }

    if (!this.storeSettings[resolvedId]) {
      this.storeSettings[resolvedId] = this.buildSettingsFromStore(store!);
    }

    const hasCF = this.data.customers.some(
      (c) =>
        this.belongsToStore(c, resolvedId) &&
        (c.identification_type === 'consumidor_final' || c.identification_number === '9999999999999')
    );
    if (!hasCF) {
      this.data.customers = [...this.data.customers, this.createConsumidorFinalForStore(resolvedId)];
    }
  }

  public getActiveStoreId(): string {
    return this.lockedStoreId || this.activeStoreId;
  }

  public getStoreById(storeId?: string | null): Store | undefined {
    const id = storeId || DEFAULT_STORE_ID;
    return this.data.stores.find((s) => s.id === id);
  }

  public setActiveStore(storeId?: string | null) {
    const requestedId = storeId || DEFAULT_STORE_ID;
    // Si la sesión está bloqueada a una organización cliente, JAMÁS permitir cambiar a otra tienda (ni a la Matriz)
    const targetId = this.lockedStoreId ? this.lockedStoreId : requestedId;
    if (this.activeStoreId === targetId && this.storeSettings[targetId]) {
      return;
    }
    this.activeStoreId = targetId;
    this.data.activeStoreId = targetId;
    this.ensureStoreResources(targetId);
    this.data.settings = { ...this.storeSettings[targetId] };
    this.saveActiveStoreId(targetId);
    this.saveStoreSettings();
    this.saveToStorage();
    this.notify();
  }

  private async upsertStoreToSupabase(store: Store, settings: SystemSettings): Promise<boolean> {
    if (!isSupabaseConfigured || !supabase) return false;
    const sb = supabase;
    const buildPayload = (codeOverride?: string): Record<string, any> => ({
      id: store.id,
      code: (codeOverride || store.code || 'TDA-001').slice(0, 10),
      name: store.name,
      trade_name: store.trade_name || store.name,
      ruc: (store.ruc || '1790012345001').slice(0, 13),
      address: store.address || 'Ecuador',
      phone: store.phone || null,
      email: store.email || null,
      establishment_code: (store.establishment_code || '001').slice(0, 3),
      emission_point_code: (store.emission_point_code || '001').slice(0, 3),
      is_active: store.is_active ?? true,
      logo_url: store.logo_url || DEFAULT_LOGO_URL,
      announcement_enabled: Boolean(store.announcement_enabled),
      announcement_text: store.announcement_text || null,
      announcement_type: store.announcement_type || 'warning',
      auto_deactivate_at: store.auto_deactivate_at || null,
      suspension_reason: store.suspension_reason || null,
      updated_at: new Date().toISOString(),
    });

    const tryUpsert = async (payload: Record<string, any>) => {
      let res = await this.execSupabaseResult('Supabase stores upsert', sb.from('stores').upsert(payload));
      if (!res.ok && isColumnMissingError(res.error)) {
        const {
          announcement_enabled: _a1,
          announcement_text: _a2,
          announcement_type: _a3,
          auto_deactivate_at: _a4,
          suspension_reason: _a5,
          ...midPayload
        } = payload;
        res = await this.execSupabaseResult('Supabase stores upsert without control cols', sb.from('stores').upsert(midPayload));
        if (!res.ok && isColumnMissingError(res.error)) {
          const { logo_url: _omit, ...fallbackStorePayload } = midPayload;
          res = await this.execSupabaseResult('Supabase stores upsert fallback', sb.from('stores').upsert(fallbackStorePayload));
        }
      }
      return res;
    };

    let res = await tryUpsert(buildPayload());
    // Si el código de tienda colisionó en Supabase (ej. TDA-002 ya existía), regenerar código único y reintentar
    if (!res.ok && res.error?.code === '23505') {
      const uniqueCode = `TDA-${store.id.slice(0, 6).toUpperCase()}`.slice(0, 10);
      store.code = uniqueCode;
      res = await tryUpsert(buildPayload(uniqueCode));
    }

    if (res.ok) {
      const settingsPayload: Record<string, any> = {
        store_id: store.id,
        store_name: settings.store_name,
        trade_name: settings.trade_name,
        ruc: (settings.ruc || '1790012345001').slice(0, 13),
        address: settings.address || 'Ecuador',
        phone: settings.phone || null,
        email: settings.email || null,
        establishment_code: (settings.establishment_code || '001').slice(0, 3),
        emission_point_code: (settings.emission_point_code || '001').slice(0, 3),
        default_iva_rate: settings.default_iva_rate ?? 15,
        allow_negative_stock: Boolean(settings.allow_negative_stock),
        require_supervisor_for_discount: Boolean(settings.require_supervisor_for_discount),
        max_cashier_discount: settings.max_cashier_discount ?? 5,
        logo_url: settings.logo_url || DEFAULT_LOGO_URL,
        updated_at: new Date().toISOString(),
      };
      if (settings.id) {
        await this.execSupabaseResult(
          'Supabase system_settings update by id',
          sb.from('system_settings').update(settingsPayload).eq('id', settings.id)
        );
      } else {
        const { data: existingSettings } = await sb
          .from('system_settings')
          .select('id')
          .eq('store_id', store.id)
          .limit(1);
        if (Array.isArray(existingSettings) && existingSettings[0]?.id) {
          settings.id = existingSettings[0].id;
          await this.execSupabaseResult(
            'Supabase system_settings update by store_id',
            sb.from('system_settings').update(settingsPayload).eq('id', settings.id)
          );
        } else {
          const newSettingsId = generateUUID();
          const ins = await this.execSupabaseResult(
            'Supabase system_settings insert',
            sb.from('system_settings').insert({ id: newSettingsId, ...settingsPayload })
          );
          if (ins.ok) {
            settings.id = newSettingsId;
          }
        }
      }
    }
    return res.ok;
  }

  private async insertSupabaseTenantRow(
    table: string,
    payload: Record<string, any>,
    storeId: string = this.getActiveStoreId(),
    recordId?: string
  ): Promise<{ ok: boolean; error?: { code?: string; message?: string } }> {
    if (!isSupabaseConfigured || !supabase) return { ok: false };
    const sb = supabase;
    const effectiveStoreId = storeId || this.getActiveStoreId();
    const withStore = { ...payload, store_id: effectiveStoreId };
    const res = await this.execSupabaseResult(`Supabase ${table} insert`, sb.from(table).insert(withStore));
    if (res.ok) {
      if (recordId) this.clearPendingSync(recordId);
      return res;
    }
    if (isColumnMissingError(res.error)) {
      // Solo reintentar sin store_id para la tienda principal (evita mezclar datos de otras organizaciones antes de correr el SQL multi-tienda)
      if (effectiveStoreId === DEFAULT_STORE_ID) {
        const retryRes = await this.execSupabaseResult(`Supabase ${table} insert legacy`, sb.from(table).insert(payload));
        if (retryRes.ok && recordId) this.clearPendingSync(recordId);
        return retryRes;
      }
      if (recordId) this.markPendingSync(recordId);
    }
    return res;
  }

  // Elimina únicamente residuos legacy de versiones anteriores de localStorage
  private cleanLocalStorage() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('erp_pos_ecuador_db_v1');
        localStorage.removeItem('erp_pos_ecuador_auth_user');
        localStorage.removeItem('tienda_katy_db_v1');
        localStorage.removeItem('tienda_katy_auth_user');
      }
    } catch {
      // Ignorar
    }
  }

  private loadDeletedProfileIds(): Set<string> {
    if (isTestEnvironment) return new Set();
    try {
      if (typeof localStorage === 'undefined') return new Set();
      const raw = localStorage.getItem(DELETED_PROFILES_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.filter((id) => typeof id === 'string')) : new Set();
    } catch {
      return new Set();
    }
  }

  private markProfileDeleted(userId: string) {
    this.deletedProfileIds.add(userId);
    if (isTestEnvironment) return;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(DELETED_PROFILES_KEY, JSON.stringify(Array.from(this.deletedProfileIds)));
      }
    } catch {
      // Ignorar errores de almacenamiento
    }
  }

  private unmarkProfileDeleted(userId: string) {
    if (!this.deletedProfileIds.has(userId)) return;
    this.deletedProfileIds.delete(userId);
    if (isTestEnvironment) return;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(DELETED_PROFILES_KEY, JSON.stringify(Array.from(this.deletedProfileIds)));
      }
    } catch {
      // Ignorar errores de almacenamiento
    }
  }

  public isProfileLocallyDeleted(userId: string): boolean {
    return this.deletedProfileIds.has(userId);
  }

  public mergeRemoteProfiles(remoteProfiles: UserProfile[]): UserProfile[] {
    const localById = new Map(this.data.profiles.map((p) => [p.id, p]));
    if (!Array.isArray(remoteProfiles) || remoteProfiles.length === 0) {
      this.data.profiles = this.data.profiles.filter((p) => !this.deletedProfileIds.has(p.id));
      return [...this.data.profiles];
    }
    const filteredRemote = remoteProfiles
      .filter((p) => !this.deletedProfileIds.has(p.id))
      .map((p) => {
        const local = localById.get(p.id);
        const resolvedStoreId = p.store_id || local?.store_id || DEFAULT_STORE_ID;
        const store = this.getStoreById(resolvedStoreId);
        return {
          ...p,
          store_id: resolvedStoreId,
          store_name: store?.name || p.store_name || local?.store_name,
        };
      });
    const remoteIds = new Set(filteredRemote.map((p) => p.id));
    const defaultProfileIds = new Set(cleanZeroData.profiles.map((dp) => dp.id));
    const localOnly = this.data.profiles
      .filter((p) => !remoteIds.has(p.id) && !this.deletedProfileIds.has(p.id) && !defaultProfileIds.has(p.id))
      .map((p) => ({
        ...p,
        store_id: p.store_id || DEFAULT_STORE_ID,
      }));
    const lockedTenantId =
      this.lockedStoreId && this.lockedStoreId !== DEFAULT_STORE_ID ? this.lockedStoreId : null;
    const mergedRaw = [...filteredRemote, ...localOnly];
    const merged = lockedTenantId
      ? mergedRaw.filter((p) => p.store_id === lockedTenantId)
      : mergedRaw;
    if (merged.length > 0 || lockedTenantId) {
      this.data.profiles = merged;
      this.saveToStorage();
      this.notify();
    }
    return [...this.data.profiles];
  }

  private loadFromStorage(): Partial<DatabaseSnapshot> | null {
    if (isTestEnvironment) return null;
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(STATE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Partial<DatabaseSnapshot>) : null;
    } catch {
      return null;
    }
  }

  private loadPendingSyncIds(): Set<string> {
    if (isTestEnvironment) return new Set();
    try {
      if (typeof localStorage === 'undefined') return new Set();
      const raw = localStorage.getItem(PENDING_SYNC_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.filter((id) => typeof id === 'string')) : new Set();
    } catch {
      return new Set();
    }
  }

  private savePendingSyncIds() {
    if (isTestEnvironment) return;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(Array.from(this.pendingSyncIds)));
      }
    } catch {
      // Ignorar errores de almacenamiento
    }
  }

  private markPendingSync(id: string) {
    if (!id) return;
    this.pendingSyncIds.add(id);
    this.savePendingSyncIds();
  }

  private clearPendingSync(id: string) {
    if (!this.pendingSyncIds.has(id)) return;
    this.pendingSyncIds.delete(id);
    this.savePendingSyncIds();
  }

  private resolveValidProfileId(userId?: string | null): string {
    if (userId && isValidUUID(userId) && !this.deletedProfileIds.has(userId)) {
      const exists = this.data.profiles.some((p) => p.id === userId);
      if (exists) return userId;
    }
    const admin = this.data.profiles.find(
      (p) => p.role === 'administrador' && isValidUUID(p.id) && !this.deletedProfileIds.has(p.id)
    );
    if (admin) return admin.id;
    const anyProf = this.data.profiles.find(
      (p) => isValidUUID(p.id) && !this.deletedProfileIds.has(p.id)
    );
    return anyProf?.id || 'd0000000-0000-0000-0000-000000000001';
  }

  private getNextSequenceNumber(prefix: string, existingNumbers: (string | undefined)[]): string {
    const year = new Date().getFullYear();
    const regex = new RegExp(`^${prefix}-${year}-(\\d+)$`);
    let maxSeq = 0;
    for (const num of existingNumbers) {
      if (!num) continue;
      const match = regex.exec(num);
      if (match) {
        const parsed = parseInt(match[1], 10);
        if (!Number.isNaN(parsed) && parsed > maxSeq) {
          maxSeq = parsed;
        }
      }
    }
    const next = Math.max(maxSeq + 1, existingNumbers.length + 1);
    return `${prefix}-${year}-${String(next).padStart(4, '0')}`;
  }

  private normalizeVisitRow(raw: any): SupplierVisit {
    const { cleanNotes, meta } = stripVisitMetaFromNotes(raw?.notes);
    const invoiceAmount = Number(
      raw?.invoice_amount !== undefined && raw?.invoice_amount !== null
        ? raw.invoice_amount
        : (meta?.invoice_amount ?? 0)
    );
    const paymentAmount = Number(
      raw?.payment_amount !== undefined && raw?.payment_amount !== null
        ? raw.payment_amount
        : (meta?.payment_amount ?? 0)
    );
    const paymentMethod = (raw?.payment_method || meta?.payment_method || (paymentAmount > 0 ? 'efectivo' : 'pendiente')) as SupplierPaymentMethod;
    const paymentStatus = (raw?.payment_status || meta?.payment_status || computeVisitPaymentStatus(invoiceAmount, paymentAmount)) as SupplierPaymentStatus;

    return {
      id: raw.id,
      store_id: raw.store_id || DEFAULT_STORE_ID,
      visit_number: raw.visit_number || `VIS-${new Date().getFullYear()}-0001`,
      supplier_id: raw.supplier_id,
      sales_rep_name: raw.sales_rep_name || 'Representante',
      check_in_time: raw.check_in_time || raw.created_at || new Date().toISOString(),
      check_out_time: raw.check_out_time || undefined,
      receiver_user_id: raw.receiver_user_id || raw.received_by_user_id || 'd0000000-0000-0000-0000-000000000001',
      reason: raw.reason || 'Entrega de mercadería',
      invoice_or_doc_ref: raw.invoice_or_doc_ref || raw.invoice_number || undefined,
      invoice_amount: invoiceAmount,
      payment_amount: paymentAmount,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      payment_reference: raw.payment_reference || meta?.payment_reference || undefined,
      paid_at: raw.paid_at || meta?.paid_at || undefined,
      next_visit_date: raw.next_visit_date || meta?.next_visit_date || undefined,
      next_visit_notes: raw.next_visit_notes || meta?.next_visit_notes || undefined,
      status: raw.status || 'en_curso',
      notes: cleanNotes,
      has_incidents: Boolean(raw.has_incidents ?? meta?.has_incidents ?? false),
      has_replacements_pending: Boolean(raw.has_replacements_pending ?? meta?.has_replacements_pending ?? false),
      acta_generated_at: raw.acta_generated_at || undefined,
      acta_pdf_url: raw.acta_pdf_url || undefined,
      created_at: raw.created_at || new Date().toISOString(),
      updated_at: raw.updated_at || raw.created_at || new Date().toISOString(),
    };
  }

  private normalizeVisitItemRow(raw: any): SupplierVisitItem {
    const prod = this.data?.products?.find((p) => p.id === raw.product_id);
    return {
      id: raw.id,
      store_id: raw.store_id || DEFAULT_STORE_ID,
      visit_id: raw.visit_id,
      product_id: raw.product_id,
      product_name: raw.product_name || prod?.name || 'Producto',
      declared_qty: Number(raw.declared_qty || 0),
      received_qty: Number(raw.received_qty ?? raw.physical_qty ?? 0),
      accepted_qty: Number(raw.accepted_qty || 0),
      rejected_qty: Number(raw.rejected_qty || 0),
      unit: raw.unit || prod?.unit_of_measure || 'unidad',
      unit_cost: Number(raw.unit_cost || 0),
      lot_number: raw.lot_number || raw.batch_number || undefined,
      expiration_date: raw.expiration_date || undefined,
      status: raw.status || 'recibido_conforme',
      difference_reason: raw.difference_reason || undefined,
      is_new_product: Boolean(raw.is_new_product),
      notes: raw.notes || undefined,
      created_at: raw.created_at || new Date().toISOString(),
    };
  }

  private normalizeIncidentRow(raw: any): SupplierIncident {
    const prod = this.data?.products?.find((p) => p.id === raw.product_id);
    return {
      id: raw.id,
      store_id: raw.store_id || DEFAULT_STORE_ID,
      incident_number: raw.incident_number || `INC-${new Date().getFullYear()}-${String(raw.id || '').slice(0, 4).toUpperCase()}`,
      visit_id: raw.visit_id || undefined,
      supplier_id: raw.supplier_id,
      product_id: raw.product_id,
      product_name: raw.product_name || prod?.name || 'Producto',
      affected_qty: Number(raw.affected_qty || 0),
      lot_number: raw.lot_number || raw.batch_number || undefined,
      reported_by: raw.reported_by || raw.reported_by_user_id || 'd0000000-0000-0000-0000-000000000001',
      reported_at: raw.reported_at || raw.created_at || new Date().toISOString(),
      damage_reason: raw.damage_reason || raw.description || raw.reason || 'Producto en mal estado',
      photo_urls: Array.isArray(raw.photo_urls) ? raw.photo_urls : Array.isArray(raw.photos) ? raw.photos : [],
      estimated_value: Number(raw.estimated_value ?? raw.estimated_loss ?? 0),
      physical_location: raw.physical_location || 'Área de Devoluciones / Cuarentena',
      status: raw.status || 'reportado',
      resolution_notes: raw.resolution_notes || undefined,
      resolved_at: raw.resolved_at || undefined,
      created_at: raw.created_at || new Date().toISOString(),
    };
  }

  private normalizeReturnRow(raw: any): SupplierReturn {
    const prod = raw?.product_id ? this.data?.products?.find((p) => p.id === raw.product_id) : undefined;
    const items = Array.isArray(raw?.items)
      ? raw.items
      : raw?.product_id
      ? [
          {
            id: `${raw.id}-item`,
            return_id: raw.id,
            product_id: raw.product_id,
            product_name: raw.product_name || prod?.name || 'Producto',
            quantity: Number(raw.quantity || 1),
            reason: raw.reason || 'Devolución a proveedor',
            unit_cost: prod?.cost_price || 0,
            created_at: raw.created_at || new Date().toISOString(),
          },
        ]
      : [];

    return {
      id: raw.id,
      store_id: raw.store_id || DEFAULT_STORE_ID,
      return_number: raw.return_number || 'DEV-0000',
      visit_id: raw.visit_id || undefined,
      supplier_id: raw.supplier_id,
      created_by: raw.created_by || raw.responsible_user_id || 'd0000000-0000-0000-0000-000000000001',
      status: raw.status || 'retirado_confirmado',
      authorized_by: raw.authorized_by || undefined,
      physical_departure_at: raw.physical_departure_at || undefined,
      carrier_or_rep_name: raw.carrier_or_rep_name || undefined,
      document_ref: raw.document_ref || undefined,
      notes: raw.notes || undefined,
      created_at: raw.created_at || new Date().toISOString(),
      items,
    };
  }

  private normalizeExchangeRow(raw: any): SupplierExchange {
    const items = Array.isArray(raw?.items)
      ? raw.items
      : raw?.delivered_product_id && raw?.received_product_id
      ? [
          {
            id: `${raw.id}-item`,
            exchange_id: raw.id,
            original_product_id: raw.delivered_product_id,
            original_product_name: raw.delivered_product_name || 'Producto original',
            original_qty: Number(raw.delivered_qty || 1),
            original_cost: Number(raw.delivered_unit_cost || 0),
            replacement_product_id: raw.received_product_id,
            replacement_product_name: raw.received_product_name || 'Producto reemplazo',
            replacement_qty: Number(raw.received_qty || 1),
            replacement_cost: Number(raw.received_unit_cost || 0),
            reason: raw.reason || 'Cambio mano a mano',
            created_at: raw.created_at || new Date().toISOString(),
          },
        ]
      : [];

    return {
      id: raw.id,
      store_id: raw.store_id || DEFAULT_STORE_ID,
      exchange_number: raw.exchange_number || 'CAM-0000',
      visit_id: raw.visit_id || undefined,
      supplier_id: raw.supplier_id,
      processed_by: raw.processed_by || raw.responsible_user_id || 'd0000000-0000-0000-0000-000000000001',
      status: raw.status || 'completado',
      price_difference: Number(raw.price_difference ?? raw.cost_difference ?? 0),
      treatment_of_difference: raw.treatment_of_difference || 'Sin diferencia económica',
      doc_ref: raw.doc_ref || undefined,
      notes: raw.notes || undefined,
      created_at: raw.created_at || new Date().toISOString(),
      items,
    };
  }

  private normalizeReplacementRow(raw: any): SupplierReplacement {
    const prod = this.data?.products?.find((p) => p.id === raw.product_id);
    let originVisitId = raw.origin_visit_id || undefined;
    let cleanNotes: string | undefined = raw.notes || undefined;
    if (!originVisitId && typeof cleanNotes === 'string') {
      const match = cleanNotes.match(/\[VISIT:([0-9a-f-]{36})\]/i);
      if (match) {
        originVisitId = match[1];
        cleanNotes = cleanNotes.replace(match[0], '').trim() || undefined;
      }
    }
    return {
      id: raw.id,
      store_id: raw.store_id || DEFAULT_STORE_ID,
      replacement_number: raw.replacement_number || 'REP-0000',
      origin_visit_id: originVisitId,
      origin_incident_id: raw.origin_incident_id || undefined,
      supplier_id: raw.supplier_id,
      product_id: raw.product_id,
      product_name: raw.product_name || prod?.name || 'Producto',
      affected_qty: Number(raw.affected_qty || 0),
      agreed_qty: Number(raw.agreed_qty || 0),
      delivered_qty: Number(raw.delivered_qty || 0),
      commitment_date: raw.commitment_date || new Date().toISOString().split('T')[0],
      expected_delivery_date: raw.expected_delivery_date || new Date().toISOString().split('T')[0],
      status: raw.status || 'pendiente_entrega',
      responsible_user_id: raw.responsible_user_id || 'd0000000-0000-0000-0000-000000000001',
      fulfilled_at: raw.fulfilled_at || undefined,
      notes: cleanNotes,
      created_at: raw.created_at || new Date().toISOString(),
    };
  }

  private normalizeCashMovementRow(raw: any): CashMovement {
    const rawType = String(raw?.movement_type || raw?.type || 'egreso');
    const movementType: CashMovement['movement_type'] =
      rawType === 'ingreso' || rawType === 'egreso' || rawType === 'retiro_parcial'
        ? rawType
        : 'egreso';
    return {
      id: raw?.id || generateUUID(),
      store_id: raw?.store_id || DEFAULT_STORE_ID,
      session_id: raw?.session_id || '',
      movement_type: movementType,
      amount: toSafeNumber(raw?.amount, 0),
      reason: raw?.reason || 'Movimiento de caja',
      authorized_by: raw?.authorized_by || undefined,
      receipt_doc_ref: raw?.receipt_doc_ref || undefined,
      created_at: raw?.created_at || new Date().toISOString(),
    };
  }

  private normalizeSaleItemRow(raw: any, productsList?: Product[]): SaleItem {
    const catalog = productsList || this.data?.products || [];
    const prod = raw?.product_id ? catalog.find((p) => p.id === raw.product_id) : undefined;
    return {
      id: raw?.id || generateUUID(),
      store_id: raw?.store_id || DEFAULT_STORE_ID,
      sale_id: raw?.sale_id || '',
      product_id: raw?.product_id || '',
      product_name: raw?.product_name || prod?.name || 'Producto',
      product_barcode: raw?.product_barcode || prod?.barcode || undefined,
      quantity: toSafeNumber(raw?.quantity, 0),
      unit_cost: toSafeNumber(raw?.unit_cost, prod?.cost_price || 0),
      unit_price: toSafeNumber(raw?.unit_price, prod?.sale_price || 0),
      discount_percent: toSafeNumber(raw?.discount_percent, 0),
      discount_amount: toSafeNumber(raw?.discount_amount, 0),
      iva_rate: toSafeNumber(raw?.iva_rate, prod?.iva_rate ?? 15),
      subtotal: toSafeNumber(raw?.subtotal, 0),
      iva_amount: toSafeNumber(raw?.iva_amount, 0),
      total: toSafeNumber(raw?.total, 0),
      created_at: raw?.created_at || new Date().toISOString(),
    };
  }

  private normalizeSaleRow(raw: any, allSaleItems?: SaleItem[]): Sale {
    const totalAmount = toSafeNumber(raw?.total_amount ?? raw?.total, 0);
    const rawMethod = String(raw?.payment_method || 'efectivo');
    const paymentMethod: Sale['payment_method'] =
      rawMethod === 'efectivo' || rawMethod === 'tarjeta' || rawMethod === 'transferencia' || rawMethod === 'mixto'
        ? rawMethod
        : 'efectivo';
    const itemsList = Array.isArray(raw?.items)
      ? raw.items.map((it: any) => this.normalizeSaleItemRow(it))
      : allSaleItems
      ? allSaleItems.filter((it) => it.sale_id === raw?.id)
      : [];

    return {
      id: raw?.id || generateUUID(),
      store_id: raw?.store_id || DEFAULT_STORE_ID,
      sale_number: raw?.sale_number || 'VTA-0000',
      session_id: raw?.session_id || raw?.cash_session_id || undefined,
      customer_id: raw?.customer_id || 'e0000000-0000-0000-0000-000000000001',
      customer_name: raw?.customer_name || 'CONSUMIDOR FINAL',
      customer_id_number: raw?.customer_id_number || '9999999999999',
      seller_user_id: raw?.seller_user_id || raw?.cashier_user_id || 'd0000000-0000-0000-0000-000000000001',
      seller_name: raw?.seller_name || raw?.cashier_name || 'Cajero',
      subtotal_0: toSafeNumber(raw?.subtotal_0 ?? raw?.subtotal_iva_0, 0),
      subtotal_iva: toSafeNumber(raw?.subtotal_iva ?? raw?.subtotal_iva_15, 0),
      iva_amount: toSafeNumber(raw?.iva_amount ?? raw?.tax_amount, 0),
      discount_amount: toSafeNumber(raw?.discount_amount, 0),
      total_amount: totalAmount,
      status: raw?.status === 'anulada' ? 'anulada' : 'completada',
      payment_method: paymentMethod,
      amount_paid: toSafeNumber(raw?.amount_paid ?? totalAmount, totalAmount),
      change_given: toSafeNumber(raw?.change_given, 0),
      internal_doc_number: raw?.internal_doc_number || undefined,
      sri_doc_number: raw?.sri_doc_number || undefined,
      notes: raw?.notes || undefined,
      created_at: raw?.created_at || new Date().toISOString(),
      items: itemsList,
    };
  }

  private normalizeCashSessionRow(
    raw: any,
    profilesList?: UserProfile[],
    salesList?: Sale[],
    cashMovementsList?: CashMovement[]
  ): CashSession {
    const profiles = profilesList || this.data?.profiles || [];
    const userId = raw?.user_id || raw?.cashier_user_id || 'd0000000-0000-0000-0000-000000000001';
    const profile = profiles.find((p) => p.id === userId);
    const openingFloat = toSafeNumber(raw?.opening_float, 0);

    const hasExplicitTotals =
      raw?.cash_sales_total !== undefined ||
      raw?.card_sales_total !== undefined ||
      raw?.transfer_sales_total !== undefined ||
      raw?.inflows_total !== undefined ||
      raw?.outflows_total !== undefined;

    let cashSalesTotal = toSafeNumber(raw?.cash_sales_total, 0);
    let cardSalesTotal = toSafeNumber(raw?.card_sales_total, 0);
    let transferSalesTotal = toSafeNumber(raw?.transfer_sales_total, 0);
    const creditSalesTotal = toSafeNumber(raw?.credit_sales_total, 0);
    let inflowsTotal = toSafeNumber(raw?.inflows_total, 0);
    let outflowsTotal = toSafeNumber(raw?.outflows_total, 0);

    // Si la tabla cash_sessions en Supabase no tiene las columnas de desglose, recalcularlas desde ventas/movimientos vinculados
    if (!hasExplicitTotals && raw?.id) {
      const linkedSales = (salesList || this.data?.sales || []).filter(
        (s) => s.session_id === raw.id && s.status !== 'anulada'
      );
      cashSalesTotal = linkedSales
        .filter((s) => s.payment_method === 'efectivo')
        .reduce((acc, s) => acc + toSafeNumber(s.total_amount, 0), 0);
      cardSalesTotal = linkedSales
        .filter((s) => s.payment_method === 'tarjeta')
        .reduce((acc, s) => acc + toSafeNumber(s.total_amount, 0), 0);
      transferSalesTotal = linkedSales
        .filter((s) => s.payment_method === 'transferencia')
        .reduce((acc, s) => acc + toSafeNumber(s.total_amount, 0), 0);

      const linkedMovs = (cashMovementsList || this.data?.cashMovements || []).filter(
        (m) => m.session_id === raw.id
      );
      inflowsTotal = linkedMovs
        .filter((m) => m.movement_type === 'ingreso')
        .reduce((acc, m) => acc + toSafeNumber(m.amount, 0), 0);
      outflowsTotal = linkedMovs
        .filter((m) => m.movement_type !== 'ingreso')
        .reduce((acc, m) => acc + toSafeNumber(m.amount, 0), 0);
    }

    const computedExpected = Number((openingFloat + cashSalesTotal + inflowsTotal - outflowsTotal).toFixed(2));
    const expectedCash =
      raw?.expected_cash !== null && raw?.expected_cash !== undefined
        ? toSafeNumber(raw.expected_cash, computedExpected)
        : computedExpected;

    const rawStatus = String(raw?.status || 'abierta');
    const status: CashSession['status'] =
      rawStatus === 'abierta' || rawStatus === 'cerrada' || rawStatus === 'auditada'
        ? rawStatus
        : 'abierta';

    return {
      id: raw?.id || generateUUID(),
      store_id: raw?.store_id || DEFAULT_STORE_ID,
      session_number: raw?.session_number || 'TUR-0000',
      cash_register_id: raw?.cash_register_id || raw?.register_code || 'CAJA-01',
      user_id: userId,
      user_name: raw?.user_name || raw?.cashier_name || profile?.full_name || 'Cajero',
      opened_at: raw?.opened_at || raw?.created_at || new Date().toISOString(),
      closed_at: raw?.closed_at || undefined,
      opening_float: openingFloat,
      cash_sales_total: Number(cashSalesTotal.toFixed(2)),
      card_sales_total: Number(cardSalesTotal.toFixed(2)),
      transfer_sales_total: Number(transferSalesTotal.toFixed(2)),
      credit_sales_total: Number(creditSalesTotal.toFixed(2)),
      inflows_total: Number(inflowsTotal.toFixed(2)),
      outflows_total: Number(outflowsTotal.toFixed(2)),
      expected_cash: expectedCash,
      actual_counted_cash: toOptionalNumber(raw?.actual_counted_cash),
      difference: toOptionalNumber(raw?.difference ?? raw?.cash_difference),
      status,
      supervisor_id: raw?.supervisor_id || undefined,
      notes: raw?.notes || undefined,
      created_at: raw?.created_at || raw?.opened_at || new Date().toISOString(),
    };
  }

  private mergeWithLocalPending<T extends { id: string; store_id?: string; updated_at?: string; created_at?: string }>(
    remoteList: T[],
    localList: T[],
    mergeFields?: (remoteItem: T, localItem: T) => T
  ): T[] {
    const lockedTenantId =
      this.lockedStoreId && this.lockedStoreId !== DEFAULT_STORE_ID ? this.lockedStoreId : null;
    const scopedRemote = lockedTenantId
      ? remoteList.filter((item) => item.store_id === lockedTenantId)
      : remoteList;
    const scopedLocal = lockedTenantId
      ? localList.filter((item) => item.store_id === lockedTenantId)
      : localList;

    const localById = new Map(scopedLocal.map((item) => [item.id, item]));
    const remoteIds = new Set(scopedRemote.map((item) => item.id));

    const mergedRemote = scopedRemote.map((remoteItem) => {
      const localItem = localById.get(remoteItem.id);
      if (!localItem) {
        return { ...remoteItem, store_id: remoteItem.store_id || DEFAULT_STORE_ID };
      }
      if (this.pendingSyncIds.has(remoteItem.id)) {
        return localItem;
      }
      const combined = mergeFields ? mergeFields(remoteItem, localItem) : remoteItem;
      return {
        ...combined,
        store_id: remoteItem.store_id || localItem.store_id || DEFAULT_STORE_ID,
      };
    });

    const localPendingOnly = scopedLocal.filter(
      (item) =>
        !remoteIds.has(item.id) &&
        (this.pendingSyncIds.has(item.id) || (item.store_id && item.store_id !== DEFAULT_STORE_ID))
    );

    return [...localPendingOnly, ...mergedRemote];
  }

  private async execSupabaseResult(
    label: string,
    op: PromiseLike<{ error?: { code?: string; message?: string } | null }>,
    timeoutMs = 4500
  ): Promise<{ ok: boolean; error?: { code?: string; message?: string } }> {
    try {
      const result = await Promise.race([
        Promise.resolve(op),
        new Promise<{ error: { code: string; message: string } }>((resolve) =>
          setTimeout(() => resolve({ error: { code: 'TIMEOUT', message: 'Tiempo de espera agotado en Supabase' } }), timeoutMs)
        ),
      ]);
      if (result?.error) {
        console.warn(`${label}:`, result.error.message || result.error);
        return { ok: false, error: result.error };
      }
      return { ok: true };
    } catch (err: any) {
      console.warn(`${label}:`, err);
      return { ok: false, error: { code: 'NETWORK', message: err?.message || String(err) } };
    }
  }

  private async execSupabase(
    label: string,
    op: PromiseLike<{ error?: { code?: string; message?: string } | null }>
  ): Promise<boolean> {
    const res = await this.execSupabaseResult(label, op);
    return res.ok;
  }

  // Escuchar cambios en vivo desde Supabase para sincronizar entre todos los dispositivos conectados
  public initRealtime() {
    if (!isSupabaseConfigured || !supabase || this.realtimeChannel) return;
    try {
      this.realtimeChannel = supabase
        .channel('public-db-realtime-sync')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public' },
          (payload) => {
            console.log('Cambio en tiempo real detectado en Supabase:', payload);
            this.syncWithSupabase();
          }
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            console.log('Conexión en tiempo real activa con Supabase (multi-dispositivo).');
          }
        });
    } catch (e) {
      console.warn('Realtime subscription warning:', e);
    }
  }

  // Sincronización completa con Supabase PostgreSQL (con aislamiento estricto por organización)
  public async syncWithSupabase(): Promise<DatabaseSnapshot> {
    if (this.isResetting) {
      return this.getSnapshot();
    }
    if (!isSupabaseConfigured || !supabase) {
      this.isInitialized = true;
      this.notify();
      return this.getSnapshot();
    }
    try {
      const sb = supabase;
      const lockedTenantId =
        this.lockedStoreId && this.lockedStoreId !== DEFAULT_STORE_ID ? this.lockedStoreId : null;
      const hasAuthenticatedSession =
        isTestEnvironment || Boolean(lockedTenantId) || Boolean(this.loadSavedSessionProfile());

      // Helper seguro por organización:
      // - Sin sesión iniciada (pantalla /login): no descarga datos operativos de ninguna tienda.
      // - Con sesión bloqueada a una tienda cliente: consulta ÚNICAMENTE sus filas en Supabase.
      //   Si falta la columna store_id en la nube, devuelve [] (EN 0) y JAMÁS trae datos de la Matriz.
      const fetchTenantRows = async (
        table: string,
        orderColumn = 'created_at',
        ascending = false
      ): Promise<{ data: any[] | null; error?: any }> => {
        if (!hasAuthenticatedSession) {
          return { data: [] };
        }
        try {
          if (lockedTenantId) {
            const { data, error } = await sb
              .from(table)
              .select('*')
              .eq('store_id', lockedTenantId)
              .order(orderColumn, { ascending });
            if (error) {
              console.warn(`Tenant-scoped fetch ${table} notice:`, error.message || error);
              return { data: [], error };
            }
            return { data: Array.isArray(data) ? data : [] };
          }
          const { data, error } = await sb.from(table).select('*').order(orderColumn, { ascending });
          return { data: Array.isArray(data) ? data : null, error };
        } catch (err) {
          console.warn(`Fetch ${table} warning:`, err);
          return { data: lockedTenantId ? [] : null, error: err };
        }
      };

      const [
        { data: storesData },
        { data: prods, error: prodsErr },
        { data: cats },
        { data: supps },
        { data: visits },
        { data: visitItems },
        { data: incidents },
        { data: returns },
        { data: exchanges },
        { data: replacements },
        { data: movs },
        { data: custs },
        { data: sessions },
        { data: cashMovs },
        { data: salesData },
        { data: saleItemsData },
        { data: electronicDocsData },
        { data: internalDocsData },
        { data: purchaseOrdersData },
        { data: auditLogsData },
        { data: settingsData },
        { data: profsData },
      ] = await Promise.all([
        sb.from('stores').select('*').order('created_at', { ascending: true }),
        fetchTenantRows('products', 'created_at', false),
        sb.from('product_categories').select('*').order('name', { ascending: true }),
        fetchTenantRows('suppliers', 'business_name', true),
        fetchTenantRows('supplier_visits', 'created_at', false),
        fetchTenantRows('supplier_visit_items', 'created_at', false),
        fetchTenantRows('supplier_incidents', 'created_at', false),
        fetchTenantRows('supplier_returns', 'created_at', false),
        fetchTenantRows('supplier_exchanges', 'created_at', false),
        fetchTenantRows('supplier_replacements', 'created_at', false),
        fetchTenantRows('inventory_movements', 'created_at', false),
        fetchTenantRows('customers', 'created_at', false),
        fetchTenantRows('cash_sessions', 'created_at', false),
        fetchTenantRows('cash_movements', 'created_at', false),
        fetchTenantRows('sales', 'created_at', false),
        fetchTenantRows('sale_items', 'created_at', false),
        fetchTenantRows('electronic_documents', 'created_at', false),
        fetchTenantRows('internal_documents', 'created_at', false),
        fetchTenantRows('purchase_orders', 'created_at', false),
        fetchTenantRows('audit_logs', 'created_at', false),
        lockedTenantId
          ? sb.from('system_settings').select('*').eq('store_id', lockedTenantId)
          : sb.from('system_settings').select('*'),
        lockedTenantId
          ? sb.from('profiles').select('*').eq('store_id', lockedTenantId).order('created_at', { ascending: true })
          : sb.from('profiles').select('*').order('created_at', { ascending: true }),
      ]);

      if (this.isResetting) {
        return this.getSnapshot();
      }

      if (prodsErr) {
        console.warn('Error fetching products from Supabase:', prodsErr);
      }

      // 1. Sincronizar lista de organizaciones / tiendas (ignorando tiendas eliminadas)
      if (Array.isArray(storesData) && storesData.length > 0) {
        const localStoresById = new Map(this.data.stores.map((s) => [s.id, s]));
        const remoteStores: Store[] = storesData
          .filter((st: any) => !this.deletedStoreIds.has(st.id))
          .map((st: any) => {
            const localSt = localStoresById.get(st.id);
            return {
              id: st.id,
              code: st.code || 'MATRIZ-001',
              name: st.name || 'ERP / POS Ecuador',
              trade_name: st.trade_name || st.name || 'ERP / POS ECUADOR',
              ruc: st.ruc || '1790012345001',
              address: st.address || 'Ecuador',
              phone: st.phone || '+593 2 254-8900',
              email: st.email || 'administracion@erpposecuador.com',
              establishment_code: st.establishment_code || '001',
              emission_point_code: st.emission_point_code || '001',
              logo_url: st.logo_url && !String(st.logo_url).includes('dtmqftcsr') ? st.logo_url : DEFAULT_LOGO_URL,
              is_active: st.is_active ?? localSt?.is_active ?? true,
              announcement_enabled:
                st.announcement_enabled !== undefined ? Boolean(st.announcement_enabled) : localSt?.announcement_enabled,
              announcement_text:
                st.announcement_text !== undefined ? (st.announcement_text || '') : localSt?.announcement_text,
              announcement_type:
                st.announcement_type !== undefined
                  ? (st.announcement_type as Store['announcement_type'])
                  : localSt?.announcement_type,
              auto_deactivate_at:
                st.auto_deactivate_at !== undefined ? st.auto_deactivate_at : localSt?.auto_deactivate_at,
              suspension_reason:
                st.suspension_reason !== undefined ? st.suspension_reason : localSt?.suspension_reason,
              created_at: st.created_at || new Date().toISOString(),
            };
          });
        const remoteStoreIds = new Set(remoteStores.map((s) => s.id));
        const localOnlyStores = this.data.stores.filter(
          (s) => !remoteStoreIds.has(s.id) && !this.deletedStoreIds.has(s.id)
        );
        const mergedStores = [...remoteStores, ...localOnlyStores];
        this.data.stores = this.consolidateMatrizStores(mergedStores, true);
      }

      if (Array.isArray(cats) && cats.length > 0) this.data.categories = cats;
      if (Array.isArray(prods)) {
        this.data.products = this.mergeWithLocalPending(
          prods.map((p: any) => ({ ...p, store_id: p.store_id || DEFAULT_STORE_ID })),
          this.data.products
        );
      }
      if (Array.isArray(supps)) {
        this.data.suppliers = this.mergeWithLocalPending(
          supps.map((s: any) => ({ ...s, store_id: s.store_id || DEFAULT_STORE_ID })),
          this.data.suppliers
        );
      }
      if (Array.isArray(visits)) {
        const normalizedVisits = visits.map((v) => this.normalizeVisitRow(v));
        this.data.visits = this.mergeWithLocalPending(
          normalizedVisits,
          this.data.visits,
          (remoteV, localV) => ({
            ...remoteV,
            invoice_amount: remoteV.invoice_amount || localV.invoice_amount || 0,
            payment_amount: remoteV.payment_amount || localV.payment_amount || 0,
            payment_method: remoteV.payment_method || localV.payment_method,
            payment_status: remoteV.payment_amount ? remoteV.payment_status : (localV.payment_status || remoteV.payment_status),
            payment_reference: remoteV.payment_reference || localV.payment_reference,
            next_visit_date: remoteV.next_visit_date || localV.next_visit_date,
            next_visit_notes: remoteV.next_visit_notes || localV.next_visit_notes,
            has_incidents: Boolean(remoteV.has_incidents || localV.has_incidents),
            has_replacements_pending: Boolean(remoteV.has_replacements_pending || localV.has_replacements_pending),
          })
        );
      }
      if (Array.isArray(visitItems)) {
        this.data.visitItems = this.mergeWithLocalPending(
          visitItems.map((it) => this.normalizeVisitItemRow(it)),
          this.data.visitItems
        );
      }
      if (Array.isArray(incidents)) {
        this.data.incidents = this.mergeWithLocalPending(
          incidents.map((inc) => this.normalizeIncidentRow(inc)),
          this.data.incidents
        );
      }
      if (Array.isArray(returns)) {
        this.data.returns = this.mergeWithLocalPending(
          returns.map((r) => this.normalizeReturnRow(r)),
          this.data.returns,
          (remoteR, localR) => ({
            ...remoteR,
            items: remoteR.items.length > 0 ? remoteR.items : localR.items,
          })
        );
      }
      if (Array.isArray(exchanges)) {
        this.data.exchanges = this.mergeWithLocalPending(
          exchanges.map((e) => this.normalizeExchangeRow(e)),
          this.data.exchanges,
          (remoteE, localE) => ({
            ...remoteE,
            items: remoteE.items.length > 0 ? remoteE.items : localE.items,
          })
        );
      }
      if (Array.isArray(replacements)) {
        this.data.replacements = this.mergeWithLocalPending(
          replacements.map((rep) => this.normalizeReplacementRow(rep)),
          this.data.replacements,
          (remoteRep, localRep) => ({
            ...remoteRep,
            origin_visit_id: remoteRep.origin_visit_id || localRep.origin_visit_id,
            origin_incident_id: remoteRep.origin_incident_id || localRep.origin_incident_id,
          })
        );
      }
      if (Array.isArray(movs)) {
        this.data.movements = this.mergeWithLocalPending(
          movs.map((m: any) => ({ ...m, store_id: m.store_id || DEFAULT_STORE_ID })),
          this.data.movements
        );
      }
      if (Array.isArray(custs)) {
        this.data.customers = this.mergeWithLocalPending(
          custs.map((c: any) => ({ ...c, store_id: c.store_id || DEFAULT_STORE_ID })),
          this.data.customers
        );
      }
      if (Array.isArray(saleItemsData)) {
        this.data.saleItems = this.mergeWithLocalPending(
          saleItemsData.map((si) => this.normalizeSaleItemRow(si, this.data.products)),
          this.data.saleItems
        );
      }
      if (Array.isArray(salesData)) {
        const normalizedSales = salesData.map((s) => this.normalizeSaleRow(s, this.data.saleItems));
        this.data.sales = this.mergeWithLocalPending(normalizedSales, this.data.sales);
      }
      if (Array.isArray(cashMovs)) {
        this.data.cashMovements = this.mergeWithLocalPending(
          cashMovs.map((m) => this.normalizeCashMovementRow(m)),
          this.data.cashMovements
        );
      }
      if (Array.isArray(sessions)) {
        const effectiveProfiles = Array.isArray(profsData) && profsData.length > 0 ? profsData : this.data.profiles;
        const normalizedSessions = sessions.map((cs) =>
          this.normalizeCashSessionRow(cs, effectiveProfiles, this.data.sales, this.data.cashMovements)
        );
        this.data.cashSessions = this.mergeWithLocalPending(
          normalizedSessions,
          this.data.cashSessions,
          (remoteS, localS) => ({
            ...remoteS,
            cash_sales_total: remoteS.cash_sales_total || localS.cash_sales_total || 0,
            card_sales_total: remoteS.card_sales_total || localS.card_sales_total || 0,
            transfer_sales_total: remoteS.transfer_sales_total || localS.transfer_sales_total || 0,
            credit_sales_total: remoteS.credit_sales_total || localS.credit_sales_total || 0,
            inflows_total: remoteS.inflows_total || localS.inflows_total || 0,
            outflows_total: remoteS.outflows_total || localS.outflows_total || 0,
          })
        );
      }
      if (Array.isArray(electronicDocsData)) {
        this.data.electronicDocs = this.mergeWithLocalPending(
          electronicDocsData.map((d: any) => ({ ...d, store_id: d.store_id || DEFAULT_STORE_ID })),
          this.data.electronicDocs
        );
      }
      if (Array.isArray(internalDocsData)) {
        this.data.internalDocs = this.mergeWithLocalPending(
          internalDocsData.map((d: any) => ({ ...d, store_id: d.store_id || DEFAULT_STORE_ID })),
          this.data.internalDocs
        );
      }
      if (this.data.internalDocs.length === 0 && this.data.sales.length > 0) {
        this.data.internalDocs = this.data.sales.map((s) => ({
          id: generateUUID(),
          store_id: s.store_id || DEFAULT_STORE_ID,
          doc_number: s.internal_doc_number || s.sale_number,
          doc_type: 'comprobante_venta_interno',
          reference_id: s.id,
          issued_by: s.seller_user_id || 'd0000000-0000-0000-0000-000000000001',
          issuer_name: s.seller_name || 'Sistema',
          recipient_name: s.customer_name || 'CONSUMIDOR FINAL',
          total_amount: toSafeNumber(s.total_amount, 0),
          details: {
            saleNumber: s.sale_number,
            paymentMethod: s.payment_method,
            subtotal0: toSafeNumber(s.subtotal_0, 0),
            subtotalIva: toSafeNumber(s.subtotal_iva, 0),
            ivaAmount: toSafeNumber(s.iva_amount, 0),
          },
          created_at: s.created_at,
        }));
      }
      if (Array.isArray(purchaseOrdersData)) {
        this.data.purchaseOrders = this.mergeWithLocalPending(
          purchaseOrdersData.map((po: any) => ({ ...po, store_id: po.store_id || DEFAULT_STORE_ID })),
          this.data.purchaseOrders
        );
      }
      if (Array.isArray(auditLogsData)) {
        this.data.auditLogs = this.mergeWithLocalPending(
          auditLogsData.map((log: any) => ({ ...log, store_id: log.store_id || DEFAULT_STORE_ID })),
          this.data.auditLogs
        );
      }
      if (Array.isArray(settingsData) && settingsData.length > 0) {
        for (const row of settingsData as any[]) {
          const stId = row.store_id || DEFAULT_STORE_ID;
          const prevSettings = this.storeSettings[stId] || JSON.parse(JSON.stringify(cleanZeroData.settings));
          const mergedSettings: SystemSettings = {
            ...prevSettings,
            ...row,
            store_id: stId,
          };
          if (!mergedSettings.logo_url || mergedSettings.logo_url.includes('dtmqftcsr')) {
            mergedSettings.logo_url = DEFAULT_LOGO_URL;
          }
          this.storeSettings[stId] = mergedSettings;
        }
      }
      if (Array.isArray(profsData) && profsData.length > 0) {
        this.mergeRemoteProfiles(profsData);
      } else if (this.deletedProfileIds.size > 0) {
        this.data.profiles = this.data.profiles.filter((p) => !this.deletedProfileIds.has(p.id));
      }

      if (lockedTenantId) {
        this.purgeNonTenantData(this.data, lockedTenantId);
      }

      this.ensureStoreResources(this.activeStoreId);
      this.data.settings = { ...this.storeSettings[this.activeStoreId] };

      this.isInitialized = true;
      this.saveStoreSettings();
      this.saveToStorage();
      this.notify();
    } catch (err) {
      console.warn('Supabase sync notice:', err);
      this.isInitialized = true;
      this.notify();
    }
    return this.getSnapshot();
  }


  public seedTestData() {
    this.deletedProfileIds.clear();
    const sid = this.activeStoreId || DEFAULT_STORE_ID;
    this.ensureStoreResources(sid);
    if (!this.data.products.some((p) => this.belongsToStore(p, sid))) {
      this.data.products.push({
        id: 'a765e0b6-2fcb-40fd-b71d-069b246c6a1a',
        store_id: sid,
        internal_code: 'ABR-001',
        barcode: '7861001234567',
        name: 'Aceite Comestible 1L',
        category_id: 'c0000000-0000-0000-0000-000000000001',
        unit_of_measure: 'unidad',
        unit_purchase: 'unidad',
        unit_conversion_ratio: 1,
        cost_price: 2.10,
        avg_cost: 2.10,
        sale_price: 2.65,
        iva_rate: 15.00,
        min_stock: 5,
        max_stock: 50,
        current_stock: 20,
        reserved_stock: 0,
        quarantine_stock: 2,
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
    if (!this.data.suppliers.some((s) => this.belongsToStore(s, sid))) {
      this.data.suppliers.push({
        id: '6d1da238-b55b-4f3f-9f81-23b03d172148',
        store_id: sid,
        ruc: '1790005527001',
        business_name: 'PRONACA C.A.',
        trade_name: 'PRONACA',
        city: 'Quito',
        address: 'Quito, Ecuador',
        payment_terms_days: 15,
        lead_time_days: 2,
        is_active: true,
        created_at: new Date().toISOString(),
      });
    }
    if (!this.data.visits.some((v) => this.belongsToStore(v, sid))) {
      this.data.visits.push({
        id: generateUUID(),
        store_id: sid,
        visit_number: 'VIS-2026-0001',
        supplier_id: '6d1da238-b55b-4f3f-9f81-23b03d172148',
        sales_rep_name: 'Carlos Ruiz',
        check_in_time: new Date().toISOString(),
        receiver_user_id: 'd0000000-0000-0000-0000-000000000004',
        reason: 'Entrega semanal',
        status: 'en_curso',
        has_incidents: false,
        has_replacements_pending: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
    if (!this.data.cashSessions.some((c) => this.belongsToStore(c, sid))) {
      this.data.cashSessions.push({
        id: generateUUID(),
        store_id: sid,
        session_number: 'CAJA-2026-0001',
        cash_register_id: 'reg-01',
        user_id: 'ee9ecaf2-3a09-4a1a-af8f-fd417a743628',
        user_name: 'Ing. Mateo Falconi',
        opened_at: new Date().toISOString(),
        opening_float: 50.00,
        cash_sales_total: 0,
        card_sales_total: 0,
        transfer_sales_total: 0,
        credit_sales_total: 0,
        inflows_total: 0,
        outflows_total: 0,
        expected_cash: 50.00,
        status: 'abierta',
        created_at: new Date().toISOString(),
      });
    }
  }

  private saveToStorage() {
    if (isTestEnvironment) return;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(this.data));
        this.saveStoreSettings();
        this.saveActiveStoreId(this.activeStoreId);
      }
    } catch {
      // Ignorar errores de almacenamiento local
    }
  }

  private persist() {
    this.cleanLocalStorage();
    this.saveToStorage();
    this.notify();
  }

  public subscribe(listener: () => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach((l) => l());
  }

  public getSnapshot(): DatabaseSnapshot {
    const effectiveStoreId = this.lockedStoreId || this.activeStoreId;
    const isLockedClient = Boolean(this.lockedStoreId && this.lockedStoreId !== DEFAULT_STORE_ID);
    this.ensureStoreResources(effectiveStoreId);
    const activeSettings = this.storeSettings[effectiveStoreId] || this.data.settings;
    const visibleStores = isLockedClient
      ? this.data.stores.filter((s) => s.id === effectiveStoreId)
      : [...this.data.stores];
    const profilesWithStore = this.data.profiles
      .filter((p) => !isLockedClient || p.store_id === effectiveStoreId)
      .map((p) => {
        const stId = p.store_id || DEFAULT_STORE_ID;
        const store = this.data.stores.find((s) => s.id === stId);
        return {
          ...p,
          store_id: stId,
          store_name: store?.name || p.store_name || DEFAULT_STORE.name,
        };
      });

    return {
      stores: visibleStores,
      activeStoreId: effectiveStoreId,
      settings: { ...activeSettings, store_id: effectiveStoreId },
      categories: [...this.data.categories],
      profiles: profilesWithStore,
      automations: [...this.data.automations],
      products: this.data.products.filter((x) => this.belongsToActiveStore(x)),
      suppliers: this.data.suppliers.filter((x) => this.belongsToActiveStore(x)),
      customers: this.data.customers.filter((x) => this.belongsToActiveStore(x)),
      visits: this.data.visits.filter((x) => this.belongsToActiveStore(x)),
      visitItems: this.data.visitItems.filter((x) => this.belongsToActiveStore(x)),
      movements: this.data.movements.filter((x) => this.belongsToActiveStore(x)),
      sales: this.data.sales.filter((x) => this.belongsToActiveStore(x)),
      saleItems: this.data.saleItems.filter((x) => this.belongsToActiveStore(x)),
      cashSessions: this.data.cashSessions.filter((x) => this.belongsToActiveStore(x)),
      cashMovements: this.data.cashMovements.filter((x) => this.belongsToActiveStore(x)),
      electronicDocs: this.data.electronicDocs.filter((x) => this.belongsToActiveStore(x)),
      internalDocs: this.data.internalDocs.filter((x) => this.belongsToActiveStore(x)),
      purchaseOrders: this.data.purchaseOrders.filter((x) => this.belongsToActiveStore(x)),
      auditLogs: this.data.auditLogs.filter((x) => this.belongsToActiveStore(x)),
      incidents: this.data.incidents.filter((x) => this.belongsToActiveStore(x)),
      returns: this.data.returns.filter((x) => this.belongsToActiveStore(x)),
      exchanges: this.data.exchanges.filter((x) => this.belongsToActiveStore(x)),
      replacements: this.data.replacements.filter((x) => this.belongsToActiveStore(x)),
      emailQueue: this.data.emailQueue.filter((x) => this.belongsToActiveStore(x)),
      notifications: this.data.notifications.filter((x) => this.belongsToActiveStore(x)),
    };
  }

  public persistState() {
    this.persist();
  }

  // --- MULTI-TIENDA / ORGANIZACIONES Y REINICIO EN 0 ("NUEVA TIENDA") ---
  public async createStore(
    storeData: {
      name: string;
      trade_name?: string;
      ruc: string;
      address?: string;
      phone?: string;
      email?: string;
      establishment_code?: string;
      emission_point_code?: string;
      logo_url?: string;
    },
    actorId: string = 'd0000000-0000-0000-0000-000000000001',
    actorName: string = 'Administrador',
    options?: {
      switchToNew?: boolean;
      initialAdmin?: {
        full_name: string;
        email: string;
        password: string;
        phone?: string;
      };
    }
  ): Promise<{ store: Store; adminUser?: UserProfile; adminError?: string }> {
    const cleanName = storeData.name.trim();
    if (!cleanName) throw new Error('El nombre de la nueva tienda/organización es obligatorio.');

    const storeId = generateUUID();
    const usedCodes = new Set(this.data.stores.map((s) => (s.code || '').toUpperCase()));
    let seq = this.data.stores.length + 1;
    let code = `TDA-${String(seq).padStart(3, '0')}`.slice(0, 10);
    while (usedCodes.has(code.toUpperCase())) {
      seq += 1;
      code = `TDA-${String(seq).padStart(3, '0')}`.slice(0, 10);
    }
    const nowIso = new Date().toISOString();

    const newStore: Store = {
      id: storeId,
      code,
      name: cleanName,
      trade_name: (storeData.trade_name || cleanName).trim().toUpperCase(),
      ruc: (storeData.ruc || '1790012345001').trim(),
      address: (storeData.address || 'Ecuador').trim(),
      phone: (storeData.phone || '+593 0 000-0000').trim(),
      email: (storeData.email || 'administracion@erpposecuador.com').trim(),
      establishment_code: (storeData.establishment_code || '001').trim().slice(0, 3),
      emission_point_code: (storeData.emission_point_code || '001').trim().slice(0, 3),
      logo_url: storeData.logo_url?.trim() || DEFAULT_LOGO_URL,
      is_active: true,
      created_at: nowIso,
    };

    const newSettings = this.buildSettingsFromStore(newStore);
    this.data.stores = [...this.data.stores, newStore];
    this.storeSettings[storeId] = newSettings;
    this.ensureStoreResources(storeId);

    // Sincronizar tienda y configuración inicial en Supabase antes de crear usuarios ligados por FK
    await this.upsertStoreToSupabase(newStore, newSettings);

    let adminUser: UserProfile | undefined;
    let adminError: string | undefined;
    if (options?.initialAdmin && options.initialAdmin.email.trim() && options.initialAdmin.full_name.trim()) {
      const res = await this.createProfile({
        full_name: options.initialAdmin.full_name.trim(),
        email: options.initialAdmin.email.trim(),
        role: 'administrador',
        phone: options.initialAdmin.phone?.trim(),
        password: options.initialAdmin.password,
        store_id: storeId,
      });
      if (res.success && res.user) {
        adminUser = res.user;
      } else {
        adminError = res.error;
      }
    }

    if (options?.switchToNew) {
      this.activeStoreId = storeId;
      this.data.activeStoreId = storeId;
      this.data.settings = { ...newSettings };
      this.saveActiveStoreId(storeId);
    }

    this.addAuditLog(
      actorId,
      actorName,
      'CREACION_NUEVA_TIENDA',
      'Organizaciones & Tiendas',
      newStore.code,
      `Nueva organización creada en 0: ${newStore.name} (RUC: ${newStore.ruc})`
    );
    this.persist();
    return { store: newStore, adminUser, adminError };
  }

  public async resetStoreData(
    targetStoreId: string = this.activeStoreId,
    options?: {
      newStoreName?: string;
      newTradeName?: string;
      newRuc?: string;
      newAddress?: string;
      newPhone?: string;
      newEmail?: string;
    },
    _actorId: string = 'd0000000-0000-0000-0000-000000000001',
    _actorName: string = 'Administrador'
  ): Promise<{ clearedCount: number }> {
    const storeId = targetStoreId || this.activeStoreId || DEFAULT_STORE_ID;
    this.isResetting = true;

    try {
      // Capturar IDs por tabla pertenecientes únicamente a esta tienda (respaldo seguro si Supabase aún no tiene store_id)
      const collectIds = <T extends { id: string; store_id?: string }>(arr: T[]) =>
        arr.filter((x) => this.belongsToStore(x, storeId)).map((x) => x.id);

      const idsByTable: Record<string, string[]> = {
        sale_items: collectIds(this.data.saleItems),
        sales: collectIds(this.data.sales),
        cash_movements: collectIds(this.data.cashMovements),
        cash_sessions: collectIds(this.data.cashSessions),
        supplier_visit_items: collectIds(this.data.visitItems),
        supplier_replacements: collectIds(this.data.replacements),
        supplier_incidents: collectIds(this.data.incidents),
        supplier_returns: collectIds(this.data.returns),
        supplier_exchanges: collectIds(this.data.exchanges),
        supplier_visits: collectIds(this.data.visits),
        purchase_orders: collectIds(this.data.purchaseOrders),
        inventory_movements: collectIds(this.data.movements),
        electronic_documents: collectIds(this.data.electronicDocs),
        internal_documents: collectIds(this.data.internalDocs),
        products: collectIds(this.data.products),
        suppliers: collectIds(this.data.suppliers),
        customers: this.data.customers
          .filter(
            (c) =>
              this.belongsToStore(c, storeId) &&
              c.identification_type !== 'consumidor_final' &&
              c.identification_number !== '9999999999999'
          )
          .map((c) => c.id),
        email_queue: collectIds(this.data.emailQueue),
        notifications: collectIds(this.data.notifications),
        audit_logs: collectIds(this.data.auditLogs),
      };

      const clearedCount = Object.values(idsByTable).reduce((acc, list) => acc + list.length, 0);

      // Limpiar pendingSyncIds de registros borrados
      for (const ids of Object.values(idsByTable)) {
        for (const id of ids) {
          this.pendingSyncIds.delete(id);
        }
      }
      this.savePendingSyncIds();

      // Eliminar todos los datos operativos de esta tienda dejando el sistema 100% en 0
      const keepOtherStores = <T extends { store_id?: string }>(arr: T[]) =>
        arr.filter((x) => !this.belongsToStore(x, storeId));

      this.data.saleItems = keepOtherStores(this.data.saleItems);
      this.data.sales = keepOtherStores(this.data.sales);
      this.data.cashMovements = keepOtherStores(this.data.cashMovements);
      this.data.cashSessions = keepOtherStores(this.data.cashSessions);
      this.data.visitItems = keepOtherStores(this.data.visitItems);
      this.data.replacements = keepOtherStores(this.data.replacements);
      this.data.incidents = keepOtherStores(this.data.incidents);
      this.data.returns = keepOtherStores(this.data.returns);
      this.data.exchanges = keepOtherStores(this.data.exchanges);
      this.data.visits = keepOtherStores(this.data.visits);
      this.data.purchaseOrders = keepOtherStores(this.data.purchaseOrders);
      this.data.movements = keepOtherStores(this.data.movements);
      this.data.electronicDocs = keepOtherStores(this.data.electronicDocs);
      this.data.internalDocs = keepOtherStores(this.data.internalDocs);
      this.data.products = keepOtherStores(this.data.products);
      this.data.suppliers = keepOtherStores(this.data.suppliers);
      this.data.emailQueue = keepOtherStores(this.data.emailQueue);
      this.data.notifications = keepOtherStores(this.data.notifications);
      this.data.auditLogs = keepOtherStores(this.data.auditLogs);
      this.data.customers = [
        ...keepOtherStores(this.data.customers),
        this.createConsumidorFinalForStore(storeId),
      ];

      // Actualizar identidad comercial de la tienda si el usuario ingresó nuevos datos
      if (options && (options.newStoreName?.trim() || options.newRuc?.trim() || options.newTradeName?.trim())) {
        const currentStore = this.data.stores.find((s) => s.id === storeId);
        const currentSettings = this.storeSettings[storeId] || { ...this.data.settings, store_id: storeId };
        const updatedName = options.newStoreName?.trim() || currentSettings.store_name;
        const updatedTrade = options.newTradeName?.trim() || options.newStoreName?.trim()?.toUpperCase() || currentSettings.trade_name;
        const updatedRuc = options.newRuc?.trim() || currentSettings.ruc;
        const updatedAddress = options.newAddress?.trim() || currentSettings.address;
        const updatedPhone = options.newPhone?.trim() || currentSettings.phone;
        const updatedEmail = options.newEmail?.trim() || currentSettings.email;

        if (currentStore) {
          currentStore.name = updatedName;
          currentStore.trade_name = updatedTrade;
          currentStore.ruc = updatedRuc;
          currentStore.address = updatedAddress;
          currentStore.phone = updatedPhone;
          currentStore.email = updatedEmail;
          this.data.stores = [...this.data.stores];
        }

        const updatedSettings: SystemSettings = {
          ...currentSettings,
          store_id: storeId,
          store_name: updatedName,
          trade_name: updatedTrade,
          ruc: updatedRuc,
          address: updatedAddress,
          phone: updatedPhone,
          email: updatedEmail,
        };
        this.storeSettings[storeId] = updatedSettings;
        if (storeId === this.activeStoreId) {
          this.data.settings = { ...updatedSettings };
        }
        if (currentStore) {
          await this.upsertStoreToSupabase(currentStore, updatedSettings);
        }
      }

      this.persist();

      // Ejecutar borrado limpio en Supabase en orden respetando llaves foráneas (hijos -> padres)
      if (isSupabaseConfigured && supabase) {
        const sb = supabase;
        const tablesInDeleteOrder: Array<{ table: string; preserveConsumidorFinal?: boolean }> = [
          { table: 'sale_items' },
          { table: 'electronic_documents' },
          { table: 'internal_documents' },
          { table: 'sales' },
          { table: 'cash_movements' },
          { table: 'cash_sessions' },
          { table: 'supplier_visit_items' },
          { table: 'supplier_return_items' },
          { table: 'supplier_exchange_items' },
          { table: 'supplier_replacements' },
          { table: 'supplier_incidents' },
          { table: 'supplier_returns' },
          { table: 'supplier_exchanges' },
          { table: 'supplier_visits' },
          { table: 'purchase_order_items' },
          { table: 'purchase_orders' },
          { table: 'inventory_movements' },
          { table: 'product_supplier_codes' },
          { table: 'supplier_contacts' },
          { table: 'supplier_agreements' },
          { table: 'products' },
          { table: 'suppliers' },
          { table: 'customers', preserveConsumidorFinal: true },
          { table: 'email_queue' },
          { table: 'notifications' },
          { table: 'audit_logs' },
        ];

        for (const entry of tablesInDeleteOrder) {
          let delByStore = sb.from(entry.table).delete().eq('store_id', storeId);
          if (entry.preserveConsumidorFinal) {
            delByStore = delByStore.neq('identification_number', '9999999999999');
          }
          const res = await this.execSupabaseResult(`Supabase reset ${entry.table}`, delByStore);

          if (res.ok) {
            if (storeId === DEFAULT_STORE_ID) {
              let delNull = sb.from(entry.table).delete().is('store_id', null);
              if (entry.preserveConsumidorFinal) {
                delNull = delNull.neq('identification_number', '9999999999999');
              }
              await this.execSupabaseResult(`Supabase reset ${entry.table} legacy null`, delNull);
            }
          } else if (isColumnMissingError(res.error)) {
            if (storeId === DEFAULT_STORE_ID) {
              let delAll = sb.from(entry.table).delete().neq('id', '00000000-0000-0000-0000-000000000000');
              if (entry.preserveConsumidorFinal) {
                delAll = delAll.neq('identification_number', '9999999999999');
              }
              await this.execSupabaseResult(`Supabase reset ${entry.table} full`, delAll);
            } else {
              const targetIds = idsByTable[entry.table] || [];
              if (targetIds.length > 0) {
                await this.execSupabaseResult(
                  `Supabase reset ${entry.table} by ids`,
                  sb.from(entry.table).delete().in('id', targetIds)
                );
              }
            }
          }
        }
      }

      return { clearedCount };
    } finally {
      this.isResetting = false;
    }
  }

  public async deleteStore(
    targetStoreId: string,
    options?: { deleteAssignedUsers?: boolean },
    actorId: string = 'd0000000-0000-0000-0000-000000000001',
    actorName: string = 'Administrador'
  ): Promise<{ deletedUsersCount: number }> {
    const targetStore = this.data.stores.find((s) => s.id === targetStoreId);
    if (!targetStore) {
      throw new Error('Organización / tienda no encontrada.');
    }
    if (targetStore.id === DEFAULT_STORE_ID || targetStore.code === 'MATRIZ-001') {
      throw new Error('No se puede eliminar la organización principal Matriz (MATRIZ-001).');
    }

    const deleteAssignedUsers = options?.deleteAssignedUsers ?? true;

    // 1. Limpiar todos los datos operativos de esta organización (local + Supabase)
    await this.resetStoreData(targetStoreId, undefined, actorId, actorName);

    // 2. Eliminar también su cliente Consumidor Final en memoria y en Supabase
    this.data.customers = this.data.customers.filter((c) => !this.belongsToStore(c, targetStoreId));

    // 3. Manejar usuarios asignados exclusivamente a esta organización
    const assignedUsers = this.data.profiles.filter(
      (p) => p.store_id === targetStoreId && p.id !== actorId
    );
    let deletedUsersCount = 0;

    if (deleteAssignedUsers) {
      for (const prof of assignedUsers) {
        await this.deleteProfile(prof.id, { id: actorId, name: actorName });
        deletedUsersCount += 1;
      }
    } else {
      for (const prof of assignedUsers) {
        prof.store_id = DEFAULT_STORE_ID;
        prof.store_name = DEFAULT_STORE.name;
        if (isSupabaseConfigured && supabase) {
          await this.execSupabase(
            'Supabase reassign profile on store delete',
            supabase.from('profiles').update({ store_id: DEFAULT_STORE_ID }).eq('id', prof.id)
          );
        }
      }
    }

    // 4. Remover tienda y su configuración del estado local y marcarla como eliminada
    this.markStoreDeleted(targetStoreId);
    this.data.stores = this.data.stores.filter((s) => s.id !== targetStoreId);
    delete this.storeSettings[targetStoreId];

    // 5. Si estábamos inspeccionando la tienda eliminada, regresar a la Matriz
    if (this.activeStoreId === targetStoreId) {
      this.activeStoreId = DEFAULT_STORE_ID;
      this.data.activeStoreId = DEFAULT_STORE_ID;
      this.ensureStoreResources(DEFAULT_STORE_ID);
      this.data.settings = { ...this.storeSettings[DEFAULT_STORE_ID] };
      this.saveActiveStoreId(DEFAULT_STORE_ID);
    }

    // 6. Eliminar registros de la tienda en Supabase (customers residuales, system_settings y stores)
    if (isSupabaseConfigured && supabase) {
      const sb = supabase;
      await this.execSupabase('Supabase delete store customers', sb.from('customers').delete().eq('store_id', targetStoreId));
      await this.execSupabase('Supabase delete store settings', sb.from('system_settings').delete().eq('store_id', targetStoreId));
      await this.execSupabase('Supabase delete store row', sb.from('stores').delete().eq('id', targetStoreId));
    }

    this.addAuditLog(
      actorId,
      actorName,
      'ELIMINACION_ORGANIZACION',
      'Organizaciones & Tiendas',
      targetStore.code,
      `Organización eliminada permanentemente: ${targetStore.name} (${targetStore.ruc}). Usuarios eliminados: ${deletedUsersCount}`
    );
    this.persist();
    return { deletedUsersCount };
  }

  public async updateStoreControl(
    targetStoreId: string,
    updates: {
      is_active?: boolean;
      announcement_enabled?: boolean;
      announcement_text?: string;
      announcement_type?: 'info' | 'warning' | 'danger';
      auto_deactivate_at?: string | null;
      suspension_reason?: string | null;
    },
    actorId: string = 'd0000000-0000-0000-0000-000000000001',
    actorName: string = 'Administrador'
  ): Promise<Store> {
    const targetStore = this.data.stores.find((s) => s.id === targetStoreId);
    if (!targetStore) {
      throw new Error('Organización / tienda no encontrada.');
    }
    if (targetStore.id === DEFAULT_STORE_ID && updates.is_active === false) {
      throw new Error('No se puede desactivar la organización principal Matriz (MATRIZ-001).');
    }

    const updatedStore: Store = {
      ...targetStore,
      is_active: updates.is_active !== undefined ? updates.is_active : targetStore.is_active,
      announcement_enabled:
        updates.announcement_enabled !== undefined ? updates.announcement_enabled : targetStore.announcement_enabled,
      announcement_text:
        updates.announcement_text !== undefined ? updates.announcement_text : targetStore.announcement_text,
      announcement_type:
        updates.announcement_type !== undefined ? updates.announcement_type : targetStore.announcement_type,
      auto_deactivate_at:
        updates.auto_deactivate_at !== undefined ? updates.auto_deactivate_at : targetStore.auto_deactivate_at,
      suspension_reason:
        updates.suspension_reason !== undefined ? updates.suspension_reason : targetStore.suspension_reason,
    };

    this.data.stores = this.data.stores.map((s) => (s.id === targetStoreId ? updatedStore : s));
    this.persist();

    const settings = this.storeSettings[targetStoreId] || this.buildSettingsFromStore(updatedStore);
    await this.upsertStoreToSupabase(updatedStore, settings);

    const statusDesc =
      updatedStore.is_active === false
        ? 'SUSPENDIDA'
        : updatedStore.auto_deactivate_at
        ? `ACTIVA (vence ${new Date(updatedStore.auto_deactivate_at).toLocaleDateString('es-EC')})`
        : 'ACTIVA';

    this.addAuditLog(
      actorId,
      actorName,
      'CONTROL_SUSCRIPCION_ORGANIZACION',
      'Organizaciones & Tiendas',
      updatedStore.code,
      `Control actualizado para ${updatedStore.name}: ${statusDesc}${updatedStore.announcement_enabled ? ' • Anuncio activo' : ''}`
    );
    this.persist();
    return updatedStore;
  }

  public async broadcastAnnouncementToOtherStores(
    params: {
      enabled: boolean;
      text: string;
      type: 'info' | 'warning' | 'danger';
      scheduleDays?: number | null;
    },
    actorId: string = 'd0000000-0000-0000-0000-000000000001',
    actorName: string = 'Administrador'
  ): Promise<number> {
    const otherStores = this.data.stores.filter((s) => s.id !== DEFAULT_STORE_ID);
    const autoDeactivateAt =
      params.scheduleDays && params.scheduleDays > 0
        ? new Date(Date.now() + params.scheduleDays * 24 * 60 * 60 * 1000).toISOString()
        : undefined;

    for (const st of otherStores) {
      await this.updateStoreControl(
        st.id,
        {
          announcement_enabled: params.enabled,
          announcement_text: params.text,
          announcement_type: params.type,
          ...(autoDeactivateAt !== undefined ? { auto_deactivate_at: autoDeactivateAt } : {}),
        },
        actorId,
        actorName
      );
    }
    return otherStores.length;
  }

  // --- GESTIÓN DE PERFILES Y USUARIOS ---
  public async createProfile(profileData: {
    full_name: string;
    email: string;
    role: UserRole;
    phone?: string;
    password?: string;
    store_id?: string;
  }): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
    const emailClean = profileData.email.trim().toLowerCase();
    const existing = this.data.profiles.find((p) => p.email.toLowerCase() === emailClean);
    if (existing) {
      return { success: false, error: 'Ya existe un usuario con ese correo electrónico.' };
    }

    const targetStoreId = profileData.store_id || this.activeStoreId || DEFAULT_STORE_ID;
    this.ensureStoreResources(targetStoreId);
    const targetStore = this.getStoreById(targetStoreId);

    let assignedId = generateUUID();

    if (isSupabaseConfigured && supabase) {
      try {
        // Asegurar que la organización / tienda exista en Supabase antes del upsert de profiles
        if (targetStore) {
          await this.upsertStoreToSupabase(
            targetStore,
            this.storeSettings[targetStoreId] || this.buildSettingsFromStore(targetStore)
          );
        }

        // Guardar la sesión actual del admin para que signUp no sobrescriba su sesión activa
        let previousSession: { access_token: string; refresh_token: string } | null = null;
        try {
          const { data: currSess } = await supabase.auth.getSession();
          if (currSess?.session?.access_token && currSess?.session?.refresh_token) {
            previousSession = {
              access_token: currSess.session.access_token,
              refresh_token: currSess.session.refresh_token,
            };
          }
        } catch {
          // Ignorar
        }

        if (profileData.password) {
          const { data: authData, error: authErr } = await supabase.auth.signUp({
            email: emailClean,
            password: profileData.password,
            options: {
              data: {
                full_name: profileData.full_name,
                role: profileData.role,
                phone: profileData.phone || '',
                store_id: targetStoreId,
              },
            },
          });
          if (authData?.user?.id) {
            assignedId = authData.user.id;
          } else if (authErr) {
            console.warn('Supabase signUp notice:', authErr.message);
          }

          if (previousSession) {
            try {
              await supabase.auth.setSession(previousSession);
            } catch {
              // Ignorar
            }
          }
        }

        const profilePayload: Record<string, any> = {
          id: assignedId,
          email: emailClean,
          full_name: profileData.full_name,
          role: profileData.role,
          store_id: targetStoreId,
          phone: profileData.phone || '',
          is_active: true,
          updated_at: new Date().toISOString(),
        };

        const { data: upsertData, error: upsertErr } = await supabase
          .from('profiles')
          .upsert(profilePayload, { onConflict: 'email' })
          .select()
          .maybeSingle();

        if (!upsertErr && upsertData?.id) {
          assignedId = upsertData.id;
        } else if (upsertErr) {
          console.warn('Supabase profile upsert notice:', upsertErr.message || upsertErr);
          // Si falló por FK 23503 en store_id, re-asegurar la tienda en Supabase y reintentar CON store_id (NUNCA omitir store_id para otras organizaciones)
          if (upsertErr.code === '23503' && targetStore) {
            await this.upsertStoreToSupabase(
              targetStore,
              this.storeSettings[targetStoreId] || this.buildSettingsFromStore(targetStore)
            );
            const retryWithStore = await supabase
              .from('profiles')
              .upsert(profilePayload, { onConflict: 'email' })
              .select()
              .maybeSingle();
            if (!retryWithStore.error && retryWithStore.data?.id) {
              assignedId = retryWithStore.data.id;
            }
          } else if (isColumnMissingError(upsertErr) && targetStoreId === DEFAULT_STORE_ID) {
            const { store_id: _omit, ...fallbackPayload } = profilePayload;
            const retry = await supabase.from('profiles').upsert(fallbackPayload, { onConflict: 'email' }).select().maybeSingle();
            if (!retry.error && retry.data?.id) {
              assignedId = retry.data.id;
            }
          }
        }

        // Garantizar explícitamente que el trigger on_auth_user_created no dejó store_id en NULL
        await this.execSupabase(
          'Supabase profile store_id enforce',
          supabase
            .from('profiles')
            .update({
              store_id: targetStoreId,
              role: profileData.role,
              full_name: profileData.full_name,
              updated_at: new Date().toISOString(),
            })
            .eq('email', emailClean)
        );
      } catch (err) {
        console.warn('Supabase profile sync error:', err);
      }
    }

    const newUser: UserProfile = {
      id: assignedId,
      email: emailClean,
      full_name: profileData.full_name,
      role: profileData.role,
      store_id: targetStoreId,
      store_name: targetStore?.name || DEFAULT_STORE.name,
      is_active: true,
      phone: profileData.phone || '',
      created_at: new Date().toISOString(),
    };

    this.unmarkProfileDeleted(newUser.id);
    this.data.profiles = [...this.data.profiles, newUser];
    this.persist();

    this.addAuditLog(
      'd0000000-0000-0000-0000-000000000001',
      'Administrador',
      'CREACION_USUARIO',
      'Usuarios & Permisos',
      newUser.id,
      `Nuevo usuario creado: ${newUser.full_name} (${newUser.email}) con rol ${newUser.role} en ${targetStore?.name || 'Matriz'}`
    );

    return { success: true, user: newUser };
  }

  public async updateProfileStore(
    userId: string,
    storeId: string,
    adminUser?: { id: string; name: string }
  ): Promise<boolean> {
    const target = this.data.profiles.find((p) => p.id === userId);
    if (!target) return false;
    this.ensureStoreResources(storeId);
    const store = this.getStoreById(storeId);
    target.store_id = storeId;
    target.store_name = store?.name || DEFAULT_STORE.name;
    this.data.profiles = [...this.data.profiles];

    if (isSupabaseConfigured && supabase) {
      if (store) {
        await this.upsertStoreToSupabase(store, this.storeSettings[storeId] || this.buildSettingsFromStore(store));
      }
      await this.execSupabase(
        'Supabase profile store_id update',
        supabase
          .from('profiles')
          .update({ store_id: storeId, updated_at: new Date().toISOString() })
          .eq('id', userId)
      );
    }

    this.addAuditLog(
      adminUser?.id || 'd0000000-0000-0000-0000-000000000001',
      adminUser?.name || 'Administrador',
      'ASIGNACION_ORGANIZACION_USUARIO',
      'Usuarios & Permisos',
      userId,
      `Usuario ${target.full_name} asignado a organización: ${store?.name || storeId}`
    );
    this.persist();
    return true;
  }

  public async updateProfileStatus(
    userId: string,
    isActive: boolean,
    adminUser?: { id: string; name: string }
  ): Promise<boolean> {
    const target = this.data.profiles.find((p) => p.id === userId);
    if (!target) return false;

    target.is_active = isActive;

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase
          .from('profiles')
          .update({ is_active: isActive, updated_at: new Date().toISOString() })
          .eq('id', userId);
      } catch (e) {
        console.warn('Error updating profile status in Supabase:', e);
      }
    }

    this.persist();

    this.addAuditLog(
      adminUser?.id || 'd0000000-0000-0000-0000-000000000001',
      adminUser?.name || 'Administrador',
      isActive ? 'ACTIVACION_USUARIO' : 'DESACTIVACION_USUARIO',
      'Usuarios & Permisos',
      userId,
      `Estado de cuenta de ${target.full_name} cambiado a ${isActive ? 'activo' : 'inactivo'}`
    );

    return true;
  }

  public async deleteProfile(
    userId: string,
    adminUser?: { id: string; name: string }
  ): Promise<boolean> {
    const target = this.data.profiles.find((p) => p.id === userId);
    if (!target) return false;

    const fallbackAdminId =
      adminUser?.id && adminUser.id !== userId && isValidUUID(adminUser.id)
        ? adminUser.id
        : this.data.profiles.find(
            (p) => p.id !== userId && p.role === 'administrador' && isValidUUID(p.id)
          )?.id ||
          this.data.profiles.find((p) => p.id !== userId && isValidUUID(p.id))?.id ||
          null;

    this.data.profiles = this.data.profiles.filter((p) => p.id !== userId);
    this.markProfileDeleted(userId);
    this.persist();

    const actorId =
      adminUser?.id && adminUser.id !== userId
        ? adminUser.id
        : fallbackAdminId || 'd0000000-0000-0000-0000-000000000001';

    this.addAuditLog(
      actorId,
      adminUser?.name || 'Administrador',
      'ELIMINACION_USUARIO',
      'Usuarios & Permisos',
      userId,
      `Usuario eliminado permanentemente: ${target.full_name} (${target.email})`
    );
    this.persist();

    if (isSupabaseConfigured && supabase) {
      const sb = supabase;
      void (async () => {
        await Promise.all([
          this.execSupabase('cleanup user_permissions', sb.from('user_permissions').delete().eq('user_id', userId)),
          this.execSupabase('cleanup notifications', sb.from('notifications').delete().eq('user_id', userId)),
          this.execSupabase('clear supplier_returns auth', sb.from('supplier_returns').update({ authorized_by: null }).eq('authorized_by', userId)),
          this.execSupabase('clear cash_sessions supervisor', sb.from('cash_sessions').update({ supervisor_id: null }).eq('supervisor_id', userId)),
          this.execSupabase('clear purchase_orders approver', sb.from('purchase_orders').update({ approved_by: null }).eq('approved_by', userId)),
        ]);

        if (fallbackAdminId) {
          await Promise.all([
            this.execSupabase('reassign supplier_visits', sb.from('supplier_visits').update({ receiver_user_id: fallbackAdminId }).eq('receiver_user_id', userId)),
            this.execSupabase('reassign supplier_incidents', sb.from('supplier_incidents').update({ reported_by: fallbackAdminId }).eq('reported_by', userId)),
            this.execSupabase('reassign supplier_returns', sb.from('supplier_returns').update({ created_by: fallbackAdminId }).eq('created_by', userId)),
            this.execSupabase('reassign supplier_exchanges', sb.from('supplier_exchanges').update({ processed_by: fallbackAdminId }).eq('processed_by', userId)),
            this.execSupabase('reassign supplier_replacements', sb.from('supplier_replacements').update({ responsible_user_id: fallbackAdminId }).eq('responsible_user_id', userId)),
            this.execSupabase('reassign inventory_movements', sb.from('inventory_movements').update({ user_id: fallbackAdminId }).eq('user_id', userId)),
            this.execSupabase('reassign cash_sessions', sb.from('cash_sessions').update({ user_id: fallbackAdminId }).eq('user_id', userId)),
            this.execSupabase('reassign sales', sb.from('sales').update({ seller_user_id: fallbackAdminId }).eq('seller_user_id', userId)),
            this.execSupabase('reassign purchase_orders', sb.from('purchase_orders').update({ created_by: fallbackAdminId }).eq('created_by', userId)),
            this.execSupabase('reassign internal_documents', sb.from('internal_documents').update({ issued_by: fallbackAdminId }).eq('issued_by', userId)),
            this.execSupabase('reassign audit_logs', sb.from('audit_logs').update({ user_id: fallbackAdminId }).eq('user_id', userId)),
          ]);
        }

        await this.execSupabase('Supabase profile delete notice', sb.from('profiles').delete().eq('id', userId));
      })();
    }

    return true;
  }

  // --- REGLAS DE AUDITORÍA (INMUTABLE EN SUPABASE) ---
  public addAuditLog(
    userId: string,
    userName: string,
    action: string,
    module: string,
    recordId?: string,
    reason?: string,
    prev?: any,
    next?: any
  ) {
    const log: AuditLog = {
      id: generateUUID(),
      store_id: this.activeStoreId,
      user_id: userId,
      user_name: userName,
      action,
      module,
      record_id: recordId,
      reason,
      previous_values: prev,
      new_values: next,
      ip_address: '127.0.0.1 (Supabase Cloud)',
      created_at: new Date().toISOString(),
    };
    this.data.auditLogs.unshift(log);

    if (isSupabaseConfigured && supabase) {
      void this.insertSupabaseTenantRow(
        'audit_logs',
        {
          id: log.id,
          user_id: userId && userId.length > 20 ? userId : null,
          user_name: userName,
          action,
          module,
          record_id: String(recordId || 'general'),
          reason: reason || action,
          previous_values: prev || null,
          new_values: next || null,
          ip_address: '127.0.0.1',
        },
        this.activeStoreId,
        log.id
      );
    }

    this.persist();
  }

  // --- PRODUCTOS Y KARDEX ATÓMICO EN SUPABASE ---
  public async createProduct(
    productData: Omit<Product, 'id' | 'created_at' | 'updated_at' | 'current_stock' | 'quarantine_stock' | 'reserved_stock'>,
    initialStock: number,
    userId: string,
    userName: string
  ): Promise<Product> {
    const id = generateUUID();
    const storeId = productData.store_id || this.activeStoreId;
    const newProduct: Product = {
      ...productData,
      id,
      store_id: storeId,
      current_stock: 0,
      reserved_stock: 0,
      quarantine_stock: 0,
      avg_cost: productData.cost_price,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (isSupabaseConfigured && supabase) {
      await this.insertSupabaseTenantRow(
        'products',
        {
          id: newProduct.id,
          internal_code: newProduct.internal_code,
          sku: newProduct.sku || null,
          barcode: newProduct.barcode || null,
          name: newProduct.name,
          description: newProduct.description || null,
          category_id: isValidUUID(newProduct.category_id) ? newProduct.category_id : null,
          brand: newProduct.brand || null,
          model_presentation: newProduct.model_presentation || null,
          unit_of_measure: newProduct.unit_of_measure,
          unit_purchase: newProduct.unit_purchase || 'unidad',
          unit_conversion_ratio: newProduct.unit_conversion_ratio || 1,
          cost_price: newProduct.cost_price,
          avg_cost: newProduct.avg_cost,
          sale_price: newProduct.sale_price,
          wholesale_price: newProduct.wholesale_price || 0,
          iva_rate: newProduct.iva_rate,
          min_stock: newProduct.min_stock,
          max_stock: newProduct.max_stock,
          current_stock: 0,
          reserved_stock: 0,
          quarantine_stock: 0,
          location: newProduct.location || null,
          main_supplier_id: isValidUUID(newProduct.main_supplier_id) ? newProduct.main_supplier_id : null,
          is_active: true,
        },
        storeId,
        newProduct.id
      );
    }

    this.data.products = [newProduct, ...this.data.products];

    if (initialStock > 0) {
      await this.executeKardexMovement({
        productId: id,
        movementType: 'inventario_inicial',
        quantityIn: initialStock,
        quantityOut: 0,
        unitCost: productData.cost_price,
        docType: 'creacion_producto',
        docNumber: newProduct.internal_code,
        userId,
        userName,
        reason: 'Ingreso de saldo inicial en creación de catálogo',
      });
    }

    this.addAuditLog(userId, userName, 'CREACION_PRODUCTO', 'Catálogo Productos', newProduct.internal_code, 'Nuevo producto registrado', null, newProduct);
    this.persist();
    return newProduct;
  }

  public async updateProduct(
    id: string,
    updates: Partial<Product>,
    userId: string,
    userName: string,
    auditReason: string
  ): Promise<Product> {
    const idx = this.data.products.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Producto no encontrado');

    const previous = { ...this.data.products[idx] };
    const updated = {
      ...this.data.products[idx],
      ...updates,
      updated_at: new Date().toISOString(),
    };

    updated.current_stock = previous.current_stock;
    updated.quarantine_stock = previous.quarantine_stock;

    if (isSupabaseConfigured && supabase) {
      await this.execSupabase(
        'Supabase product update error',
        supabase
          .from('products')
          .update({
            name: updated.name,
            internal_code: updated.internal_code,
            sku: updated.sku || null,
            barcode: updated.barcode || null,
            description: updated.description || null,
            brand: updated.brand || null,
            model_presentation: updated.model_presentation || null,
            unit_of_measure: updated.unit_of_measure,
            unit_purchase: updated.unit_purchase,
            unit_conversion_ratio: updated.unit_conversion_ratio,
            cost_price: updated.cost_price,
            sale_price: updated.sale_price,
            wholesale_price: updated.wholesale_price || 0,
            iva_rate: updated.iva_rate,
            min_stock: updated.min_stock,
            max_stock: updated.max_stock,
            location: updated.location || null,
            category_id: isValidUUID(updated.category_id) ? updated.category_id : null,
            main_supplier_id: isValidUUID(updated.main_supplier_id) ? updated.main_supplier_id : null,
            is_active: updated.is_active ?? true,
            updated_at: updated.updated_at,
          })
          .eq('id', id)
      );
    }

    this.data.products = this.data.products.map((p) => (p.id === id ? updated : p));
    this.addAuditLog(userId, userName, 'ACTUALIZACION_PRODUCTO', 'Catálogo Productos', updated.internal_code, auditReason, previous, updated);
    this.persist();
    return updated;
  }

  public async deleteProduct(id: string, userId: string = 'd0000000-0000-0000-0000-000000000001', userName: string = 'Sistema'): Promise<boolean> {
    const prod = this.data.products.find((p) => p.id === id);
    if (!prod) return false;

    this.data.products = this.data.products.filter((p) => p.id !== id);
    this.data.replacements = (this.data.replacements || []).filter((r) => r.product_id !== id);
    this.data.incidents = (this.data.incidents || []).filter((i) => i.product_id !== id);
    this.data.movements = (this.data.movements || []).filter((m) => m.product_id !== id);
    this.data.visitItems = (this.data.visitItems || []).filter((it) => it.product_id !== id);
    this.data.saleItems = (this.data.saleItems || []).filter((si) => si.product_id !== id);

    this.addAuditLog(userId, userName, 'ELIMINACION_PRODUCTO', 'Catálogo Productos', id, `Producto eliminado: ${prod.name} (${prod.internal_code})`);
    this.persist();

    if (isSupabaseConfigured && supabase) {
      const sb = supabase;
      void (async () => {
        await Promise.all([
          this.execSupabase('cleanup supplier_replacements', sb.from('supplier_replacements').delete().eq('product_id', id)),
          this.execSupabase('cleanup supplier_exchange_items orig', sb.from('supplier_exchange_items').delete().eq('original_product_id', id)),
          this.execSupabase('cleanup supplier_exchange_items repl', sb.from('supplier_exchange_items').delete().eq('replacement_product_id', id)),
          this.execSupabase('cleanup supplier_return_items', sb.from('supplier_return_items').delete().eq('product_id', id)),
          this.execSupabase('cleanup supplier_incidents', sb.from('supplier_incidents').delete().eq('product_id', id)),
          this.execSupabase('cleanup supplier_visit_items', sb.from('supplier_visit_items').delete().eq('product_id', id)),
          this.execSupabase('cleanup purchase_order_items', sb.from('purchase_order_items').delete().eq('product_id', id)),
          this.execSupabase('cleanup inventory_movements', sb.from('inventory_movements').delete().eq('product_id', id)),
          this.execSupabase('cleanup sale_items', sb.from('sale_items').delete().eq('product_id', id)),
          this.execSupabase('cleanup internal_doc_items', sb.from('internal_doc_items').delete().eq('product_id', id)),
          this.execSupabase('cleanup product_prices', sb.from('product_prices').delete().eq('product_id', id)),
          this.execSupabase('cleanup product_barcodes', sb.from('product_barcodes').delete().eq('product_id', id)),
          this.execSupabase('cleanup product_supplier_codes', sb.from('product_supplier_codes').delete().eq('product_id', id)),
        ]);
        await this.execSupabase('Supabase product delete notice', sb.from('products').delete().eq('id', id));
      })();
    }

    return true;
  }

  // --- KARDEX INMUTABLE Y COSTO PROMEDIO EN SUPABASE ---
  public async executeKardexMovement(params: {
    productId: string;
    movementType: import('../types/database').MovementType;
    quantityIn: number;
    quantityOut: number;
    unitCost: number;
    docType?: string;
    docId?: string;
    docNumber?: string;
    supplierId?: string;
    customerId?: string;
    userId: string;
    userName: string;
    reason: string;
    isReversal?: boolean;
    reversalOfId?: string;
  }): Promise<InventoryMovement> {
    const product = this.data.products.find((p) => p.id === params.productId);
    if (!product) throw new Error(`Producto ${params.productId} no encontrado`);

    const prevStock = Number(product.current_stock || 0);
    const prevAvgCost = Number(product.avg_cost || product.cost_price || 0);
    let newStock = prevStock;
    let newAvgCost = prevAvgCost;

    if (params.quantityIn > 0) {
      newStock = prevStock + params.quantityIn;
      if (['inventario_inicial', 'compra_recibida', 'reposicion'].includes(params.movementType) && params.unitCost > 0) {
        if (newStock > 0) {
          newAvgCost = Number((((prevStock * prevAvgCost) + (params.quantityIn * params.unitCost)) / newStock).toFixed(4));
        } else {
          newAvgCost = params.unitCost;
        }
      }
    } else if (params.quantityOut > 0) {
      if (!this.data.settings.allow_negative_stock && prevStock < params.quantityOut) {
        throw new Error(`Stock insuficiente para "${product.name}". Disponible: ${prevStock}, requerido: ${params.quantityOut}`);
      }
      newStock = prevStock - params.quantityOut;
    }

    product.current_stock = newStock;
    product.avg_cost = newAvgCost;
    product.updated_at = new Date().toISOString();

    const storeId = product.store_id || this.activeStoreId;
    const storeMovsCount = this.data.movements.filter((m) => this.belongsToStore(m, storeId)).length;
    const movementNumber = `MOV-${new Date().getFullYear()}-${String(storeMovsCount + 1).padStart(4, '0')}`;
    const movement: InventoryMovement = {
      id: generateUUID(),
      store_id: storeId,
      movement_number: movementNumber,
      product_id: product.id,
      product_name: product.name,
      movement_date: new Date().toISOString(),
      movement_type: params.movementType,
      quantity_in: params.quantityIn,
      quantity_out: params.quantityOut,
      previous_stock: prevStock,
      new_stock: newStock,
      unit_cost: params.unitCost || newAvgCost,
      total_cost: Number(((params.quantityIn + params.quantityOut) * (params.unitCost || newAvgCost)).toFixed(2)),
      doc_type: params.docType,
      doc_id: params.docId,
      doc_number: params.docNumber,
      supplier_id: params.supplierId,
      customer_id: params.customerId,
      user_id: params.userId,
      user_name: params.userName,
      reason: params.reason,
      is_reversal: Boolean(params.isReversal),
      reversal_of_id: params.reversalOfId,
      created_at: new Date().toISOString(),
    };

    if (isSupabaseConfigured && supabase) {
      await this.insertSupabaseTenantRow(
        'inventory_movements',
        {
          id: movement.id,
          movement_number: movement.movement_number,
          product_id: movement.product_id,
          product_name: movement.product_name,
          movement_type: movement.movement_type,
          quantity_in: movement.quantity_in,
          quantity_out: movement.quantity_out,
          previous_stock: movement.previous_stock,
          new_stock: movement.new_stock,
          unit_cost: movement.unit_cost,
          total_cost: movement.total_cost,
          doc_type: movement.doc_type || null,
          doc_id: movement.doc_id || null,
          doc_number: movement.doc_number || null,
          supplier_id: movement.supplier_id && movement.supplier_id.length > 20 ? movement.supplier_id : null,
          user_id: movement.user_id && movement.user_id.length > 20 ? movement.user_id : null,
          user_name: movement.user_name || null,
          reason: movement.reason,
          is_reversal: movement.is_reversal,
        },
        storeId,
        movement.id
      );

      await this.execSupabase(
        'Supabase product stock update',
        supabase.from('products').update({
          current_stock: newStock,
          avg_cost: newAvgCost,
          updated_at: new Date().toISOString(),
        }).eq('id', product.id)
      );
    }

    product.current_stock = newStock;
    product.avg_cost = newAvgCost;
    this.data.movements = [movement, ...this.data.movements];
    this.data.products = [...this.data.products];

    if (newStock <= product.min_stock) {
      this.triggerLowStockNotification(product);
    }

    this.persist();
    return movement;
  }


  private triggerLowStockNotification(product: Product) {
    const storeId = product.store_id || this.activeStoreId;
    const existing = this.data.notifications.find(
      (n) => this.belongsToStore(n, storeId) && n.title.includes('Stock') && n.message.includes(product.name) && !n.is_read
    );
    if (!existing) {
      this.data.notifications.unshift({
        id: generateUUID(),
        store_id: storeId,
        title: `Alerta: Stock Bajo en ${product.name}`,
        message: `El producto "${product.name}" tiene ${product.current_stock} ${product.unit_of_measure} (mínimo: ${product.min_stock}).`,
        type: 'warning',
        link_url: '/productos',
        is_read: false,
        created_at: new Date().toISOString(),
      });
    }
  }

  private async syncVisitToSupabase(visit: SupplierVisit, userName: string, mode: 'insert' | 'update'): Promise<boolean> {
    if (!isSupabaseConfigured || !supabase) return false;
    const sb = supabase;
    const receiverId = this.resolveValidProfileId(visit.receiver_user_id);
    const encodedNotes = encodeVisitNotesWithMeta(visit.notes, visit);
    const visitStoreId = visit.store_id || this.getActiveStoreId();

    const modernPayload: Record<string, any> = {
      store_id: visitStoreId,
      visit_number: visit.visit_number,
      supplier_id: visit.supplier_id,
      sales_rep_name: visit.sales_rep_name,
      check_in_time: visit.check_in_time,
      check_out_time: visit.check_out_time || null,
      receiver_user_id: receiverId,
      reason: visit.reason,
      invoice_or_doc_ref: visit.invoice_or_doc_ref || null,
      invoice_amount: Number(visit.invoice_amount || 0),
      payment_amount: Number(visit.payment_amount || 0),
      payment_method: visit.payment_method || 'pendiente',
      payment_status: visit.payment_status || computeVisitPaymentStatus(visit.invoice_amount, visit.payment_amount),
      payment_reference: visit.payment_reference || null,
      paid_at: visit.paid_at || null,
      next_visit_date: visit.next_visit_date || null,
      next_visit_notes: visit.next_visit_notes || null,
      status: visit.status,
      notes: visit.notes || null,
      has_incidents: Boolean(visit.has_incidents),
      has_replacements_pending: Boolean(visit.has_replacements_pending),
      acta_generated_at: visit.acta_generated_at || null,
      updated_at: visit.updated_at,
    };

    const legacyInitialPayload: Record<string, any> = {
      store_id: visitStoreId,
      visit_number: visit.visit_number,
      supplier_id: visit.supplier_id,
      sales_rep_name: visit.sales_rep_name,
      check_in_time: visit.check_in_time,
      check_out_time: visit.check_out_time || null,
      receiver_user_id: receiverId,
      reason: visit.reason,
      invoice_or_doc_ref: visit.invoice_or_doc_ref || null,
      status: visit.status,
      notes: encodedNotes,
      has_incidents: Boolean(visit.has_incidents),
      has_replacements_pending: Boolean(visit.has_replacements_pending),
      acta_generated_at: visit.acta_generated_at || null,
      updated_at: visit.updated_at,
    };

    const legacySetupPayload: Record<string, any> = {
      store_id: visitStoreId,
      visit_number: visit.visit_number,
      supplier_id: visit.supplier_id,
      sales_rep_name: visit.sales_rep_name,
      check_in_time: visit.check_in_time,
      check_out_time: visit.check_out_time || null,
      received_by_user_id: receiverId,
      received_by_name: userName || 'Personal',
      reason: visit.reason,
      invoice_number: visit.invoice_or_doc_ref || null,
      status: visit.status,
      notes: encodedNotes,
      updated_at: visit.updated_at,
    };

    const payloads = [modernPayload, legacyInitialPayload, legacySetupPayload];

    for (const payload of payloads) {
      const fullPayload = mode === 'insert' ? { id: visit.id, ...payload } : payload;
      const op =
        mode === 'insert'
          ? sb.from('supplier_visits').insert(fullPayload)
          : sb.from('supplier_visits').update(fullPayload).eq('id', visit.id);

      const res = await this.execSupabaseResult(`Supabase visit ${mode}`, op);
      if (res.ok) {
        this.clearPendingSync(visit.id);
        return true;
      }

      if (res.error?.code === '23503') {
        // Error de clave foránea en usuario receptor: reintentar con fallback admin o null
        const retryPayload = { ...fullPayload };
        if ('receiver_user_id' in retryPayload) {
          retryPayload.receiver_user_id = 'd0000000-0000-0000-0000-000000000001';
        }
        if ('received_by_user_id' in retryPayload) {
          retryPayload.received_by_user_id = null;
        }
        const retryOp =
          mode === 'insert'
            ? sb.from('supplier_visits').insert(retryPayload)
            : sb.from('supplier_visits').update(retryPayload).eq('id', visit.id);
        const retryRes = await this.execSupabaseResult(`Supabase visit ${mode} FK retry`, retryOp);
        if (retryRes.ok) {
          this.clearPendingSync(visit.id);
          return true;
        }
        if (!isColumnMissingError(retryRes.error)) {
          return false;
        }
      } else if (res.error?.code === '23505' && mode === 'insert') {
        // Número de visita duplicado en nube: regenerar sufijo único y reintentar
        const uniqueSuffix = String(Date.now()).slice(-4);
        visit.visit_number = `VIS-${new Date().getFullYear()}-${uniqueSuffix}`;
        const retryPayload = { ...fullPayload, visit_number: visit.visit_number };
        const retryRes = await this.execSupabaseResult(
          'Supabase visit insert unique retry',
          sb.from('supplier_visits').insert(retryPayload)
        );
        if (retryRes.ok) {
          this.clearPendingSync(visit.id);
          this.persist();
          return true;
        }
        return false;
      } else if (!isColumnMissingError(res.error)) {
        // Error de red, timeout o RLS: conservar en pendingSyncIds para no perder datos locales
        return false;
      }
    }

    return false;
  }

  private async syncIncidentToSupabase(incident: SupplierIncident): Promise<boolean> {
    if (!isSupabaseConfigured || !supabase) return false;
    const sb = supabase;
    const reporterId = this.resolveValidProfileId(incident.reported_by);
    const visitRef = isValidUUID(incident.visit_id) ? incident.visit_id : null;
    const incStoreId = incident.store_id || this.getActiveStoreId();

    const payloads = [
      {
        id: incident.id,
        store_id: incStoreId,
        incident_number: incident.incident_number,
        visit_id: visitRef,
        supplier_id: incident.supplier_id,
        product_id: incident.product_id,
        affected_qty: incident.affected_qty,
        lot_number: incident.lot_number || null,
        reported_by: reporterId,
        damage_reason: incident.damage_reason,
        estimated_value: incident.estimated_value,
        physical_location: incident.physical_location,
        status: incident.status,
      },
      {
        id: incident.id,
        store_id: incStoreId,
        visit_id: visitRef,
        supplier_id: incident.supplier_id,
        product_id: incident.product_id,
        product_name: incident.product_name || 'Producto',
        affected_qty: incident.affected_qty,
        reported_by_user_id: reporterId,
        batch_number: incident.lot_number || null,
        reason: incident.damage_reason.slice(0, 95),
        description: incident.damage_reason,
        estimated_loss: incident.estimated_value,
        physical_location: incident.physical_location,
        status: incident.status,
      },
    ];

    for (const payload of payloads) {
      const res = await this.execSupabaseResult(
        'Supabase incident insert',
        sb.from('supplier_incidents').insert(payload)
      );
      if (res.ok) {
        this.clearPendingSync(incident.id);
        return true;
      }
      if (!isColumnMissingError(res.error)) return false;
    }
    return false;
  }

  private async syncReplacementToSupabase(replacement: SupplierReplacement): Promise<boolean> {
    if (!isSupabaseConfigured || !supabase) return false;
    const sb = supabase;
    const respId = this.resolveValidProfileId(replacement.responsible_user_id);
    const visitRef = isValidUUID(replacement.origin_visit_id) ? replacement.origin_visit_id : null;
    const incRef = isValidUUID(replacement.origin_incident_id) ? replacement.origin_incident_id : null;
    const repStoreId = replacement.store_id || this.getActiveStoreId();
    const notesWithVisitTag = visitRef
      ? `${replacement.notes ? replacement.notes + ' ' : ''}[VISIT:${visitRef}]`
      : replacement.notes || null;

    const payloads = [
      {
        id: replacement.id,
        store_id: repStoreId,
        replacement_number: replacement.replacement_number,
        origin_visit_id: visitRef,
        origin_incident_id: incRef,
        supplier_id: replacement.supplier_id,
        product_id: replacement.product_id,
        affected_qty: replacement.affected_qty,
        agreed_qty: replacement.agreed_qty,
        delivered_qty: replacement.delivered_qty,
        commitment_date: replacement.commitment_date,
        expected_delivery_date: replacement.expected_delivery_date,
        status: replacement.status,
        responsible_user_id: respId,
        notes: replacement.notes || null,
      },
      {
        id: replacement.id,
        store_id: repStoreId,
        replacement_number: replacement.replacement_number,
        origin_incident_id: incRef,
        supplier_id: replacement.supplier_id,
        product_id: replacement.product_id,
        product_name: replacement.product_name || 'Producto',
        affected_qty: replacement.affected_qty,
        agreed_qty: replacement.agreed_qty,
        delivered_qty: replacement.delivered_qty,
        commitment_date: replacement.commitment_date,
        expected_delivery_date: replacement.expected_delivery_date,
        status: replacement.status,
        responsible_user_id: respId,
        notes: notesWithVisitTag,
      },
    ];

    for (const payload of payloads) {
      const res = await this.execSupabaseResult(
        'Supabase replacement insert',
        sb.from('supplier_replacements').insert(payload)
      );
      if (res.ok) {
        this.clearPendingSync(replacement.id);
        return true;
      }
      if (!isColumnMissingError(res.error)) return false;
    }
    return false;
  }

  // --- VISITAS DE PROVEEDORES (EXPEDIENTE DIGITAL) EN SUPABASE ---
  public async createSupplierVisit(
    visitData: {
      supplier_id: string;
      sales_rep_name: string;
      reason: string;
      invoice_or_doc_ref?: string;
      invoice_amount?: number;
      payment_amount?: number;
      payment_method?: SupplierPaymentMethod;
      payment_status?: SupplierPaymentStatus;
      payment_reference?: string;
      next_visit_date?: string;
      next_visit_notes?: string;
      notes?: string;
      register_cash_outflow?: boolean;
      damaged_items?: Array<{
        product_id: string;
        affected_qty: number;
        damage_reason: string;
        lot_number?: string;
        schedule_replacement?: boolean;
        expected_delivery_date?: string;
        replacement_notes?: string;
      }>;
    },
    userId: string,
    userName: string
  ): Promise<SupplierVisit> {
    if (!visitData.supplier_id) {
      throw new Error('Debe seleccionar una empresa proveedora.');
    }
    if (!visitData.sales_rep_name?.trim()) {
      throw new Error('Debe ingresar el nombre del vendedor o transportista.');
    }

    const nowIso = new Date().toISOString();
    const visitNumber = this.getNextSequenceNumber(
      'VIS',
      this.data.visits.filter((v) => this.belongsToActiveStore(v)).map((v) => v.visit_number)
    );
    const invoiceAmount = Math.max(0, Number(visitData.invoice_amount || 0));
    const paymentAmount = Math.max(0, Number(visitData.payment_amount || 0));
    const paymentMethod: SupplierPaymentMethod =
      visitData.payment_method || (paymentAmount > 0 ? 'efectivo' : 'pendiente');
    const paymentStatus = computeVisitPaymentStatus(
      invoiceAmount,
      paymentAmount,
      visitData.payment_status
    );

    const newVisit: SupplierVisit = {
      id: generateUUID(),
      store_id: this.activeStoreId,
      visit_number: visitNumber,
      supplier_id: visitData.supplier_id,
      sales_rep_name: visitData.sales_rep_name.trim(),
      check_in_time: nowIso,
      receiver_user_id: userId,
      reason: (visitData.reason || 'Entrega regular de mercadería').trim(),
      invoice_or_doc_ref: visitData.invoice_or_doc_ref?.trim() || undefined,
      invoice_amount: invoiceAmount,
      payment_amount: paymentAmount,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      payment_reference: visitData.payment_reference?.trim() || undefined,
      paid_at: paymentAmount > 0 ? nowIso : undefined,
      next_visit_date: visitData.next_visit_date?.trim() || undefined,
      next_visit_notes: visitData.next_visit_notes?.trim() || undefined,
      status: 'en_curso',
      notes: visitData.notes?.trim() || undefined,
      has_incidents: false,
      has_replacements_pending: false,
      created_at: nowIso,
      updated_at: nowIso,
    };

    // Guardado optimista inmediato en estado local y localStorage para evitar pérdida de datos
    this.data.visits = [newVisit, ...this.data.visits];
    this.markPendingSync(newVisit.id);
    this.persist();

    // Sincronizar en Supabase (con fallback automático entre esquemas SQL)
    await this.syncVisitToSupabase(newVisit, userName, 'insert');

    // Registrar egreso opcional en turno de caja abierto si se pagó en efectivo
    if (visitData.register_cash_outflow && paymentAmount > 0 && paymentMethod === 'efectivo') {
      const openSession = this.data.cashSessions.find((s) => s.status === 'abierta' && this.belongsToActiveStore(s));
      const supplier = this.data.suppliers.find((s) => s.id === newVisit.supplier_id);
      if (openSession && openSession.expected_cash >= paymentAmount) {
        try {
          this.registerCashMovement(
            openSession.id,
            'egreso',
            paymentAmount,
            `Pago factura proveedor ${supplier?.trade_name || supplier?.business_name || ''} (${newVisit.invoice_or_doc_ref || newVisit.visit_number})`,
            userId,
            userName
          );
        } catch (err) {
          console.warn('Aviso al registrar egreso de caja por pago a proveedor:', err);
        }
      }
    }

    // Procesar productos en mal estado / reposición registrados desde la llegada
    if (Array.isArray(visitData.damaged_items) && visitData.damaged_items.length > 0) {
      for (const dmg of visitData.damaged_items) {
        if (!dmg.product_id || !(dmg.affected_qty > 0)) continue;
        const prod = this.data.products.find((p) => p.id === dmg.product_id);
        const estimatedValue = Number((dmg.affected_qty * (prod?.cost_price || 0)).toFixed(2));
        this.reportSupplierIncident(
          {
            visit_id: newVisit.id,
            supplier_id: newVisit.supplier_id,
            product_id: dmg.product_id,
            affected_qty: dmg.affected_qty,
            lot_number: dmg.lot_number,
            damage_reason: dmg.damage_reason || 'Producto en mal estado',
            estimated_value: estimatedValue,
            schedule_replacement: dmg.schedule_replacement ?? true,
            expected_delivery_date: dmg.expected_delivery_date || newVisit.next_visit_date,
            replacement_notes: dmg.replacement_notes,
          },
          userId,
          userName
        );
      }
    }

    const paymentSummary =
      paymentAmount > 0
        ? ` • Pago factura: $${paymentAmount.toFixed(2)} (${paymentMethod})`
        : '';
    const nextVisitSummary = newVisit.next_visit_date
      ? ` • Próxima visita: ${newVisit.next_visit_date}`
      : '';

    this.addAuditLog(
      userId,
      userName,
      'REGISTRO_LLEGADA_VISITA',
      'Visitas Proveedores',
      newVisit.visit_number,
      `Llegada de proveedor: ${newVisit.sales_rep_name}${paymentSummary}${nextVisitSummary}`,
      null,
      newVisit
    );
    this.persist();
    return this.data.visits.find((v) => v.id === newVisit.id) || newVisit;
  }

  public async updateSupplierVisit(
    visitId: string,
    updates: {
      sales_rep_name?: string;
      reason?: string;
      invoice_or_doc_ref?: string;
      invoice_amount?: number;
      payment_amount?: number;
      payment_method?: SupplierPaymentMethod;
      payment_status?: SupplierPaymentStatus;
      payment_reference?: string;
      next_visit_date?: string;
      next_visit_notes?: string;
      notes?: string;
      register_cash_outflow?: boolean;
    },
    userId: string,
    userName: string
  ): Promise<SupplierVisit> {
    const idx = this.data.visits.findIndex((v) => v.id === visitId);
    if (idx === -1) throw new Error('Visita de proveedor no encontrada');

    const prev = { ...this.data.visits[idx] };
    const prevPaid = Number(prev.payment_amount || 0);
    const invoiceAmount =
      updates.invoice_amount !== undefined
        ? Math.max(0, Number(updates.invoice_amount || 0))
        : Number(prev.invoice_amount || 0);
    const paymentAmount =
      updates.payment_amount !== undefined
        ? Math.max(0, Number(updates.payment_amount || 0))
        : prevPaid;
    const paymentMethod =
      updates.payment_method !== undefined
        ? updates.payment_method
        : prev.payment_method || (paymentAmount > 0 ? 'efectivo' : 'pendiente');
    const paymentStatus = computeVisitPaymentStatus(
      invoiceAmount,
      paymentAmount,
      updates.payment_status
    );
    const nowIso = new Date().toISOString();

    const updated: SupplierVisit = {
      ...prev,
      sales_rep_name: updates.sales_rep_name !== undefined ? updates.sales_rep_name.trim() || prev.sales_rep_name : prev.sales_rep_name,
      reason: updates.reason !== undefined ? updates.reason.trim() || prev.reason : prev.reason,
      invoice_or_doc_ref: updates.invoice_or_doc_ref !== undefined ? (updates.invoice_or_doc_ref.trim() || undefined) : prev.invoice_or_doc_ref,
      invoice_amount: invoiceAmount,
      payment_amount: paymentAmount,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      payment_reference: updates.payment_reference !== undefined ? (updates.payment_reference.trim() || undefined) : prev.payment_reference,
      paid_at: paymentAmount > 0 ? (prev.paid_at || nowIso) : undefined,
      next_visit_date: updates.next_visit_date !== undefined ? (updates.next_visit_date.trim() || undefined) : prev.next_visit_date,
      next_visit_notes: updates.next_visit_notes !== undefined ? (updates.next_visit_notes.trim() || undefined) : prev.next_visit_notes,
      notes: updates.notes !== undefined ? (updates.notes.trim() || undefined) : prev.notes,
      updated_at: nowIso,
    };

    this.data.visits = this.data.visits.map((v) => (v.id === visitId ? updated : v));
    this.markPendingSync(updated.id);
    this.persist();

    await this.syncVisitToSupabase(updated, userName, 'update');

    const addedCashPayment = paymentAmount - prevPaid;
    if (updates.register_cash_outflow && addedCashPayment > 0 && paymentMethod === 'efectivo') {
      const openSession = this.data.cashSessions.find((s) => s.status === 'abierta');
      const supplier = this.data.suppliers.find((s) => s.id === updated.supplier_id);
      if (openSession && openSession.expected_cash >= addedCashPayment) {
        try {
          this.registerCashMovement(
            openSession.id,
            'egreso',
            addedCashPayment,
            `Pago factura proveedor ${supplier?.trade_name || supplier?.business_name || ''} (${updated.invoice_or_doc_ref || updated.visit_number})`,
            userId,
            userName
          );
        } catch (err) {
          console.warn('Aviso al registrar egreso de caja por pago a proveedor:', err);
        }
      }
    }

    this.addAuditLog(
      userId,
      userName,
      'ACTUALIZACION_VISITA_PROVEEDOR',
      'Visitas Proveedores',
      updated.visit_number,
      `Actualización expediente: Pago $${paymentAmount.toFixed(2)} (${paymentStatus})${updated.next_visit_date ? ` • Próx. visita ${updated.next_visit_date}` : ''}`,
      prev,
      updated
    );
    this.persist();
    return updated;
  }

  public async addVisitReceiptItem(
    visitId: string,
    itemData: {
      productId: string;
      declaredQty: number;
      receivedQty: number;
      acceptedQty: number;
      rejectedQty: number;
      unitCost: number;
      lotNumber?: string;
      expirationDate?: string;
      status: import('../types/database').VisitItemStatus;
      differenceReason?: string;
      isNewProduct?: boolean;
      notes?: string;
    },
    userId: string,
    userName: string
  ): Promise<SupplierVisitItem> {
    const visit = this.data.visits.find((v) => v.id === visitId);
    if (!visit) throw new Error('Visita no encontrada');
    const product = this.data.products.find((p) => p.id === itemData.productId);
    if (!product) throw new Error('Producto no encontrado');

    const newItem: SupplierVisitItem = {
      id: generateUUID(),
      store_id: visit.store_id || this.activeStoreId,
      visit_id: visitId,
      product_id: itemData.productId,
      product_name: product.name,
      declared_qty: itemData.declaredQty,
      received_qty: itemData.receivedQty,
      accepted_qty: itemData.acceptedQty,
      rejected_qty: itemData.rejectedQty,
      unit: product.unit_of_measure,
      unit_cost: itemData.unitCost,
      lot_number: itemData.lotNumber,
      expiration_date: itemData.expirationDate,
      status: itemData.status,
      difference_reason: itemData.differenceReason,
      is_new_product: Boolean(itemData.isNewProduct),
      notes: itemData.notes,
      created_at: new Date().toISOString(),
    };

    this.data.visitItems = [newItem, ...this.data.visitItems];
    this.markPendingSync(newItem.id);
    this.persist();

    if (isSupabaseConfigured && supabase) {
      const sb = supabase;
      const itemStoreId = newItem.store_id || this.getActiveStoreId();
      const payloads = [
        {
          id: newItem.id,
          store_id: itemStoreId,
          visit_id: newItem.visit_id,
          product_id: newItem.product_id,
          declared_qty: newItem.declared_qty,
          received_qty: newItem.received_qty,
          accepted_qty: newItem.accepted_qty,
          rejected_qty: newItem.rejected_qty,
          unit: newItem.unit || 'unidad',
          unit_cost: newItem.unit_cost,
          lot_number: newItem.lot_number || null,
          expiration_date: newItem.expiration_date || null,
          status: newItem.status,
          difference_reason: newItem.difference_reason || null,
          is_new_product: Boolean(newItem.is_new_product),
          notes: newItem.notes || null,
        },
        {
          id: newItem.id,
          store_id: itemStoreId,
          visit_id: newItem.visit_id,
          product_id: newItem.product_id,
          product_name: newItem.product_name || product.name,
          declared_qty: newItem.declared_qty,
          physical_qty: newItem.received_qty,
          accepted_qty: newItem.accepted_qty,
          rejected_qty: newItem.rejected_qty,
          unit_cost: newItem.unit_cost,
          batch_number: newItem.lot_number || null,
          expiration_date: newItem.expiration_date || null,
          status: newItem.status,
          difference_reason: newItem.difference_reason || null,
          notes: newItem.notes || null,
        },
      ];
      for (const payload of payloads) {
        const res = await this.execSupabaseResult(
          'Supabase visit item insert',
          sb.from('supplier_visit_items').insert(payload)
        );
        if (res.ok) {
          this.clearPendingSync(newItem.id);
          break;
        }
        if (!isColumnMissingError(res.error)) break;
      }
    }

    if (itemData.acceptedQty > 0) {
      await this.executeKardexMovement({
        productId: product.id,
        movementType: 'compra_recibida',
        quantityIn: itemData.acceptedQty,
        quantityOut: 0,
        unitCost: itemData.unitCost,
        docType: 'visita_proveedor',
        docId: visit.id,
        docNumber: visit.visit_number,
        supplierId: visit.supplier_id,
        userId,
        userName,
        reason: `Recepción de mercadería en ${visit.visit_number} (${itemData.acceptedQty} ${product.unit_of_measure} aceptadas)`,
      });
    }

    if (itemData.rejectedQty > 0 && itemData.status === 'dañado') {
      product.quarantine_stock = (product.quarantine_stock || 0) + itemData.rejectedQty;
      this.data.products = [...this.data.products];
      visit.has_incidents = true;

      if (isSupabaseConfigured && supabase) {
        void this.execSupabase(
          'Supabase quarantine stock update',
          supabase.from('products').update({ quarantine_stock: product.quarantine_stock }).eq('id', product.id)
        );
      }

      this.reportSupplierIncident({
        visit_id: visit.id,
        supplier_id: visit.supplier_id,
        product_id: product.id,
        affected_qty: itemData.rejectedQty,
        damage_reason: itemData.differenceReason || 'Producto recibido con daño físico de fábrica',
        estimated_value: Number((itemData.rejectedQty * itemData.unitCost).toFixed(2)),
        lot_number: itemData.lotNumber,
        skip_quarantine_increment: true,
      }, userId, userName);
    }

    visit.status = visit.has_incidents ? 'con_incidencias' : 'en_recepcion';
    visit.updated_at = new Date().toISOString();
    this.markPendingSync(visit.id);
    await this.syncVisitToSupabase(visit, userName, 'update');

    this.addAuditLog(userId, userName, 'RECEPCION_LINEA_MERCADERIA', 'Visitas Proveedores', visit.visit_number, `Línea recibida: ${product.name}`, null, newItem);
    this.persist();
    return newItem;
  }

  public async createProductFromVisit(
    visitId: string,
    productData: {
      internal_code: string;
      barcode?: string;
      name: string;
      category_id?: string;
      brand?: string;
      unit_of_measure: string;
      cost_price: number;
      sale_price: number;
      iva_rate: number;
    },
    receiptData: {
      declaredQty: number;
      acceptedQty: number;
      rejectedQty: number;
      lotNumber?: string;
      expirationDate?: string;
      notes?: string;
    },
    userId: string,
    userName: string
  ): Promise<Product> {
    const visit = this.data.visits.find((v) => v.id === visitId);
    if (!visit) throw new Error('Visita no encontrada');

    const product = await this.createProduct({
      ...productData,
      main_supplier_id: visit.supplier_id,
      unit_purchase: productData.unit_of_measure,
      unit_conversion_ratio: 1,
      avg_cost: productData.cost_price,
      min_stock: 5,
      max_stock: 100,
      is_active: true,
    }, 0, userId, userName);

    await this.addVisitReceiptItem(visitId, {
      productId: product.id,
      declaredQty: receiptData.declaredQty,
      receivedQty: receiptData.declaredQty,
      acceptedQty: receiptData.acceptedQty,
      rejectedQty: receiptData.rejectedQty,
      unitCost: productData.cost_price,
      lotNumber: receiptData.lotNumber,
      expirationDate: receiptData.expirationDate,
      status: receiptData.rejectedQty > 0 ? 'dañado' : 'recibido_conforme',
      isNewProduct: true,
      notes: receiptData.notes || 'Producto nuevo incorporado desde la visita',
    }, userId, userName);

    return product;
  }


  public reportSupplierIncident(
    params: {
      visit_id?: string;
      supplier_id: string;
      product_id: string;
      affected_qty: number;
      lot_number?: string;
      damage_reason: string;
      estimated_value: number;
      schedule_replacement?: boolean;
      expected_delivery_date?: string;
      replacement_notes?: string;
      skip_quarantine_increment?: boolean;
    },
    userId: string,
    userName: string
  ): SupplierIncident {
    const product = this.data.products.find((p) => p.id === params.product_id);
    const incidentNumber = this.getNextSequenceNumber(
      'INC',
      this.data.incidents.map((i) => i.incident_number)
    );

    const incident: SupplierIncident = {
      id: generateUUID(),
      store_id: this.activeStoreId,
      incident_number: incidentNumber,
      visit_id: params.visit_id,
      supplier_id: params.supplier_id,
      product_id: params.product_id,
      product_name: product?.name || 'Producto',
      affected_qty: params.affected_qty,
      lot_number: params.lot_number,
      reported_by: userId,
      reported_at: new Date().toISOString(),
      damage_reason: params.damage_reason,
      photo_urls: [],
      estimated_value: params.estimated_value,
      physical_location: 'Área de Devoluciones / Cuarentena',
      status: params.schedule_replacement ? 'pendiente_reposicion' : 'reportado',
      created_at: new Date().toISOString(),
    };

    this.data.incidents = [incident, ...this.data.incidents];
    this.markPendingSync(incident.id);

    // Actualizar stock en cuarentena cuando se reporta directamente como producto en mal estado
    if (product && !params.skip_quarantine_increment && params.affected_qty > 0) {
      product.quarantine_stock = (product.quarantine_stock || 0) + params.affected_qty;
      this.data.products = [...this.data.products];
      if (isSupabaseConfigured && supabase) {
        void this.execSupabase(
          'Supabase quarantine stock update',
          supabase.from('products').update({ quarantine_stock: product.quarantine_stock }).eq('id', product.id)
        );
      }
    }

    // Marcar la visita con incidencias
    if (params.visit_id) {
      const visit = this.data.visits.find((v) => v.id === params.visit_id);
      if (visit) {
        visit.has_incidents = true;
        if (visit.status === 'en_curso' || visit.status === 'en_recepcion') {
          visit.status = 'con_incidencias';
        }
        visit.updated_at = new Date().toISOString();
        this.markPendingSync(visit.id);
        void this.syncVisitToSupabase(visit, userName, 'update');
      }
    }

    void this.syncIncidentToSupabase(incident);

    // Si el usuario solicitó agendar reposición automática para este producto en mal estado
    if (params.schedule_replacement) {
      const defaultDate = (() => {
        const d = new Date();
        d.setDate(d.getDate() + 7);
        return d.toISOString().split('T')[0];
      })();
      this.createSupplierReplacement(
        {
          originVisitId: params.visit_id,
          originIncidentId: incident.id,
          supplierId: params.supplier_id,
          productId: params.product_id,
          affectedQty: params.affected_qty,
          agreedQty: params.affected_qty,
          expectedDeliveryDate: params.expected_delivery_date || defaultDate,
          notes: params.replacement_notes || `Reposición por mal estado: ${params.damage_reason}`,
        },
        userId,
        userName
      );
    }

    this.data.notifications.unshift({
      id: generateUUID(),
      store_id: this.activeStoreId,
      title: `Incidencia Registrada: ${incidentNumber}`,
      message: `Se reportaron ${params.affected_qty} unidades en mal estado de "${product?.name || 'Producto'}".${params.schedule_replacement ? ' Reposición agendada.' : ' Requiere seguimiento con proveedor.'}`,
      type: 'danger',
      link_url: '/visitas',
      is_read: false,
      created_at: new Date().toISOString(),
    });

    this.addAuditLog(userId, userName, 'REPORTE_INCIDENCIA_DAÑO', 'Visitas Proveedores', incidentNumber, params.damage_reason, null, incident);
    this.persist();
    return incident;
  }

  public registerSupplierReturn(
    params: {
      supplierId: string;
      visitId?: string;
      items: { productId: string; quantity: number; reason: string; incidentId?: string }[];
      carrierOrRepName?: string;
      documentRef?: string;
      notes?: string;
      confirmPhysicalExit: boolean;
    },
    userId: string,
    userName: string
  ): SupplierReturn {
    const returnNumber = this.getNextSequenceNumber(
      'DEV',
      this.data.returns.map((r) => r.return_number)
    );
    const returnId = generateUUID();

    const returnRecord: SupplierReturn = {
      id: returnId,
      store_id: this.activeStoreId,
      return_number: returnNumber,
      visit_id: params.visitId,
      supplier_id: params.supplierId,
      created_by: userId,
      status: params.confirmPhysicalExit ? 'retirado_confirmado' : 'producto_segregado',
      authorized_by: userId,
      physical_departure_at: params.confirmPhysicalExit ? new Date().toISOString() : undefined,
      carrier_or_rep_name: params.carrierOrRepName,
      document_ref: params.documentRef,
      notes: params.notes,
      created_at: new Date().toISOString(),
      items: params.items.map((i) => {
        const prod = this.data.products.find((p) => p.id === i.productId);
        return {
          id: generateUUID(),
          return_id: returnId,
          product_id: i.productId,
          product_name: prod?.name,
          incident_id: i.incidentId,
          quantity: i.quantity,
          reason: i.reason,
          unit_cost: prod?.cost_price || 0,
          created_at: new Date().toISOString(),
        };
      }),
    };

    this.data.returns = [returnRecord, ...this.data.returns];
    this.markPendingSync(returnRecord.id);

    if (isSupabaseConfigured && supabase) {
      const sb = supabase;
      const actorId = this.resolveValidProfileId(userId);
      const firstItem = returnRecord.items[0];
      const retStoreId = returnRecord.store_id || this.getActiveStoreId();
      void (async () => {
        const res = await this.execSupabaseResult(
          'Supabase return insert',
          sb.from('supplier_returns').insert({
            id: returnRecord.id,
            store_id: retStoreId,
            return_number: returnRecord.return_number,
            visit_id: isValidUUID(returnRecord.visit_id) ? returnRecord.visit_id : null,
            supplier_id: returnRecord.supplier_id,
            created_by: actorId,
            status: returnRecord.status,
            authorized_by: actorId,
            carrier_or_rep_name: returnRecord.carrier_or_rep_name || null,
            document_ref: returnRecord.document_ref || null,
            notes: returnRecord.notes || null,
          })
        );
        if (res.ok) {
          this.clearPendingSync(returnRecord.id);
        } else if (isColumnMissingError(res.error) && firstItem) {
          const fallbackRes = await this.execSupabaseResult(
            'Supabase return insert fallback',
            sb.from('supplier_returns').insert({
              id: returnRecord.id,
              store_id: retStoreId,
              return_number: returnRecord.return_number,
              visit_id: isValidUUID(returnRecord.visit_id) ? returnRecord.visit_id : null,
              supplier_id: returnRecord.supplier_id,
              product_id: firstItem.product_id,
              product_name: firstItem.product_name || 'Producto',
              quantity: firstItem.quantity,
              reason: firstItem.reason.slice(0, 95),
              responsible_user_id: actorId,
              status: returnRecord.status,
              notes: returnRecord.notes || null,
            })
          );
          if (fallbackRes.ok) this.clearPendingSync(returnRecord.id);
        }
      })();
    }

    if (params.confirmPhysicalExit) {
      params.items.forEach((item) => {
        const prod = this.data.products.find((p) => p.id === item.productId);
        if (prod) {
          if (prod.quarantine_stock >= item.quantity) {
            prod.quarantine_stock -= item.quantity;
            if (isSupabaseConfigured && supabase) {
              void this.execSupabase(
                'Supabase quarantine decrement',
                supabase.from('products').update({ quarantine_stock: prod.quarantine_stock }).eq('id', prod.id)
              );
            }
          } else {
            this.executeKardexMovement({
              productId: prod.id,
              movementType: 'devolucion_proveedor',
              quantityIn: 0,
              quantityOut: item.quantity,
              unitCost: prod.cost_price,
              docType: 'devolucion_proveedor',
              docId: returnRecord.id,
              docNumber: returnRecord.return_number,
              supplierId: params.supplierId,
              userId,
              userName,
              reason: `Retiro físico confirmado por proveedor (${item.reason})`,
            });
          }
        }
      });
    }

    this.addAuditLog(userId, userName, 'RETIRO_MERCADERIA_PROVEEDOR', 'Visitas Proveedores', returnNumber, `Devolución ${returnNumber}: salida física ${params.confirmPhysicalExit ? 'confirmada' : 'preparada'}`, null, returnRecord);
    this.persist();
    return returnRecord;
  }

  public processSupplierExchange(
    params: {
      visitId?: string;
      supplierId: string;
      originalProductId: string;
      originalQty: number;
      replacementProductId: string;
      replacementQty: number;
      reason: string;
      notes?: string;
    },
    userId: string,
    userName: string
  ): SupplierExchange {
    const origProd = this.data.products.find((p) => p.id === params.originalProductId);
    const replProd = this.data.products.find((p) => p.id === params.replacementProductId);
    if (!origProd || !replProd) throw new Error('Producto original o de reemplazo no encontrado');

    const origTotal = params.originalQty * origProd.cost_price;
    const replTotal = params.replacementQty * replProd.cost_price;
    const priceDiff = Number((replTotal - origTotal).toFixed(2));

    const exchangeNumber = this.getNextSequenceNumber(
      'CAM',
      this.data.exchanges.map((e) => e.exchange_number)
    );
    const exchangeId = generateUUID();

    const exchange: SupplierExchange = {
      id: exchangeId,
      store_id: this.activeStoreId,
      exchange_number: exchangeNumber,
      visit_id: params.visitId,
      supplier_id: params.supplierId,
      processed_by: userId,
      status: 'completado',
      price_difference: priceDiff,
      treatment_of_difference: priceDiff === 0 ? 'Sin diferencia económica' : priceDiff > 0 ? 'A favor de proveedor' : 'A favor de tienda',
      notes: params.notes,
      created_at: new Date().toISOString(),
      items: [
        {
          id: generateUUID(),
          exchange_id: exchangeId,
          original_product_id: origProd.id,
          original_product_name: origProd.name,
          original_qty: params.originalQty,
          original_cost: origProd.cost_price,
          replacement_product_id: replProd.id,
          replacement_product_name: replProd.name,
          replacement_qty: params.replacementQty,
          replacement_cost: replProd.cost_price,
          reason: params.reason,
          created_at: new Date().toISOString(),
        },
      ],
    };

    this.data.exchanges = [exchange, ...this.data.exchanges];
    this.markPendingSync(exchange.id);

    if (isSupabaseConfigured && supabase) {
      const sb = supabase;
      const actorId = this.resolveValidProfileId(userId);
      const exchStoreId = exchange.store_id || this.getActiveStoreId();
      void (async () => {
        const res = await this.execSupabaseResult(
          'Supabase exchange insert',
          sb.from('supplier_exchanges').insert({
            id: exchange.id,
            store_id: exchStoreId,
            exchange_number: exchange.exchange_number,
            visit_id: isValidUUID(exchange.visit_id) ? exchange.visit_id : null,
            supplier_id: exchange.supplier_id,
            processed_by: actorId,
            status: exchange.status,
            price_difference: exchange.price_difference,
            notes: exchange.notes || null,
          })
        );
        if (res.ok) {
          this.clearPendingSync(exchange.id);
        } else if (isColumnMissingError(res.error)) {
          const fallbackRes = await this.execSupabaseResult(
            'Supabase exchange insert fallback',
            sb.from('supplier_exchanges').insert({
              id: exchange.id,
              store_id: exchStoreId,
              exchange_number: exchange.exchange_number,
              visit_id: isValidUUID(exchange.visit_id) ? exchange.visit_id : null,
              supplier_id: exchange.supplier_id,
              delivered_product_id: origProd.id,
              delivered_product_name: origProd.name,
              delivered_qty: params.originalQty,
              delivered_unit_cost: origProd.cost_price,
              received_product_id: replProd.id,
              received_product_name: replProd.name,
              received_qty: params.replacementQty,
              received_unit_cost: replProd.cost_price,
              cost_difference: exchange.price_difference,
              reason: params.reason,
              responsible_user_id: actorId,
              status: exchange.status,
              notes: exchange.notes || null,
            })
          );
          if (fallbackRes.ok) this.clearPendingSync(exchange.id);
        }
      })();
    }

    if (origProd.quarantine_stock >= params.originalQty) {
      origProd.quarantine_stock -= params.originalQty;
    } else {
      this.executeKardexMovement({
        productId: origProd.id,
        movementType: 'producto_cambiado',
        quantityIn: 0,
        quantityOut: params.originalQty,
        unitCost: origProd.cost_price,
        docType: 'cambio_producto',
        docNumber: exchangeNumber,
        supplierId: params.supplierId,
        userId,
        userName,
        reason: `Salida por cambio de mercadería con proveedor (${exchangeNumber})`,
      });
    }

    this.executeKardexMovement({
      productId: replProd.id,
      movementType: 'producto_cambiado',
      quantityIn: params.replacementQty,
      quantityOut: 0,
      unitCost: replProd.cost_price,
      docType: 'cambio_producto',
      docNumber: exchangeNumber,
      supplierId: params.supplierId,
      userId,
      userName,
      reason: `Ingreso de mercadería de reemplazo entregada por proveedor (${exchangeNumber})`,
    });

    this.addAuditLog(userId, userName, 'CAMBIO_MANO_A_MANO_PRODUCTO', 'Visitas Proveedores', exchangeNumber, `Cambio de ${params.originalQty}x ${origProd.name} por ${params.replacementQty}x ${replProd.name}`, null, exchange);
    this.persist();
    return exchange;
  }

  public createSupplierReplacement(
    params: {
      originVisitId?: string;
      originIncidentId?: string;
      supplierId: string;
      productId: string;
      affectedQty: number;
      agreedQty: number;
      expectedDeliveryDate: string;
      notes?: string;
    },
    userId: string,
    userName: string
  ): SupplierReplacement {
    const product = this.data.products.find((p) => p.id === params.productId);
    const replacementNumber = this.getNextSequenceNumber(
      'REP',
      this.data.replacements.map((r) => r.replacement_number)
    );

    const replacement: SupplierReplacement = {
      id: generateUUID(),
      store_id: this.activeStoreId,
      replacement_number: replacementNumber,
      origin_visit_id: params.originVisitId,
      origin_incident_id: params.originIncidentId,
      supplier_id: params.supplierId,
      product_id: params.productId,
      product_name: product?.name || 'Producto',
      affected_qty: params.affectedQty,
      agreed_qty: params.agreedQty,
      delivered_qty: 0,
      commitment_date: new Date().toISOString().split('T')[0],
      expected_delivery_date: params.expectedDeliveryDate,
      status: 'pendiente_entrega',
      responsible_user_id: userId,
      notes: params.notes,
      created_at: new Date().toISOString(),
    };

    this.data.replacements = [replacement, ...this.data.replacements];
    this.markPendingSync(replacement.id);
    void this.syncReplacementToSupabase(replacement);

    // Vincular con incidencia de producto en mal estado si existe
    if (params.originIncidentId) {
      const incident = this.data.incidents.find((i) => i.id === params.originIncidentId);
      if (incident && incident.status !== 'resuelto') {
        incident.status = 'pendiente_reposicion';
        this.data.incidents = [...this.data.incidents];
        if (isSupabaseConfigured && supabase) {
          void this.execSupabase(
            'Supabase incident status update',
            supabase.from('supplier_incidents').update({ status: 'pendiente_reposicion' }).eq('id', incident.id)
          );
        }
      }
    }

    if (params.originVisitId) {
      const visit = this.data.visits.find((v) => v.id === params.originVisitId);
      if (visit) {
        visit.has_replacements_pending = true;
        visit.updated_at = new Date().toISOString();
        this.markPendingSync(visit.id);
        void this.syncVisitToSupabase(visit, userName, 'update');
      }
    }

    this.addAuditLog(userId, userName, 'COMPROMISO_REPOSICION_REGISTRADO', 'Visitas Proveedores', replacementNumber, `Compromiso de reposición de ${params.agreedQty} unidades para el ${params.expectedDeliveryDate}`, null, replacement);
    this.persist();
    return replacement;
  }

  public fulfillSupplierReplacement(
    replacementId: string,
    qtyDelivered: number,
    userId: string,
    userName: string
  ) {
    const rep = this.data.replacements.find((r) => r.id === replacementId);
    if (!rep) throw new Error('Compromiso de reposición no encontrado');
    if (qtyDelivered <= 0) throw new Error('La cantidad recibida debe ser mayor a cero');

    const remaining = Math.max(0, rep.agreed_qty - rep.delivered_qty);
    const effectiveQty = remaining > 0 ? Math.min(qtyDelivered, remaining) : qtyDelivered;

    rep.delivered_qty += effectiveQty;
    if (rep.delivered_qty >= rep.agreed_qty) {
      rep.status = 'completada';
      rep.fulfilled_at = new Date().toISOString();
    } else {
      rep.status = 'entrega_parcial';
    }
    this.data.replacements = [...this.data.replacements];
    this.markPendingSync(rep.id);

    if (isSupabaseConfigured && supabase) {
      void this.execSupabaseResult(
        'Supabase replacement fulfill update',
        supabase
          .from('supplier_replacements')
          .update({
            delivered_qty: rep.delivered_qty,
            status: rep.status,
            updated_at: new Date().toISOString(),
          })
          .eq('id', replacementId)
      ).then((res) => {
        if (res.ok) this.clearPendingSync(rep.id);
      });
    }

    const prod = this.data.products.find((p) => p.id === rep.product_id);
    if (prod) {
      // Si el producto tenía unidades en cuarentena por daño vinculado, liberarlas al reponer
      if (rep.origin_incident_id && (prod.quarantine_stock || 0) > 0) {
        prod.quarantine_stock = Math.max(0, (prod.quarantine_stock || 0) - effectiveQty);
        if (isSupabaseConfigured && supabase) {
          void this.execSupabase(
            'Supabase quarantine release on replacement',
            supabase.from('products').update({ quarantine_stock: prod.quarantine_stock }).eq('id', prod.id)
          );
        }
      }

      this.executeKardexMovement({
        productId: prod.id,
        movementType: 'reposicion',
        quantityIn: effectiveQty,
        quantityOut: 0,
        unitCost: prod.cost_price,
        docType: 'reposicion_proveedor',
        docId: rep.id,
        docNumber: rep.replacement_number,
        supplierId: rep.supplier_id,
        userId,
        userName,
        reason: `Recepción de reposición acordada (${rep.replacement_number})`,
      });
    }

    // Marcar incidencia vinculada como resuelta al completar la reposición
    if (rep.origin_incident_id && rep.status === 'completada') {
      const inc = this.data.incidents.find((i) => i.id === rep.origin_incident_id);
      if (inc) {
        inc.status = 'resuelto';
        inc.resolved_at = new Date().toISOString();
        inc.resolution_notes = `Repuesto completamente mediante ${rep.replacement_number} (${rep.delivered_qty} unidades)`;
        this.data.incidents = [...this.data.incidents];
        if (isSupabaseConfigured && supabase) {
          void this.execSupabase(
            'Supabase incident resolve update',
            supabase
              .from('supplier_incidents')
              .update({ status: 'resuelto', resolution_notes: inc.resolution_notes })
              .eq('id', inc.id)
          );
        }
      }
    }

    // Recalcular estado de reposiciones pendientes de la visita de origen
    if (rep.origin_visit_id) {
      const visit = this.data.visits.find((v) => v.id === rep.origin_visit_id);
      if (visit) {
        const stillPending = this.data.replacements.some(
          (r) =>
            r.origin_visit_id === visit.id &&
            r.status !== 'completada' &&
            r.status !== 'cancelada' &&
            r.status !== 'rechazada'
        );
        visit.has_replacements_pending = stillPending;
        visit.updated_at = new Date().toISOString();
        this.markPendingSync(visit.id);
        void this.syncVisitToSupabase(visit, userName, 'update');
      }
    }

    this.addAuditLog(userId, userName, 'REPOSICION_PROVEEDOR_RECIBIDA', 'Visitas Proveedores', rep.replacement_number, `Recibidas ${effectiveQty} unidades de reposición (${rep.delivered_qty}/${rep.agreed_qty})`, null, rep);
    this.persist();
    return rep;
  }

  public closeSupplierVisit(
    visitId: string,
    closingNotes: string,
    userId: string,
    userName: string,
    extra?: {
      next_visit_date?: string;
      next_visit_notes?: string;
      invoice_amount?: number;
      payment_amount?: number;
      payment_method?: SupplierPaymentMethod;
      payment_reference?: string;
    }
  ): SupplierVisit {
    const visit = this.data.visits.find((v) => v.id === visitId);
    if (!visit) throw new Error('Visita no encontrada');

    const nowIso = new Date().toISOString();
    visit.check_out_time = nowIso;
    visit.status = 'finalizada';
    visit.notes = closingNotes ? `${visit.notes || ''}\n[Cierre]: ${closingNotes}`.trim() : visit.notes;
    visit.acta_generated_at = nowIso;
    visit.updated_at = nowIso;

    if (extra) {
      if (extra.next_visit_date !== undefined) {
        visit.next_visit_date = extra.next_visit_date.trim() || undefined;
      }
      if (extra.next_visit_notes !== undefined) {
        visit.next_visit_notes = extra.next_visit_notes.trim() || undefined;
      }
      if (extra.invoice_amount !== undefined) {
        visit.invoice_amount = Math.max(0, Number(extra.invoice_amount || 0));
      }
      if (extra.payment_amount !== undefined) {
        visit.payment_amount = Math.max(0, Number(extra.payment_amount || 0));
        if (visit.payment_amount > 0 && !visit.paid_at) {
          visit.paid_at = nowIso;
        }
      }
      if (extra.payment_method !== undefined) {
        visit.payment_method = extra.payment_method;
      }
      if (extra.payment_reference !== undefined) {
        visit.payment_reference = extra.payment_reference.trim() || undefined;
      }
      visit.payment_status = computeVisitPaymentStatus(visit.invoice_amount, visit.payment_amount);
    }

    this.data.visits = [...this.data.visits];
    this.markPendingSync(visit.id);
    void this.syncVisitToSupabase(visit, userName, 'update');

    const supplier = this.data.suppliers.find((s) => s.id === visit.supplier_id);
    if (supplier?.email) {
      this.enqueueEmail(
        supplier.email,
        `Acta de Visita Finalizada - ${visit.visit_number} (ERP / POS Ecuador)`,
        `<p>Estimados ${supplier.business_name}, se ha cerrado la visita ${visit.visit_number} con éxito. Adjuntamos el acta digital para sus registros.</p>`,
        'acta_visita',
        visit.id
      );
    }

    this.addAuditLog(userId, userName, 'CIERRE_VISITA_PROVEEDOR', 'Visitas Proveedores', visit.visit_number, `Cierre formal de visita con generación de acta`, null, visit);
    this.persist();
    return visit;
  }

  // --- PUNTO DE VENTA (POS) Y VENTAS EN SUPABASE ---
  public async processSale(
    params: {
      customerId: string;
      sessionId?: string;
      items: { productId: string; quantity: number; discountPercent?: number }[];
      paymentMethod: 'efectivo' | 'tarjeta' | 'transferencia' | 'mixto';
      amountPaid: number;
      notes?: string;
    },
    userId: string,
    userName: string
  ): Promise<Sale> {
    const storeId = this.activeStoreId;
    const storeCustomers = this.data.customers.filter((c) => this.belongsToStore(c, storeId));
    const customer = storeCustomers.find(
      (c) => c.id === params.customerId || (params.customerId === 'cust-cf' && (c.id === 'cust-cf' || c.identification_type === 'consumidor_final'))
    ) || (params.customerId === 'cust-cf' ? storeCustomers[0] : this.data.customers.find((c) => c.id === params.customerId) || null);
    if (!customer) throw new Error('Cliente no encontrado');

    for (const item of params.items) {
      const prod = this.data.products.find((p) => p.id === item.productId);
      if (!prod) throw new Error(`Producto ${item.productId} no existe`);
      const activeSettings = this.storeSettings[storeId] || this.data.settings;
      if (!activeSettings.allow_negative_stock && prod.current_stock < item.quantity) {
        throw new Error(`Stock insuficiente para "${prod.name}". Disponible: ${prod.current_stock}, Solicitado: ${item.quantity}`);
      }
    }

    let subtotal0 = 0;
    let subtotalIva = 0;
    let ivaAmount = 0;
    let totalDiscount = 0;

    const saleItems: SaleItem[] = [];
    const saleId = generateUUID();
    const saleCount = this.data.sales.filter((s) => this.belongsToStore(s, storeId)).length + 1;
    const activeSettings = this.storeSettings[storeId] || this.data.settings;
    const saleNumber = `VTA-${new Date().getFullYear()}-${String(saleCount).padStart(5, '0')}`;
    const internalDocNumber = `TKT-${activeSettings.establishment_code}-${String(saleCount).padStart(6, '0')}`;

    for (const item of params.items) {
      const prod = this.data.products.find((p) => p.id === item.productId)!;
      const unitPrice = prod.sale_price;
      const discountPercent = item.discountPercent || 0;
      const itemSubtotalRaw = unitPrice * item.quantity;
      const itemDiscount = Number((itemSubtotalRaw * (discountPercent / 100)).toFixed(2));
      const itemNet = itemSubtotalRaw - itemDiscount;

      totalDiscount += itemDiscount;

      let itemIva = 0;
      if (prod.iva_rate > 0) {
        subtotalIva += itemNet;
        itemIva = Number((itemNet * (prod.iva_rate / 100)).toFixed(2));
        ivaAmount += itemIva;
      } else {
        subtotal0 += itemNet;
      }

      saleItems.push({
        id: generateUUID(),
        store_id: storeId,
        sale_id: saleId,
        product_id: prod.id,
        product_name: prod.name,
        product_barcode: prod.barcode,
        quantity: item.quantity,
        unit_cost: prod.avg_cost || prod.cost_price,
        unit_price: unitPrice,
        discount_percent: discountPercent,
        discount_amount: itemDiscount,
        iva_rate: prod.iva_rate,
        subtotal: Number(itemNet.toFixed(2)),
        iva_amount: itemIva,
        total: Number((itemNet + itemIva).toFixed(2)),
        created_at: new Date().toISOString(),
      });
    }

    const totalAmount = Number((subtotal0 + subtotalIva + ivaAmount).toFixed(2));
    const changeGiven = params.paymentMethod === 'efectivo' ? Math.max(0, Number((params.amountPaid - totalAmount).toFixed(2))) : 0;

    if (params.paymentMethod === 'efectivo' && params.amountPaid < totalAmount) {
      throw new Error(`Monto pagado ($${params.amountPaid}) es menor al total de la venta ($${totalAmount})`);
    }

    const newSale: Sale = {
      id: saleId,
      store_id: storeId,
      sale_number: saleNumber,
      session_id: params.sessionId,
      customer_id: customer.id,
      customer_name: customer.full_name,
      customer_id_number: customer.identification_number,
      seller_user_id: userId,
      seller_name: userName,
      subtotal_0: Number(subtotal0.toFixed(2)),
      subtotal_iva: Number(subtotalIva.toFixed(2)),
      iva_amount: Number(ivaAmount.toFixed(2)),
      discount_amount: Number(totalDiscount.toFixed(2)),
      total_amount: totalAmount,
      status: 'completada',
      payment_method: params.paymentMethod,
      amount_paid: params.amountPaid,
      change_given: changeGiven,
      internal_doc_number: internalDocNumber,
      notes: params.notes,
      created_at: new Date().toISOString(),
      items: saleItems,
    };

    if (isSupabaseConfigured && supabase) {
      await this.insertSupabaseTenantRow(
        'sales',
        {
          id: newSale.id,
          sale_number: newSale.sale_number,
          customer_id: newSale.customer_id && newSale.customer_id.length > 20 ? newSale.customer_id : null,
          customer_name: newSale.customer_name,
          customer_id_number: newSale.customer_id_number,
          seller_user_id: userId && userId.length > 20 ? userId : 'd0000000-0000-0000-0000-000000000001',
          seller_name: userName,
          subtotal_0: newSale.subtotal_0,
          subtotal_iva: newSale.subtotal_iva,
          iva_amount: newSale.iva_amount,
          discount_amount: newSale.discount_amount,
          total_amount: newSale.total_amount,
          payment_method: newSale.payment_method,
          amount_paid: newSale.amount_paid,
          change_given: newSale.change_given,
          status: 'completada',
          internal_doc_number: newSale.internal_doc_number,
        },
        storeId,
        newSale.id
      );

      for (const si of saleItems) {
        await this.insertSupabaseTenantRow(
          'sale_items',
          {
            id: si.id,
            sale_id: saleId,
            product_id: si.product_id && si.product_id.length > 20 ? si.product_id : null,
            product_name: si.product_name,
            product_barcode: si.product_barcode || null,
            quantity: si.quantity,
            unit_cost: si.unit_cost,
            unit_price: si.unit_price,
            discount_percent: si.discount_percent,
            discount_amount: si.discount_amount,
            iva_rate: si.iva_rate,
            subtotal: si.subtotal,
            iva_amount: si.iva_amount,
            total: si.total,
          },
          storeId,
          si.id
        );
      }
    }

    this.data.sales = [newSale, ...this.data.sales];
    this.data.saleItems = [...saleItems, ...this.data.saleItems];

    for (const item of saleItems) {
      await this.executeKardexMovement({
        productId: item.product_id,
        movementType: 'venta',
        quantityIn: 0,
        quantityOut: item.quantity,
        unitCost: item.unit_cost,
        docType: 'venta_pos',
        docId: newSale.id,
        docNumber: newSale.sale_number,
        customerId: customer.id,
        userId,
        userName,
        reason: `Venta POS ${newSale.sale_number} a ${customer.full_name}`,
      });
    }

    if (params.sessionId) {
      const session = this.data.cashSessions.find((s) => s.id === params.sessionId && s.status === 'abierta');
      if (session) {
        if (params.paymentMethod === 'efectivo') {
          session.cash_sales_total = Number((toSafeNumber(session.cash_sales_total, 0) + totalAmount).toFixed(2));
          session.expected_cash = Number((toSafeNumber(session.expected_cash, 0) + totalAmount).toFixed(2));
        } else if (params.paymentMethod === 'tarjeta') {
          session.card_sales_total = Number((toSafeNumber(session.card_sales_total, 0) + totalAmount).toFixed(2));
        } else if (params.paymentMethod === 'transferencia') {
          session.transfer_sales_total = Number((toSafeNumber(session.transfer_sales_total, 0) + totalAmount).toFixed(2));
        }

        this.data.cashSessions = [...this.data.cashSessions];

        if (isSupabaseConfigured && supabase) {
          const sb = supabase;
          const res = await this.execSupabaseResult(
            'Supabase cash_sessions update error',
            sb
              .from('cash_sessions')
              .update({
                cash_sales_total: session.cash_sales_total,
                card_sales_total: session.card_sales_total,
                transfer_sales_total: session.transfer_sales_total,
                expected_cash: session.expected_cash,
              })
              .eq('id', session.id)
          );
          if (!res.ok && isColumnMissingError(res.error)) {
            await this.execSupabase(
              'Supabase cash_sessions expected_cash update fallback',
              sb.from('cash_sessions').update({ expected_cash: session.expected_cash }).eq('id', session.id)
            );
          }
        }
      }
    }

    customer.total_purchases_count += 1;
    customer.total_spent += totalAmount;


    const internalDoc: InternalDocument = {
      id: generateUUID(),
      store_id: storeId,
      doc_number: internalDocNumber,
      doc_type: 'comprobante_venta_interno',
      reference_id: newSale.id,
      issued_by: userId,
      issuer_name: userName,
      recipient_name: customer.full_name,
      total_amount: totalAmount,
      details: {
        saleNumber,
        itemsCount: saleItems.length,
        paymentMethod: params.paymentMethod,
        subtotal0,
        subtotalIva,
        ivaAmount,
      },
      created_at: new Date().toISOString(),
    };
    this.data.internalDocs.unshift(internalDoc);

    if (isSupabaseConfigured && supabase) {
      void this.insertSupabaseTenantRow(
        'internal_documents',
        {
          id: internalDoc.id,
          doc_number: internalDoc.doc_number,
          doc_type: internalDoc.doc_type,
          reference_id: internalDoc.reference_id,
          issued_by: userId && userId.length > 20 ? userId : 'd0000000-0000-0000-0000-000000000001',
          issuer_name: userName,
          recipient_name: internalDoc.recipient_name,
          total_amount: internalDoc.total_amount,
          details: internalDoc.details,
        },
        storeId,
        internalDoc.id
      );
    }

    this.addAuditLog(userId, userName, 'VENTA_POS_CONFIRMADA', 'Punto de Venta', saleNumber, `Venta procesada por $${totalAmount}`, null, newSale);
    this.persist();
    return newSale;
  }

  public async cancelSale(saleId: string, reason: string, userId: string, userName: string) {
    const sale = this.data.sales.find((s) => s.id === saleId);
    if (!sale) throw new Error('Venta no encontrada');
    if (sale.status === 'anulada') throw new Error('La venta ya fue anulada previamente');

    sale.status = 'anulada';
    sale.notes = `${sale.notes || ''} [ANULADA: ${reason}]`.trim();

    if (isSupabaseConfigured && supabase) {
      supabase.from('sales').update({
        status: 'anulada'
      }).eq('id', saleId).then(({ error }) => {
        if (error) console.warn('Supabase sale cancel update error:', error);
      });
    }

    const items = this.data.saleItems.filter((i) => i.sale_id === saleId);
    for (const item of items) {
      const prod = this.data.products.find((p) => p.id === item.product_id);
      if (prod) {
        await this.executeKardexMovement({
          productId: prod.id,
          movementType: 'reversion_autorizada',
          quantityIn: item.quantity,
          quantityOut: 0,
          unitCost: item.unit_cost,
          docType: 'anulacion_venta',
          docId: sale.id,
          docNumber: sale.sale_number,
          customerId: sale.customer_id,
          userId,
          userName,
          reason: `Reversión por anulación de venta ${sale.sale_number}: ${reason}`,
          isReversal: true,
        });
      }
    }

    if (sale.session_id) {
      const session = this.data.cashSessions.find((s) => s.id === sale.session_id && s.status === 'abierta');
      if (session && sale.payment_method === 'efectivo') {
        session.cash_sales_total = Number((toSafeNumber(session.cash_sales_total, 0) - toSafeNumber(sale.total_amount, 0)).toFixed(2));
        session.expected_cash = Number((toSafeNumber(session.expected_cash, 0) - toSafeNumber(sale.total_amount, 0)).toFixed(2));
        this.data.cashSessions = [...this.data.cashSessions];
      }
    }

    this.addAuditLog(userId, userName, 'ANULACION_VENTA', 'Punto de Venta', sale.sale_number, reason, null, sale);
    this.persist();
    return sale;
  }

  // --- SESIÓN Y ARQUEO DE CAJA EN SUPABASE ---
  public openCashSession(
    registerCode: string,
    openingFloat: number,
    notes: string,
    userId: string,
    userName: string
  ): CashSession {
    const storeId = this.activeStoreId;
    const safeFloat = Math.max(0, Number(toSafeNumber(openingFloat, 0).toFixed(2)));
    const activeSession = this.data.cashSessions.find(
      (s) => s.user_id === userId && s.status === 'abierta' && this.belongsToStore(s, storeId)
    );
    if (activeSession) {
      throw new Error(`El usuario ya tiene un turno abierto (${activeSession.session_number})`);
    }

    const sessionNumber = this.getNextSequenceNumber(
      'TUR',
      this.data.cashSessions.filter((s) => this.belongsToStore(s, storeId)).map((s) => s.session_number)
    );
    const nowIso = new Date().toISOString();

    const newSession: CashSession = {
      id: generateUUID(),
      store_id: storeId,
      session_number: sessionNumber,
      cash_register_id: registerCode || 'CAJA-01',
      user_id: userId,
      user_name: userName || 'Cajero',
      opened_at: nowIso,
      opening_float: safeFloat,
      cash_sales_total: 0,
      card_sales_total: 0,
      transfer_sales_total: 0,
      credit_sales_total: 0,
      inflows_total: 0,
      outflows_total: 0,
      expected_cash: safeFloat,
      status: 'abierta',
      notes: notes || undefined,
      created_at: nowIso,
    };

    this.data.cashSessions = [newSession, ...this.data.cashSessions];
    this.markPendingSync(newSession.id);

    if (isSupabaseConfigured && supabase) {
      const sb = supabase;
      const actorId = this.resolveValidProfileId(userId);
      void (async () => {
        // Intento 1: esquema unificado (setup_erp_pos_ecuador.sql) con soporte multi-tienda
        const res1 = await this.insertSupabaseTenantRow(
          'cash_sessions',
          {
            id: newSession.id,
            session_number: newSession.session_number,
            cashier_user_id: actorId,
            cashier_name: newSession.user_name || 'Cajero',
            register_code: newSession.cash_register_id,
            opened_at: newSession.opened_at,
            opening_float: safeFloat,
            expected_cash: safeFloat,
            status: 'abierta',
            notes: notes || null,
          },
          storeId,
          newSession.id
        );
        if (res1.ok) return;
        // Intento 2: esquema extendido (20261022_initial_schema.sql)
        if (isColumnMissingError(res1.error)) {
          let resolvedRegisterId: string | null = isValidUUID(newSession.cash_register_id)
            ? newSession.cash_register_id
            : null;
          if (!resolvedRegisterId) {
            try {
              const { data: regs } = await sb.from('cash_registers').select('id').limit(1);
              if (Array.isArray(regs) && regs[0]?.id) {
                resolvedRegisterId = regs[0].id;
              }
            } catch {
              // Ignorar si la tabla cash_registers no existe
            }
          }
          const payload2: Record<string, any> = {
            id: newSession.id,
            session_number: newSession.session_number,
            user_id: actorId,
            opened_at: newSession.opened_at,
            opening_float: safeFloat,
            cash_sales_total: 0,
            card_sales_total: 0,
            transfer_sales_total: 0,
            credit_sales_total: 0,
            inflows_total: 0,
            outflows_total: 0,
            expected_cash: safeFloat,
            status: 'abierta',
            notes: notes || null,
          };
          if (resolvedRegisterId) {
            payload2.cash_register_id = resolvedRegisterId;
          }
          await this.insertSupabaseTenantRow('cash_sessions', payload2, storeId, newSession.id);
        }
      })();
    }

    this.addAuditLog(userId, userName, 'APERTURA_TURNO_CAJA', 'Caja y Turnos', sessionNumber, `Apertura con fondo de $${safeFloat.toFixed(2)}`, null, newSession);
    this.persist();
    return newSession;
  }

  public registerCashMovement(
    sessionId: string,
    type: 'ingreso' | 'egreso' | 'retiro_parcial',
    amount: number,
    reason: string,
    userId: string,
    userName: string
  ): CashMovement {
    const safeAmount = Number(toSafeNumber(amount, 0).toFixed(2));
    if (safeAmount <= 0) {
      throw new Error('El monto del movimiento debe ser mayor a cero');
    }

    const session = this.data.cashSessions.find((s) => s.id === sessionId && s.status === 'abierta');
    if (!session) throw new Error('Turno de caja no encontrado o ya cerrado');

    const currentExpected = toSafeNumber(session.expected_cash, 0);
    if (type === 'egreso' || type === 'retiro_parcial') {
      if (currentExpected < safeAmount) {
        throw new Error(`Fondos insuficientes en caja ($${currentExpected.toFixed(2)}) para egreso de $${safeAmount.toFixed(2)}`);
      }
      session.outflows_total = Number((toSafeNumber(session.outflows_total, 0) + safeAmount).toFixed(2));
      session.expected_cash = Number((currentExpected - safeAmount).toFixed(2));
    } else {
      session.inflows_total = Number((toSafeNumber(session.inflows_total, 0) + safeAmount).toFixed(2));
      session.expected_cash = Number((currentExpected + safeAmount).toFixed(2));
    }

    const movement: CashMovement = {
      id: generateUUID(),
      store_id: session.store_id || this.activeStoreId,
      session_id: sessionId,
      movement_type: type,
      amount: safeAmount,
      reason,
      authorized_by: userId,
      receipt_doc_ref: `REC-${Date.now().toString().slice(-6)}`,
      created_at: new Date().toISOString(),
    };

    this.data.cashMovements = [movement, ...this.data.cashMovements];
    this.data.cashSessions = [...this.data.cashSessions];
    this.markPendingSync(movement.id);
    this.markPendingSync(session.id);

    if (isSupabaseConfigured && supabase) {
      const sb = supabase;
      const actorId = this.resolveValidProfileId(userId);
      const movStoreId = session.store_id || this.activeStoreId;
      void (async () => {
        const movRes = await this.insertSupabaseTenantRow(
          'cash_movements',
          {
            id: movement.id,
            session_id: sessionId,
            movement_type: type,
            amount: movement.amount,
            reason: movement.reason,
            authorized_by: actorId,
            receipt_doc_ref: movement.receipt_doc_ref,
          },
          movStoreId,
          movement.id
        );
        if (!movRes.ok && isColumnMissingError(movRes.error)) {
          await this.insertSupabaseTenantRow(
            'cash_movements',
            {
              id: movement.id,
              session_id: sessionId,
              type,
              amount: movement.amount,
              reason: movement.reason,
            },
            movStoreId,
            movement.id
          );
        }

        const sessRes = await this.execSupabaseResult(
          'Supabase cash session update',
          sb
            .from('cash_sessions')
            .update({
              expected_cash: session.expected_cash,
              inflows_total: session.inflows_total,
              outflows_total: session.outflows_total,
            })
            .eq('id', sessionId)
        );
        if (sessRes.ok) {
          this.clearPendingSync(session.id);
        } else if (isColumnMissingError(sessRes.error)) {
          const sessFallback = await this.execSupabaseResult(
            'Supabase cash session update fallback',
            sb.from('cash_sessions').update({ expected_cash: session.expected_cash }).eq('id', sessionId)
          );
          if (sessFallback.ok) this.clearPendingSync(session.id);
        }
      })();
    }

    this.addAuditLog(userId, userName, `MOVIMIENTO_CAJA_${type.toUpperCase()}`, 'Caja y Turnos', session.session_number, `$${safeAmount.toFixed(2)}: ${reason}`, null, movement);
    this.persist();
    return movement;
  }

  public closeCashSession(
    sessionId: string,
    actualCountedCash: number,
    notes: string,
    supervisorId: string,
    userId: string,
    userName: string
  ): CashSession {
    const session = this.data.cashSessions.find((s) => s.id === sessionId && s.status === 'abierta');
    if (!session) throw new Error('Turno de caja no encontrado o ya cerrado');

    const safeCounted = Math.max(0, Number(toSafeNumber(actualCountedCash, 0).toFixed(2)));
    const safeExpected = toSafeNumber(session.expected_cash, 0);
    const difference = Number((safeCounted - safeExpected).toFixed(2));
    session.closed_at = new Date().toISOString();
    session.actual_counted_cash = safeCounted;
    session.difference = difference;
    session.status = difference === 0 ? 'cerrada' : 'auditada';
    session.supervisor_id = supervisorId;
    session.notes = notes ? `${session.notes || ''}\n[Cierre]: ${notes}`.trim() : session.notes;

    this.data.cashSessions = [...this.data.cashSessions];
    this.markPendingSync(session.id);

    if (isSupabaseConfigured && supabase) {
      const sb = supabase;
      const validSupervisor = isValidUUID(supervisorId) ? supervisorId : null;
      void (async () => {
        const res1 = await this.execSupabaseResult(
          'Supabase cash session close',
          sb
            .from('cash_sessions')
            .update({
              closed_at: session.closed_at,
              actual_counted_cash: safeCounted,
              difference,
              status: session.status,
              supervisor_id: validSupervisor,
              notes: session.notes || null,
            })
            .eq('id', sessionId)
        );
        if (res1.ok) {
          this.clearPendingSync(session.id);
        } else if (isColumnMissingError(res1.error)) {
          const res2 = await this.execSupabaseResult(
            'Supabase cash session close fallback',
            sb
              .from('cash_sessions')
              .update({
                closed_at: session.closed_at,
                actual_counted_cash: safeCounted,
                cash_difference: difference,
                status: session.status,
                supervisor_id: validSupervisor,
                notes: session.notes || null,
              })
              .eq('id', sessionId)
          );
          if (res2.ok) this.clearPendingSync(session.id);
        }
      })();
    }

    this.addAuditLog(
      userId,
      userName,
      'CIERRE_TURNO_CAJA',
      'Caja y Turnos',
      session.session_number,
      `Cierre con contado $${safeCounted.toFixed(2)}, esperado $${safeExpected.toFixed(2)}, diferencia: $${difference.toFixed(2)}`,
      null,
      session
    );
    this.persist();
    return session;
  }

  // --- FACTURACIÓN ELECTRÓNICA SRI ECUADOR EN SUPABASE ---
  public registerElectronicDocument(doc: ElectronicDocument, userId: string, userName: string) {
    if (!doc.id || doc.id.startsWith('sri-')) {
      doc.id = generateUUID();
    }
    const docStoreId = doc.store_id || this.getActiveStoreId();
    doc.store_id = docStoreId;
    this.data.electronicDocs.unshift(doc);

    if (isSupabaseConfigured && supabase) {
      void this.insertSupabaseTenantRow(
        'electronic_documents',
        {
          id: doc.id,
          doc_type: doc.doc_type,
          environment: doc.environment,
          emission_type: doc.emission_type,
          establishment: doc.establishment,
          emission_point: doc.emission_point,
          sequential: doc.sequential,
          access_key: doc.access_key,
          customer_id: doc.customer_id && doc.customer_id.length > 20 ? doc.customer_id : null,
          customer_name: doc.customer_name || null,
          total_amount: doc.total_amount,
          status: doc.status,
          authorization_number: doc.authorization_number || null,
          authorized_at: doc.authorized_at || null,
          xml_content: doc.xml_content || null,
          error_message: doc.error_message || null,
        },
        docStoreId,
        doc.id
      );
    }

    this.addAuditLog(userId, userName, 'EMISION_DOC_ELECTRONICO_SRI', 'Facturación Electrónica', doc.access_key, `Documento ${doc.sequential} estado: ${doc.status}`, null, doc);
    this.notify();
  }

  public updateElectronicDocumentStatus(
    id: string,
    status: import('../types/database').SriAuthStatus,
    authNumber?: string,
    errorMessage?: string
  ) {
    const doc = this.data.electronicDocs.find((d) => d.id === id);
    if (doc) {
      doc.status = status;
      doc.authorization_number = authNumber || doc.authorization_number;
      if (status === 'autorizado') {
        doc.authorized_at = new Date().toISOString();
      }
      doc.error_message = errorMessage;
      doc.updated_at = new Date().toISOString();

      if (isSupabaseConfigured && supabase) {
        supabase.from('electronic_documents').update({
          status: doc.status,
          authorization_number: doc.authorization_number || null,
          authorized_at: doc.authorized_at || null,
          error_message: doc.error_message || null
        }).eq('id', id).then(({ error }) => {
          if (error) console.warn('Supabase electronic doc status update error:', error);
        });
      }
      this.notify();
    }
  }

  // --- CLIENTES EN SUPABASE ---
  public async createCustomer(custData: Omit<Customer, 'id' | 'created_at' | 'total_purchases_count' | 'total_spent'>): Promise<Customer> {
    const id = generateUUID();
    const storeId = custData.store_id || this.activeStoreId;
    const newCust: Customer = {
      ...custData,
      id,
      store_id: storeId,
      total_purchases_count: 0,
      total_spent: 0,
      created_at: new Date().toISOString(),
    };

    if (isSupabaseConfigured && supabase) {
      await this.insertSupabaseTenantRow(
        'customers',
        {
          id: newCust.id,
          identification_type: newCust.identification_type,
          identification_number: newCust.identification_number,
          full_name: newCust.full_name,
          email: newCust.email || null,
          phone: newCust.phone || null,
          address: newCust.address || null,
          is_active: newCust.is_active ?? true,
          total_purchases_count: 0,
          total_spent: 0,
        },
        storeId,
        newCust.id
      );
    }

    this.data.customers = [newCust, ...this.data.customers];
    this.persist();
    return newCust;
  }

  public async deleteCustomer(id: string, userId: string = 'd0000000-0000-0000-0000-000000000001', userName: string = 'Sistema'): Promise<boolean> {
    const cust = this.data.customers.find((c) => c.id === id);
    if (!cust) return false;

    this.data.customers = this.data.customers.filter((c) => c.id !== id);
    this.addAuditLog(userId, userName, 'ELIMINACION_CLIENTE', 'Clientes', id, `Cliente eliminado: ${cust.full_name} (${cust.identification_number})`);
    this.persist();

    if (isSupabaseConfigured && supabase) {
      const sb = supabase;
      void (async () => {
        await Promise.all([
          this.execSupabase('cleanup sales customer link', sb.from('sales').update({ customer_id: null }).eq('customer_id', id)),
          this.execSupabase('cleanup inventory_movements customer link', sb.from('inventory_movements').update({ customer_id: null }).eq('customer_id', id)),
        ]);
        await this.execSupabase('Supabase customer delete notice', sb.from('customers').delete().eq('id', id));
      })();
    }

    return true;
  }

  // --- PROVEEDORES EN SUPABASE ---
  public async createSupplier(supplierData: Omit<Supplier, 'id' | 'created_at'>): Promise<Supplier> {
    const id = generateUUID();
    const storeId = supplierData.store_id || this.activeStoreId;
    const newSup: Supplier = {
      ...supplierData,
      id,
      store_id: storeId,
      created_at: new Date().toISOString(),
    };

    if (isSupabaseConfigured && supabase) {
      await this.insertSupabaseTenantRow(
        'suppliers',
        {
          id: newSup.id,
          ruc: newSup.ruc,
          business_name: newSup.business_name,
          trade_name: newSup.trade_name || newSup.business_name,
          address: newSup.address || null,
          city: newSup.city || 'Quito',
          phone: newSup.phone || null,
          email: newSup.email || null,
          payment_terms_days: newSup.payment_terms_days || 15,
          is_active: newSup.is_active ?? true,
        },
        storeId,
        newSup.id
      );
    }

    this.data.suppliers = [newSup, ...this.data.suppliers];
    this.persist();
    return newSup;
  }

  public async deleteSupplier(id: string, userId: string = 'd0000000-0000-0000-0000-000000000001', userName: string = 'Sistema'): Promise<boolean> {
    const sup = this.data.suppliers.find((s) => s.id === id);
    if (!sup) return false;

    this.data.suppliers = this.data.suppliers.filter((s) => s.id !== id);
    this.data.visits = (this.data.visits || []).filter((v) => v.supplier_id !== id);
    this.data.purchaseOrders = (this.data.purchaseOrders || []).filter((p) => p.supplier_id !== id);
    this.data.incidents = (this.data.incidents || []).filter((i) => i.supplier_id !== id);
    this.data.returns = (this.data.returns || []).filter((r) => r.supplier_id !== id);
    this.data.replacements = (this.data.replacements || []).filter((r) => r.supplier_id !== id);

    this.addAuditLog(userId, userName, 'ELIMINACION_PROVEEDOR', 'Proveedores', id, `Proveedor eliminado: ${sup.trade_name || sup.business_name} (${sup.ruc})`);
    this.persist();

    if (isSupabaseConfigured && supabase) {
      const sb = supabase;
      void (async () => {
        const cascadeCleanup = async (parentTable: string, childTable: string, fkColumn: string) => {
          try {
            const { data } = await sb.from(parentTable).select('id').eq('supplier_id', id);
            if (data && data.length > 0) {
              for (const row of data) {
                await this.execSupabase(`cleanup ${childTable}`, sb.from(childTable).delete().eq(fkColumn, row.id));
              }
              await this.execSupabase(`cleanup ${parentTable}`, sb.from(parentTable).delete().eq('supplier_id', id));
            }
          } catch (err) {
            console.warn(`cleanup ${parentTable} warning:`, err);
          }
        };

        await Promise.all([
          this.execSupabase('cleanup supplier_replacements', sb.from('supplier_replacements').delete().eq('supplier_id', id)),
          this.execSupabase('cleanup supplier_incidents', sb.from('supplier_incidents').delete().eq('supplier_id', id)),
          this.execSupabase('cleanup supplier_contacts', sb.from('supplier_contacts').delete().eq('supplier_id', id)),
          this.execSupabase('cleanup supplier_agreements', sb.from('supplier_agreements').delete().eq('supplier_id', id)),
          this.execSupabase('cleanup product_supplier_codes', sb.from('product_supplier_codes').delete().eq('supplier_id', id)),
          this.execSupabase('cleanup products supplier link', sb.from('products').update({ main_supplier_id: null }).eq('main_supplier_id', id)),
          this.execSupabase('cleanup inventory_movements supplier link', sb.from('inventory_movements').update({ supplier_id: null }).eq('supplier_id', id)),
          cascadeCleanup('supplier_exchanges', 'supplier_exchange_items', 'exchange_id'),
          cascadeCleanup('supplier_returns', 'supplier_return_items', 'return_id'),
          cascadeCleanup('supplier_visits', 'supplier_visit_items', 'visit_id'),
          cascadeCleanup('purchase_orders', 'purchase_order_items', 'purchase_order_id'),
        ]);

        await this.execSupabase('Supabase supplier delete notice', sb.from('suppliers').delete().eq('id', id));
      })();
    }

    return true;
  }

  // --- ÓRDENES DE COMPRA EN SUPABASE ---
  public async createPurchaseOrder(poData: Omit<PurchaseOrder, 'id' | 'created_at'>): Promise<PurchaseOrder> {
    const id = generateUUID();
    const storeId = poData.store_id || this.activeStoreId;
    const newPo: PurchaseOrder = {
      ...poData,
      id,
      store_id: storeId,
      created_at: new Date().toISOString(),
    };

    if (isSupabaseConfigured && supabase) {
      await this.insertSupabaseTenantRow(
        'purchase_orders',
        {
          id: newPo.id,
          order_number: newPo.order_number,
          supplier_id: newPo.supplier_id,
          supplier_name: newPo.supplier_name || 'Proveedor',
          created_by: newPo.created_by && newPo.created_by.length > 20 ? newPo.created_by : 'd0000000-0000-0000-0000-000000000001',
          status: newPo.status || 'borrador',
          expected_date: newPo.expected_date || null,
          subtotal: newPo.subtotal,
          tax_amount: newPo.tax_amount,
          total_amount: newPo.total_amount,
          notes: newPo.notes || null,
        },
        storeId,
        newPo.id
      );
    }

    this.data.purchaseOrders = [newPo, ...this.data.purchaseOrders];
    this.persist();
    return newPo;
  }

  public async deletePurchaseOrder(id: string, userId: string = 'd0000000-0000-0000-0000-000000000001', userName: string = 'Sistema'): Promise<boolean> {
    const po = this.data.purchaseOrders.find((p) => p.id === id);
    if (!po) return false;

    this.data.purchaseOrders = this.data.purchaseOrders.filter((p) => p.id !== id);
    this.addAuditLog(userId, userName, 'ELIMINACION_ORDEN_COMPRA', 'Compras', id, `Orden de compra eliminada: ${po.order_number}`);
    this.persist();

    if (isSupabaseConfigured && supabase) {
      const sb = supabase;
      void (async () => {
        await this.execSupabase('cleanup purchase_order_items', sb.from('purchase_order_items').delete().eq('purchase_order_id', id));
        await this.execSupabase('Supabase purchase order delete notice', sb.from('purchase_orders').delete().eq('id', id));
      })();
    }

    return true;
  }


  // --- COLA DE CORREO Y NOTIFICACIONES ---
  public enqueueEmail(
    recipient: string,
    subject: string,
    bodyHtml: string,
    templateType: string,
    docId?: string
  ): EmailQueueItem {
    const email: EmailQueueItem = {
      id: generateUUID(),
      store_id: this.activeStoreId,
      recipient,
      subject,
      body_html: bodyHtml,
      template_type: templateType,
      related_doc_id: docId,
      status: 'pendiente',
      attempts: 0,
      max_attempts: 3,
      created_at: new Date().toISOString(),
    };
    this.data.emailQueue.unshift(email);
    this.notify();
    return email;
  }

  public retryEmail(id: string) {
    const email = this.data.emailQueue.find((e) => e.id === id);
    if (email) {
      email.attempts += 1;
      email.status = 'enviado';
      email.sent_at = new Date().toISOString();
      email.last_error = undefined;
      this.notify();
    }
  }

  public markNotificationAsRead(id: string) {
    const notif = this.data.notifications.find((n) => n.id === id);
    if (notif) {
      notif.is_read = true;
      this.notify();
    }
  }

  // --- REGLAS DE AUTOMATIZACIÓN ---
  public toggleAutomationRule(id: string, userId: string, userName: string): AutomationRule | undefined {
    const rule = this.data.automations.find((a) => a.id === id);
    if (!rule) return undefined;
    rule.is_active = !rule.is_active;
    this.data.automations = [...this.data.automations];
    this.addAuditLog(
      userId,
      userName,
      rule.is_active ? 'ACTIVACION_AUTOMATIZACION' : 'PAUSA_AUTOMATIZACION',
      'Automatizaciones',
      rule.id,
      `Regla "${rule.name}" ${rule.is_active ? 'activada' : 'pausada'}`
    );
    this.persist();
    return rule;
  }

  public createAutomationRule(
    ruleData: { name: string; event_trigger: string; action_type: string; conditionDescription?: string },
    userId: string,
    userName: string
  ): AutomationRule {
    const newRule: AutomationRule = {
      id: generateUUID(),
      name: ruleData.name,
      event_trigger: ruleData.event_trigger,
      conditions: { description: ruleData.conditionDescription || 'Condición estándar del evento' },
      action_type: ruleData.action_type,
      action_payload: { channel: 'in_app' },
      is_active: true,
      created_at: new Date().toISOString(),
    };
    this.data.automations = [newRule, ...this.data.automations];
    this.addAuditLog(
      userId,
      userName,
      'CREACION_AUTOMATIZACION',
      'Automatizaciones',
      newRule.id,
      `Nueva regla de automatización creada: ${newRule.name}`
    );
    this.persist();
    return newRule;
  }

  public updateSettings(newSettings: Partial<SystemSettings>, userId: string, userName: string) {
    const storeId = this.activeStoreId;
    this.ensureStoreResources(storeId);
    const prev = { ...(this.storeSettings[storeId] || this.data.settings) };
    const updated: SystemSettings = { ...prev, ...newSettings, store_id: storeId };
    this.storeSettings[storeId] = updated;
    this.data.settings = { ...updated };

    const targetStore = this.data.stores.find((s) => s.id === storeId);
    if (targetStore) {
      targetStore.name = updated.store_name || targetStore.name;
      targetStore.trade_name = updated.trade_name || targetStore.trade_name;
      targetStore.ruc = updated.ruc || targetStore.ruc;
      targetStore.address = updated.address || targetStore.address;
      targetStore.phone = updated.phone || targetStore.phone;
      targetStore.email = updated.email || targetStore.email;
      targetStore.establishment_code = updated.establishment_code || targetStore.establishment_code;
      targetStore.emission_point_code = updated.emission_point_code || targetStore.emission_point_code;
      targetStore.logo_url = updated.logo_url || targetStore.logo_url;
      this.data.stores = [...this.data.stores];
      void this.upsertStoreToSupabase(targetStore, updated);
    }

    this.addAuditLog(userId, userName, 'ACTUALIZACION_CONFIGURACION', 'Configuración General', storeId, 'Actualización de parámetros generales de la tienda', prev, updated);
    this.persist();
  }
}

// Instancia única (Singleton) para toda la aplicación
export const db = new DatabaseEngine();
