import React, { useState, useEffect } from 'react';
import { useStore } from '../../context/StoreContext';
import { useAuth } from '../../context/AuthContext';
import { Store } from '../../types/database';
import { DEFAULT_LOGO_URL, DEFAULT_STORE_ID } from '../../lib/databaseState';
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
} from 'lucide-react';
import { toast } from 'sonner';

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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {stores.map((st) => {
                const isActive = st.id === activeStoreId;
                const isPrimaryMatriz = st.id === DEFAULT_STORE_ID || st.code === 'MATRIZ-001';
                const usersCount = profiles.filter(
                  (p) => (p.store_id || DEFAULT_STORE_ID) === st.id
                ).length;
                return (
                  <div
                    key={st.id}
                    className={`p-4 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                      isActive
                        ? 'bg-brand-50/50 dark:bg-brand-950/30 border-brand-300 dark:border-brand-800'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                          {st.name}
                        </span>
                        {isPrimaryMatriz && <Badge variant="success">MATRIZ</Badge>}
                        {isActive && <Badge variant="info">EN VISTA</Badge>}
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {st.code} • RUC: {st.ruc}
                      </p>
                      <p className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Users className="w-3 h-3" /> {usersCount} usuario{usersCount === 1 ? '' : 's'} asignado{usersCount === 1 ? '' : 's'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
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
