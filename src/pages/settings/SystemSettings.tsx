import React, { useState, useEffect } from 'react';
import { useStore } from '../../context/StoreContext';
import { useAuth } from '../../context/AuthContext';
import { Store } from '../../types/database';
import {
  DEFAULT_LOGO_URL,
  DEFAULT_STORE_ID,
  getDaysRemaining,
  isStoreEffectivelySuspended,
} from '../../lib/databaseState';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Modal } from '../../components/common/Modal';
import { Badge } from '../../components/common/Badge';
import {
  Save,
  Building,
  ShieldCheck,
  RotateCcw,
  Store as StoreIcon,
  AlertTriangle,
  Trash2,
  Plus,
  Building2,
  Users,
  CheckCircle2,
  ArrowRightLeft,
  Eye,
  EyeOff,
  Megaphone,
  Power,
  Clock,
  CalendarClock,
} from 'lucide-react';
import { toast } from 'sonner';

const DEFAULT_TRIAL_15_TEXT =
  'Tienes 15 días de prueba gratuita en el sistema. Comunícate con administración para activar tu mensualidad y evitar la suspensión automática.';

const toDateTimeLocalValue = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const addDaysToLocalInput = (days: number): string => {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return toDateTimeLocalValue(d.toISOString());
};

export const SystemSettings: React.FC = () => {
  const {
    settings,
    stores,
    activeStoreId,
    activeStore,
    profiles,
    sales,
    products,
    suppliers,
    visits,
    cashSessions,
    updateSettings,
    resetStoreData,
    createStore,
    deleteStore,
    updateStoreControl,
    broadcastAnnouncementToOtherStores,
    setActiveStore,
  } = useStore();
  const { hasPermission, isMasterAdmin } = useAuth();

  const [storeName, setStoreName] = useState(settings.store_name);
  const [tradeName, setTradeName] = useState(settings.trade_name);
  const [ruc, setRuc] = useState(settings.ruc);
  const [address, setAddress] = useState(settings.address);
  const [phone, setPhone] = useState(settings.phone);
  const [email, setEmail] = useState(settings.email);
  const [estabCode, setEstabCode] = useState(settings.establishment_code);
  const [emiCode, setEmiCode] = useState(settings.emission_point_code);
  const [logoUrl, setLogoUrl] = useState(settings.logo_url || DEFAULT_LOGO_URL);
  const [ivaRate, setIvaRate] = useState(settings.default_iva_rate);
  const [allowNegative, setAllowNegative] = useState(settings.allow_negative_stock);
  const [requireSupervisor, setRequireSupervisor] = useState(settings.require_supervisor_for_discount);

  // Modal "Nueva Tienda" (Reiniciar a 0 o Crear Otra Organización) — exclusivo Matriz (MATRIZ-001)
  const [isNewStoreModalOpen, setIsNewStoreModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'reset_zero' | 'create_org'>('reset_zero');
  const [isProcessingNewStore, setIsProcessingNewStore] = useState(false);

  // Modal Eliminar Organización (exclusivo Matriz)
  const [storeToDelete, setStoreToDelete] = useState<Store | null>(null);
  const [deleteOrgUsers, setDeleteOrgUsers] = useState(true);
  const [isDeletingOrg, setIsDeletingOrg] = useState(false);

  // Difusión de anuncios a otras organizaciones (exclusivo Matriz)
  const [broadcastText, setBroadcastText] = useState(DEFAULT_TRIAL_15_TEXT);
  const [broadcastType, setBroadcastType] = useState<'info' | 'warning' | 'danger'>('warning');
  const [broadcastScheduleDays, setBroadcastScheduleDays] = useState<string>('');
  const [isBroadcasting, setIsBroadcasting] = useState(false);

  // Modal Control de Anuncio, Prueba & Suspensión por Organización (exclusivo Matriz)
  const [controlStore, setControlStore] = useState<Store | null>(null);
  const [ctrlActive, setCtrlActive] = useState(true);
  const [ctrlAnnouncementEnabled, setCtrlAnnouncementEnabled] = useState(false);
  const [ctrlAnnouncementText, setCtrlAnnouncementText] = useState(DEFAULT_TRIAL_15_TEXT);
  const [ctrlAnnouncementType, setCtrlAnnouncementType] = useState<'info' | 'warning' | 'danger'>('warning');
  const [ctrlAutoDeactivateLocal, setCtrlAutoDeactivateLocal] = useState('');
  const [ctrlSuspensionReason, setCtrlSuspensionReason] = useState('');
  const [isSavingControl, setIsSavingControl] = useState(false);

  const openControlModal = (st: Store) => {
    setControlStore(st);
    setCtrlActive(st.is_active !== false);
    setCtrlAnnouncementEnabled(Boolean(st.announcement_enabled));
    setCtrlAnnouncementText(st.announcement_text || DEFAULT_TRIAL_15_TEXT);
    setCtrlAnnouncementType(st.announcement_type || 'warning');
    setCtrlAutoDeactivateLocal(toDateTimeLocalValue(st.auto_deactivate_at));
    setCtrlSuspensionReason(
      st.suspension_reason ||
        'Servicio suspendido por falta de pago de mensualidad. Comuníquese con administración para reactivar.'
    );
  };

  const handleSaveStoreControl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!controlStore) return;
    setIsSavingControl(true);
    try {
      const isoSchedule = ctrlAutoDeactivateLocal
        ? new Date(ctrlAutoDeactivateLocal).toISOString()
        : null;
      await updateStoreControl(controlStore.id, {
        is_active: ctrlActive,
        announcement_enabled: ctrlAnnouncementEnabled,
        announcement_text: ctrlAnnouncementText.trim(),
        announcement_type: ctrlAnnouncementType,
        auto_deactivate_at: isoSchedule,
        suspension_reason: ctrlSuspensionReason.trim() || null,
      });
      setControlStore(null);
    } finally {
      setIsSavingControl(false);
    }
  };

  const handleBroadcastAnnouncement = async (enabled: boolean) => {
    if (enabled && !broadcastText.trim()) {
      toast.error('Escribe el texto del anuncio antes de publicarlo.');
      return;
    }
    setIsBroadcasting(true);
    try {
      const parsedDays = broadcastScheduleDays ? parseInt(broadcastScheduleDays, 10) : null;
      await broadcastAnnouncementToOtherStores({
        enabled,
        text: broadcastText.trim(),
        type: broadcastType,
        scheduleDays: enabled && parsedDays && parsedDays > 0 ? parsedDays : null,
      });
    } finally {
      setIsBroadcasting(false);
    }
  };

  // Formulario Modo 1: Reiniciar Tienda Actual a 0
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetRenameStore, setResetRenameStore] = useState('');
  const [resetNewRuc, setResetNewRuc] = useState('');

  // Formulario Modo 2: Crear Nueva Organización / Tienda Independiente (en 0)
  const [orgName, setOrgName] = useState('');
  const [orgTradeName, setOrgTradeName] = useState('');
  const [orgRuc, setOrgRuc] = useState('');
  const [orgAddress, setOrgAddress] = useState('Ecuador');
  const [orgPhone, setOrgPhone] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [switchToCreatedOrg, setSwitchToCreatedOrg] = useState(false);
  const [createInitialAdmin, setCreateInitialAdmin] = useState(true);
  const [adminFullName, setAdminFullName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);

  useEffect(() => {
    setStoreName(settings.store_name);
    setTradeName(settings.trade_name);
    setRuc(settings.ruc);
    setAddress(settings.address);
    setPhone(settings.phone);
    setEmail(settings.email);
    setEstabCode(settings.establishment_code);
    setEmiCode(settings.emission_point_code);
    setLogoUrl(settings.logo_url || DEFAULT_LOGO_URL);
    setIvaRate(settings.default_iva_rate);
    setAllowNegative(settings.allow_negative_stock);
    setRequireSupervisor(settings.require_supervisor_for_discount);
  }, [settings]);

  const openNewStoreModal = (mode: 'reset_zero' | 'create_org' = 'reset_zero') => {
    setModalMode(mode);
    setResetConfirmText('');
    setResetRenameStore('');
    setResetNewRuc('');
    setOrgName('');
    setOrgTradeName('');
    setOrgRuc('');
    setOrgAddress('Ecuador');
    setOrgPhone('');
    setOrgEmail('');
    setSwitchToCreatedOrg(false);
    setCreateInitialAdmin(true);
    setAdminFullName('');
    setAdminEmail('');
    setAdminPassword('');
    setAdminPhone('');
    setIsNewStoreModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasPermission('system_settings')) {
      toast.error('No tiene permisos para modificar la configuración de la tienda.');
      return;
    }

    updateSettings({
      store_name: storeName,
      trade_name: tradeName,
      ruc,
      address,
      phone,
      email,
      establishment_code: estabCode,
      emission_point_code: emiCode,
      logo_url: logoUrl.trim() || DEFAULT_LOGO_URL,
      default_iva_rate: ivaRate,
      allow_negative_stock: allowNegative,
      require_supervisor_for_discount: requireSupervisor,
    });
  };

  const handleConfirmResetToZero = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetConfirmText.trim().toUpperCase() !== 'NUEVA TIENDA') {
      toast.error('Escribe exactamente "NUEVA TIENDA" para confirmar el borrado total.');
      return;
    }

    setIsProcessingNewStore(true);
    try {
      await resetStoreData({
        targetStoreId: activeStoreId,
        newStoreName: resetRenameStore.trim() || undefined,
        newTradeName: resetRenameStore.trim() ? resetRenameStore.trim().toUpperCase() : undefined,
        newRuc: resetNewRuc.trim() || undefined,
      });
      setIsNewStoreModalOpen(false);
      setResetConfirmText('');
    } finally {
      setIsProcessingNewStore(false);
    }
  };

  const handleConfirmCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) {
      toast.error('Ingresa el nombre comercial de la nueva tienda / organización.');
      return;
    }
    if (!orgRuc.trim()) {
      toast.error('Ingresa el RUC de la nueva organización.');
      return;
    }
    if (createInitialAdmin) {
      if (!adminFullName.trim() || !adminEmail.trim()) {
        toast.error('Completa el nombre y correo del usuario administrador inicial.');
        return;
      }
      if (!adminPassword || adminPassword.length < 6) {
        toast.error('La contraseña del usuario debe tener al menos 6 caracteres.');
        return;
      }
    }

    setIsProcessingNewStore(true);
    try {
      await createStore(
        {
          name: orgName.trim(),
          trade_name: orgTradeName.trim() || orgName.trim().toUpperCase(),
          ruc: orgRuc.trim(),
          address: orgAddress.trim() || 'Ecuador',
          phone: orgPhone.trim() || '+593 0 000-0000',
          email: orgEmail.trim() || adminEmail.trim() || 'administracion@erpposecuador.com',
        },
        {
          switchToNew: switchToCreatedOrg,
          initialAdmin: createInitialAdmin
            ? {
                full_name: adminFullName.trim(),
                email: adminEmail.trim(),
                password: adminPassword,
                phone: adminPhone.trim(),
              }
            : undefined,
        }
      );
      setIsNewStoreModalOpen(false);
    } finally {
      setIsProcessingNewStore(false);
    }
  };

  const totalRecordsInCurrentStore =
    sales.length + products.length + suppliers.length + visits.length + cashSessions.length;

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              {activeStore?.code || 'MATRIZ-001'} • {settings.store_name}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Configuración General de la Tienda
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isMasterAdmin
              ? 'Parámetros comerciales, datos tributarios del emisor SRI, reinicio en 0 y gestión de organizaciones aisladas.'
              : 'Parámetros comerciales, datos tributarios del emisor SRI, series de emisión y políticas de inventario.'}
          </p>
        </div>

        {isMasterAdmin && hasPermission('system_settings') && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="danger"
              size="md"
              icon={<StoreIcon className="w-4 h-4" />}
              onClick={() => openNewStoreModal('reset_zero')}
            >
              Nueva Tienda
            </Button>
          </div>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Datos Comerciales */}
        <div className="glass-card p-6 border border-slate-200/80 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Building className="w-5 h-5 text-brand-600" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Identidad Comercial & Fiscal (Ecuador)
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <Input
              label="Nombre Comercial"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              required
            />

            <Input
              label="Razón Social Legal"
              value={tradeName}
              onChange={(e) => setTradeName(e.target.value)}
              required
            />

            <Input
              label="Número de RUC (13 dígitos)"
              value={ruc}
              onChange={(e) => setRuc(e.target.value)}
              required
            />

            <Input
              label="Teléfono de Contacto"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />

            <div className="sm:col-span-2">
              <Input
                label="Dirección de la Matriz"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
              />
            </div>

            <Input
              label="Correo Electrónico de Facturación"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Cód. Establecimiento"
                value={estabCode}
                onChange={(e) => setEstabCode(e.target.value)}
                required
              />
              <Input
                label="Punto de Emisión"
                value={emiCode}
                onChange={(e) => setEmiCode(e.target.value)}
                required
              />
            </div>

            {/* Logo Insignia Corporativo */}
            <div className="sm:col-span-2 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="w-16 h-16 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-900 p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
                <img
                  src={logoUrl || DEFAULT_LOGO_URL}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/pwa-icon-512.png';
                  }}
                  alt="Vista previa Logo Insignia"
                  className="w-full h-full object-cover rounded-xl"
                />
              </div>
              <div className="flex-1 w-full space-y-2">
                <Input
                  label="URL del Logo Insignia"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder={DEFAULT_LOGO_URL}
                />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">
                    Visible en login, barra lateral, cabecera y panel ejecutivo.
                  </span>
                  <button
                    type="button"
                    onClick={() => setLogoUrl(DEFAULT_LOGO_URL)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-600 hover:text-brand-700 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Restaurar Logo Oficial
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Políticas de Operación & Tributarias */}
        <div className="glass-card p-6 border border-slate-200/80 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <ShieldCheck className="w-5 h-5 text-brand-600" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Políticas de Integridad & Impuestos
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Tarifa IVA por Defecto
              </label>
              <select
                value={ivaRate}
                onChange={(e) => setIvaRate(parseFloat(e.target.value))}
                className="input-field max-w-xs"
              >
                <option value={15.0}>15% (Tarifa General Vigente)</option>
                <option value={0.0}>0% (Exento)</option>
              </select>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowNegative}
                  onChange={(e) => setAllowNegative(e.target.checked)}
                  className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200 block">
                    Permitir ventas con stock negativo
                  </span>
                  <span className="text-slate-500 text-[11px]">
                    Desactivado por defecto. Bloquea transacciones cuando la existencia física en Kardex sea insuficiente.
                  </span>
                </div>
              </label>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireSupervisor}
                  onChange={(e) => setRequireSupervisor(e.target.checked)}
                  className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200 block">
                    Requerir supervisor para descuentos superiores al 5%
                  </span>
                  <span className="text-slate-500 text-[11px]">
                    Protege el margen comercial ante aplicaciones de descuento manuales en el punto de venta.
                  </span>
                </div>
              </label>
            </div>
          </div>
        </div>

        {hasPermission('system_settings') && (
          <div className="flex justify-end">
            <Button type="submit" size="lg" icon={<Save className="w-4 h-4" />}>
              Guardar Configuración
            </Button>
          </div>
        )}
      </form>

      {/* Sección Multi-Organización y Reinicio en 0 ("Nueva Tienda") — EXCLUSIVO MATRIZ (ERP / POS Ecuador - MATRIZ-001) */}
      {isMasterAdmin && hasPermission('system_settings') && (
        <div className="glass-card p-6 border border-rose-200/80 dark:border-rose-900/50 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                <StoreIcon className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Nueva Tienda • Reinicio en 0 & Organizaciones Independientes
                  </h2>
                  <Badge variant="info">SOLO MATRIZ-001</Badge>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Panel exclusivo de tu organización principal. Reinicia una tienda en 0, crea organizaciones aisladas o elimina las que ya no necesites.
                </p>
              </div>
            </div>
          </div>

          {/* Resumen de registros en la tienda activa */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Ventas</span>
              <span className="text-base font-black font-mono text-slate-900 dark:text-white">{sales.length}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Productos</span>
              <span className="text-base font-black font-mono text-slate-900 dark:text-white">{products.length}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Proveedores</span>
              <span className="text-base font-black font-mono text-slate-900 dark:text-white">{suppliers.length}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Visitas</span>
              <span className="text-base font-black font-mono text-slate-900 dark:text-white">{visits.length}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Turnos Caja</span>
              <span className="text-base font-black font-mono text-slate-900 dark:text-white">{cashSessions.length}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="danger"
              icon={<Trash2 className="w-4 h-4" />}
              onClick={() => openNewStoreModal('reset_zero')}
            >
              Nueva Tienda (Borrar datos y dejar en 0)
            </Button>

            <Button
              type="button"
              variant="outline"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => openNewStoreModal('create_org')}
            >
              Crear Otra Organización en 0 (Multi-Tienda)
            </Button>
          </div>

          {/* Listado de Organizaciones / Tiendas registradas (con botón Entrar y Eliminar) */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-brand-600" />
                Organizaciones / Tiendas Activas ({stores.length})
              </h3>
              <span className="text-[11px] text-slate-400">
                Cada organización mantiene su inventario, ventas, caja y usuarios totalmente aislados.
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {stores.map((st) => {
                const isActive = st.id === activeStoreId;
                const isPrimaryMatriz = st.id === DEFAULT_STORE_ID;
                const usersCount = profiles.filter(
                  (p) => (p.store_id || DEFAULT_STORE_ID) === st.id
                ).length;
                const suspState = isStoreEffectivelySuspended(st);
                const daysLeft = !isPrimaryMatriz ? getDaysRemaining(st.auto_deactivate_at) : null;
                return (
                  <div
                    key={st.id}
                    className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      suspState.suspended
                        ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900'
                        : isActive
                        ? 'bg-brand-50/50 dark:bg-brand-950/30 border-brand-300 dark:border-brand-800'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                          {st.name}
                        </span>
                        {isPrimaryMatriz && <Badge variant="success">MATRIZ</Badge>}
                        {isActive && <Badge variant="info">EN VISTA</Badge>}
                        {!isPrimaryMatriz &&
                          (suspState.suspended ? (
                            <Badge variant="danger">
                              {suspState.expiredBySchedule ? 'VENCIDA (AUTO)' : 'DESACTIVADA'}
                            </Badge>
                          ) : daysLeft !== null ? (
                            <Badge variant={daysLeft <= 3 ? 'danger' : 'warning'}>
                              ACTIVA · {daysLeft === 0 ? 'Vence hoy' : `${daysLeft}d restantes`}
                            </Badge>
                          ) : (
                            <Badge variant="success">ACTIVA</Badge>
                          ))}
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {st.code} • RUC: {st.ruc}
                        {!isPrimaryMatriz && st.auto_deactivate_at && (
                          <span> · Corte: {new Date(st.auto_deactivate_at).toLocaleDateString('es-EC')}</span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Users className="w-3 h-3" /> {usersCount} usuario{usersCount === 1 ? '' : 's'} asignado{usersCount === 1 ? '' : 's'}
                      </p>
                      {!isPrimaryMatriz && st.announcement_enabled && st.announcement_text && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-2 py-1 rounded-md flex items-center gap-1.5 max-w-xl">
                          <Megaphone className="w-3 h-3 shrink-0" />
                          <span className="truncate">{st.announcement_text}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {!isPrimaryMatriz && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            icon={<Megaphone className="w-3.5 h-3.5" />}
                            onClick={() => openControlModal(st)}
                            title={`Configurar anuncio, prueba o corte programado de "${st.name}"`}
                          >
                            Anuncio / Plan
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={suspState.suspended ? 'primary' : 'secondary'}
                            icon={<Power className="w-3.5 h-3.5" />}
                            onClick={() => {
                              const reactivating = suspState.suspended;
                              void updateStoreControl(st.id, {
                                is_active: reactivating,
                                // Si estaba vencida por fecha y la reactivas manualmente, limpiar fecha vencida
                                ...(reactivating && suspState.expiredBySchedule ? { auto_deactivate_at: null } : {}),
                              });
                            }}
                            title={
                              suspState.suspended
                                ? `Reactivar organización "${st.name}"`
                                : `Desactivar organización "${st.name}" por falta de pago`
                            }
                          >
                            {suspState.suspended ? 'Activar' : 'Desactivar'}
                          </Button>
                        </>
                      )}

                      {!isActive ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          icon={<ArrowRightLeft className="w-3.5 h-3.5" />}
                          onClick={() => setActiveStore(st.id)}
                        >
                          Entrar
                        </Button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 px-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                        </span>
                      )}

                      {!isPrimaryMatriz && (
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          icon={<Trash2 className="w-3.5 h-3.5" />}
                          onClick={() => {
                            setDeleteOrgUsers(true);
                            setStoreToDelete(st);
                          }}
                          title={`Eliminar organización "${st.name}"`}
                        >
                          Eliminar
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Panel de Anuncios Masivos para Demás Organizaciones (Prueba 15 días / Mensualidad) */}
          <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Megaphone className="w-4 h-4 text-amber-500" />
                  Anuncios para las Demás Organizaciones (Prueba 15 días / Mensualidad)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Publica un aviso visible en la barra superior de todas las demás tiendas (o personalízalo por tienda con el botón &ldquo;Anuncio / Plan&rdquo;).
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setBroadcastText(DEFAULT_TRIAL_15_TEXT);
                    setBroadcastType('warning');
                    setBroadcastScheduleDays('15');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-bold cursor-pointer transition-colors"
                >
                  Plantilla: 15 días de prueba
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBroadcastText(
                      'Recordatorio: tu mensualidad está próxima a vencer. Realiza el pago para mantener tu organización activa sin interrupciones.'
                    );
                    setBroadcastType('info');
                    setBroadcastScheduleDays('');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[11px] font-bold cursor-pointer transition-colors"
                >
                  Plantilla: Recordatorio de pago
                </button>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
              <textarea
                rows={2}
                value={broadcastText}
                onChange={(e) => setBroadcastText(e.target.value)}
                placeholder="Ej: Tienes 15 días de prueba gratuita..."
                className="input-field"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Color / Tipo de Anuncio
                  </label>
                  <select
                    value={broadcastType}
                    onChange={(e) => setBroadcastType(e.target.value as 'info' | 'warning' | 'danger')}
                    className="input-field"
                  >
                    <option value="warning">Aviso / Prueba (Ámbar)</option>
                    <option value="info">Informativo (Azul)</option>
                    <option value="danger">Urgente / Próximo Corte (Rojo)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Programar Desactivación Automática (opcional)
                  </label>
                  <select
                    value={broadcastScheduleDays}
                    onChange={(e) => setBroadcastScheduleDays(e.target.value)}
                    className="input-field"
                  >
                    <option value="">Mantener fecha actual de cada tienda</option>
                    <option value="15">Desactivar automáticamente en 15 días (Prueba)</option>
                    <option value="30">Desactivar automáticamente en 30 días (Mensualidad)</option>
                    <option value="7">Desactivar automáticamente en 7 días</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  icon={<Megaphone className="w-3.5 h-3.5" />}
                  isLoading={isBroadcasting}
                  onClick={() => void handleBroadcastAnnouncement(true)}
                >
                  Publicar Anuncio en Otras Organizaciones
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={isBroadcasting}
                  onClick={() => void handleBroadcastAnnouncement(false)}
                >
                  Ocultar Anuncio en Todas
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal "Nueva Tienda": Reiniciar en 0 o Crear Otra Organización Aislada (solo Matriz) */}
      {isMasterAdmin && hasPermission('system_settings') && (
        <Modal
        isOpen={isNewStoreModalOpen}
        onClose={() => !isProcessingNewStore && setIsNewStoreModalOpen(false)}
        title="Nueva Tienda — Inicio en 0"
        subtitle="Reinicia la tienda actual borrando todos sus movimientos, o crea una nueva organización independiente"
        maxWidth="2xl"
      >
        <div className="space-y-5 py-1 text-xs">
          {/* Selector de Modo */}
          {isMasterAdmin && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setModalMode('reset_zero')}
                className={`py-2 px-3 rounded-lg font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  modalMode === 'reset_zero'
                    ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reiniciar Tienda Actual en 0
              </button>
              <button
                type="button"
                onClick={() => setModalMode('create_org')}
                className={`py-2 px-3 rounded-lg font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  modalMode === 'create_org'
                    ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                Crear Otra Organización (en 0)
              </button>
            </div>
          )}

          {modalMode === 'reset_zero' ? (
            <form onSubmit={handleConfirmResetToZero} className="space-y-4">
              <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1.5 text-rose-900 dark:text-rose-200">
                  <p className="font-bold text-sm">
                    Se eliminarán todos los datos de "{settings.store_name}" ({totalRecordsInCurrentStore} registros principales)
                  </p>
                  <p className="text-[11px] leading-relaxed">
                    Esta acción borrará permanentemente: <strong>ventas, tickets, caja y turnos, movimientos de caja, productos, Kardex, proveedores, visitas, incidencias, devoluciones, reposiciones, órdenes de compra, clientes (excepto Consumidor Final), comprobantes SRI y auditoría</strong>.
                  </p>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                    Se conservarán intactos los usuarios de acceso, categorías base y las demás organizaciones.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Nuevo Nombre Comercial (opcional)"
                  placeholder={settings.store_name}
                  value={resetRenameStore}
                  onChange={(e) => setResetRenameStore(e.target.value)}
                />
                <Input
                  label="Nuevo RUC (opcional)"
                  placeholder={settings.ruc}
                  value={resetNewRuc}
                  onChange={(e) => setResetNewRuc(e.target.value)}
                />
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                  Confirmación de seguridad: escribe <span className="font-mono text-rose-600">NUEVA TIENDA</span>
                </label>
                <input
                  type="text"
                  value={resetConfirmText}
                  onChange={(e) => setResetConfirmText(e.target.value)}
                  placeholder="NUEVA TIENDA"
                  className="input-field font-mono font-bold uppercase"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsNewStoreModalOpen(false)}
                  disabled={isProcessingNewStore}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="danger"
                  icon={<Trash2 className="w-4 h-4" />}
                  isLoading={isProcessingNewStore}
                  disabled={resetConfirmText.trim().toUpperCase() !== 'NUEVA TIENDA'}
                >
                  Borrar Todo y Dejar en 0
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleConfirmCreateOrg} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 text-blue-900 dark:text-blue-200 text-[11px] leading-relaxed">
                <strong>Aislamiento Total Multi-Tienda:</strong> Crea una organización nueva completamente en <strong>0</strong> sin tocar los datos de tu tienda actual. Los usuarios que asignes a esta nueva organización solo verán su propia tienda y nunca podrán ver ventas, productos, clientes ni caja de otras tiendas.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Nombre Comercial de la Nueva Tienda *"
                  placeholder="Ej: Mini Market Sucursal Norte"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  required
                />
                <Input
                  label="RUC (13 dígitos) *"
                  placeholder="1790098765001"
                  value={orgRuc}
                  onChange={(e) => setOrgRuc(e.target.value)}
                  required
                />
                <Input
                  label="Razón Social"
                  placeholder="Ej: COMERCIAL NORTE S.A."
                  value={orgTradeName}
                  onChange={(e) => setOrgTradeName(e.target.value)}
                />
                <Input
                  label="Teléfono"
                  placeholder="099..."
                  value={orgPhone}
                  onChange={(e) => setOrgPhone(e.target.value)}
                />
                <Input
                  label="Dirección"
                  placeholder="Ciudad, Calle principal..."
                  value={orgAddress}
                  onChange={(e) => setOrgAddress(e.target.value)}
                />
                <Input
                  label="Correo de la Tienda"
                  type="email"
                  placeholder="tienda2@empresa.ec"
                  value={orgEmail}
                  onChange={(e) => setOrgEmail(e.target.value)}
                />
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createInitialAdmin}
                    onChange={(e) => setCreateInitialAdmin(e.target.checked)}
                    className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    Crear usuario Administrador exclusivo para esta nueva tienda
                  </span>
                </label>

                {createInitialAdmin && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <Input
                      label="Nombre Completo del Usuario *"
                      placeholder="Ej: María López"
                      value={adminFullName}
                      onChange={(e) => setAdminFullName(e.target.value)}
                      required={createInitialAdmin}
                    />
                    <Input
                      label="Correo de Acceso *"
                      type="email"
                      placeholder="admin@tiendanorte.com"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      required={createInitialAdmin}
                    />
                    <div className="relative">
                      <Input
                        label="Contraseña Inicial *"
                        type={showAdminPass ? 'text' : 'password'}
                        placeholder="Mínimo 6 caracteres"
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        required={createInitialAdmin}
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPass(!showAdminPass)}
                        className="absolute right-3 top-7 text-slate-400 hover:text-slate-600 p-1"
                      >
                        {showAdminPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <Input
                      label="Teléfono del Usuario"
                      placeholder="099..."
                      value={adminPhone}
                      onChange={(e) => setAdminPhone(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={switchToCreatedOrg}
                  onChange={(e) => setSwitchToCreatedOrg(e.target.checked)}
                  className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Cambiar mi vista inmediatamente a esta nueva tienda al crearla
                </span>
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsNewStoreModalOpen(false)}
                  disabled={isProcessingNewStore}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  icon={<Plus className="w-4 h-4" />}
                  isLoading={isProcessingNewStore}
                >
                  Crear Nueva Organización en 0
                </Button>
              </div>
            </form>
          )}
        </div>
        </Modal>
      )}

      {/* Modal Control de Anuncio, Prueba & Desactivación Programada por Organización (solo Matriz) */}
      {isMasterAdmin && controlStore && (
        <Modal
          isOpen={!!controlStore}
          onClose={() => !isSavingControl && setControlStore(null)}
          title={`Control de Plan y Anuncio: ${controlStore.name}`}
          subtitle={`${controlStore.code} • RUC: ${controlStore.ruc}`}
          maxWidth="2xl"
        >
          <form onSubmit={handleSaveStoreControl} className="space-y-4 py-1 text-xs">
            {/* Estado Activa / Suspendida */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Power className="w-4 h-4 text-brand-600" />
                    Estado de Acceso de la Organización
                  </span>
                  <p className="text-[11px] text-slate-500">
                    Si la desactivas, sus usuarios quedarán bloqueados inmediatamente hasta que vuelvas a activarla.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCtrlActive(!ctrlActive)}
                  className={`px-3.5 py-1.5 rounded-lg font-extrabold text-xs cursor-pointer transition-colors ${
                    ctrlActive
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-rose-600 text-white hover:bg-rose-700'
                  }`}
                >
                  {ctrlActive ? 'ACTIVA' : 'DESACTIVADA'}
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mensaje mostrado si está desactivada o vencida
                </label>
                <input
                  type="text"
                  value={ctrlSuspensionReason}
                  onChange={(e) => setCtrlSuspensionReason(e.target.value)}
                  className="input-field"
                  placeholder="Ej: Mensualidad pendiente de pago. Comuníquese al 099..."
                />
              </div>
            </div>

            {/* Desactivación Programada */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4 text-amber-600" />
                  Desactivación Automática Programada
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCtrlAutoDeactivateLocal(addDaysToLocalInput(15));
                      setCtrlActive(true);
                      setCtrlAnnouncementEnabled(true);
                      if (!ctrlAnnouncementText.trim()) setCtrlAnnouncementText(DEFAULT_TRIAL_15_TEXT);
                    }}
                    className="px-2 py-1 rounded bg-amber-100 hover:bg-amber-200 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[11px] font-bold cursor-pointer"
                  >
                    +15 días (Prueba)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCtrlAutoDeactivateLocal(addDaysToLocalInput(30));
                      setCtrlActive(true);
                    }}
                    className="px-2 py-1 rounded bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold cursor-pointer"
                  >
                    +30 días (Mensualidad)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCtrlAutoDeactivateLocal(addDaysToLocalInput(7));
                      setCtrlActive(true);
                    }}
                    className="px-2 py-1 rounded bg-blue-100 hover:bg-blue-200 dark:bg-blue-950 text-blue-800 dark:text-blue-300 text-[11px] font-bold cursor-pointer"
                  >
                    +7 días
                  </button>
                  <button
                    type="button"
                    onClick={() => setCtrlAutoDeactivateLocal('')}
                    className="px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                  >
                    Sin vencimiento
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  Fecha y hora exacta de desactivación automática
                </label>
                <input
                  type="datetime-local"
                  value={ctrlAutoDeactivateLocal}
                  onChange={(e) => setCtrlAutoDeactivateLocal(e.target.value)}
                  className="input-field font-mono"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Cuando llegue esta fecha y hora, la organización se bloqueará automáticamente hasta que extiendas la fecha o la reactives.
                </p>
              </div>
            </div>

            {/* Anuncio personalizado */}
            <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/60 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-900 dark:text-white">
                  <input
                    type="checkbox"
                    checked={ctrlAnnouncementEnabled}
                    onChange={(e) => setCtrlAnnouncementEnabled(e.target.checked)}
                    className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                  />
                  <Megaphone className="w-4 h-4 text-amber-600" />
                  Mostrar anuncio en la barra superior de esta organización
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setCtrlAnnouncementEnabled(true);
                    setCtrlAnnouncementText(DEFAULT_TRIAL_15_TEXT);
                    setCtrlAnnouncementType('warning');
                  }}
                  className="text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
                >
                  Usar aviso &ldquo;15 días de prueba&rdquo;
                </button>
              </div>

              <textarea
                rows={2}
                value={ctrlAnnouncementText}
                onChange={(e) => setCtrlAnnouncementText(e.target.value)}
                placeholder="Ej: Tienes 15 días de prueba gratuita..."
                className="input-field"
              />

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Estilo del banner de anuncio
                </label>
                <select
                  value={ctrlAnnouncementType}
                  onChange={(e) => setCtrlAnnouncementType(e.target.value as 'info' | 'warning' | 'danger')}
                  className="input-field max-w-xs"
                >
                  <option value="warning">Aviso / Prueba (Ámbar)</option>
                  <option value="info">Informativo (Azul)</option>
                  <option value="danger">Urgente / Corte próximo (Rojo)</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setControlStore(null)}
                disabled={isSavingControl}
              >
                Cancelar
              </Button>
              <Button type="submit" icon={<Save className="w-4 h-4" />} isLoading={isSavingControl}>
                Guardar Control de Organización
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal de Confirmación para Eliminar Organización / Tienda (solo Matriz) */}
      {isMasterAdmin && storeToDelete && (
        <Modal
          isOpen={!!storeToDelete}
          onClose={() => !isDeletingOrg && setStoreToDelete(null)}
          title="Eliminar Organización / Tienda"
          subtitle="Esta acción eliminará permanentemente la organización y todos sus registros"
          maxWidth="md"
        >
          <div className="space-y-4 py-2 text-xs">
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-rose-900 dark:text-rose-200">
                <p className="font-bold text-sm">
                  ¿Eliminar definitivamente "{storeToDelete.name}"?
                </p>
                <p className="font-mono text-[11px] text-rose-700 dark:text-rose-300">
                  {storeToDelete.code} • RUC: {storeToDelete.ruc}
                </p>
                <p className="text-[11px] leading-relaxed">
                  Se borrarán todas sus ventas, caja y turnos, productos, Kardex, proveedores, visitas, clientes y configuración. Tu organización Matriz (MATRIZ-001) y las demás tiendas no se verán afectadas.
                </p>
              </div>
            </div>

            {(() => {
              const assignedCount = profiles.filter((p) => p.store_id === storeToDelete.id).length;
              return assignedCount > 0 ? (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deleteOrgUsers}
                    onChange={(e) => setDeleteOrgUsers(e.target.checked)}
                    className="rounded border-slate-300 text-rose-600 focus:ring-rose-500 mt-0.5"
                  />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block">
                      Eliminar también los {assignedCount} usuario{assignedCount === 1 ? '' : 's'} exclusivo{assignedCount === 1 ? '' : 's'} de esta tienda
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Recomendado: revoca inmediatamente sus credenciales de acceso al sistema.
                    </span>
                  </div>
                </label>
              ) : null;
            })()}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setStoreToDelete(null)}
                disabled={isDeletingOrg}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                icon={<Trash2 className="w-4 h-4" />}
                isLoading={isDeletingOrg}
                onClick={async () => {
                  setIsDeletingOrg(true);
                  try {
                    await deleteStore(storeToDelete.id, { deleteAssignedUsers: deleteOrgUsers });
                    setStoreToDelete(null);
                  } finally {
                    setIsDeletingOrg(false);
                  }
                }}
              >
                Sí, Eliminar Organización
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
