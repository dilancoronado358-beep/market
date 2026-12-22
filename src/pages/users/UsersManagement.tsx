import React, { useState, useMemo } from 'react';
import { useStore } from '../../context/StoreContext';
import { useAuth } from '../../context/AuthContext';
import { UserProfile, UserRole } from '../../types/database';
import { ROLE_LABELS } from '../../types/auth';
import { DataTable, Column } from '../../components/common/DataTable';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Input } from '../../components/common/Input';
import {
  Plus,
  UserX,
  UserCheck,
  Eye,
  EyeOff,
  Trash2,
  AlertTriangle,
  Building2,
  Store as StoreIcon,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { db, DEFAULT_STORE_ID } from '../../lib/databaseState';

export const UsersManagement: React.FC = () => {
  const { profiles, stores, activeStoreId, deleteProfile, createStore, updateProfileStore } = useStore();
  const { user, hasPermission, isMasterAdmin } = useAuth();

  const [isNewUserModalOpen, setIsNewUserModalOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Filtro de organización para Administrador Maestro
  const [storeFilter, setStoreFilter] = useState<string>('todas');

  // Formulario de Nuevo Usuario
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('cajero');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('demo123456');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedStoreId, setSelectedStoreId] = useState<string>(
    user?.store_id || activeStoreId || DEFAULT_STORE_ID
  );

  // Creación rápida de nueva organización (en 0) desde el mismo modal de usuario
  const [createNewOrgInline, setCreateNewOrgInline] = useState(false);
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgRuc, setNewOrgRuc] = useState('');
  const [newOrgAddress, setNewOrgAddress] = useState('Ecuador');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const userStoreId = user?.store_id || DEFAULT_STORE_ID;

  // Aislamiento estricto: un administrador de otra tienda SOLO ve los usuarios de su propia tienda
  const visibleProfiles = useMemo(() => {
    if (!isMasterAdmin) {
      return profiles.filter((p) => (p.store_id || DEFAULT_STORE_ID) === userStoreId);
    }
    if (storeFilter === 'todas') return profiles;
    return profiles.filter((p) => (p.store_id || DEFAULT_STORE_ID) === storeFilter);
  }, [profiles, isMasterAdmin, userStoreId, storeFilter]);

  const openCreateModal = () => {
    setFullName('');
    setEmail('');
    setRole('cajero');
    setPhone('');
    setPassword('demo123456');
    setCreateNewOrgInline(false);
    setNewOrgName('');
    setNewOrgRuc('');
    setNewOrgAddress('Ecuador');
    setSelectedStoreId(isMasterAdmin ? activeStoreId || DEFAULT_STORE_ID : userStoreId);
    setIsNewUserModalOpen(true);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) {
      toast.error('Nombre y correo son obligatorios');
      return;
    }
    if (!password || password.length < 6) {
      toast.error('La contraseña debe tener al menos 6 caracteres');
      return;
    }

    let targetStoreId = isMasterAdmin ? selectedStoreId || DEFAULT_STORE_ID : userStoreId;

    if (isMasterAdmin && createNewOrgInline) {
      if (!newOrgName.trim()) {
        toast.error('Indica el nombre de la nueva tienda / organización');
        return;
      }
      if (!newOrgRuc.trim()) {
        toast.error('Indica el RUC de la nueva organización');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (isMasterAdmin && createNewOrgInline) {
        const created = await createStore(
          {
            name: newOrgName.trim(),
            trade_name: newOrgName.trim().toUpperCase(),
            ruc: newOrgRuc.trim(),
            address: newOrgAddress.trim() || 'Ecuador',
            email: email.trim(),
          },
          { switchToNew: false }
        );
        targetStoreId = created.store.id;
      }

      const result = await db.createProfile({
        full_name: fullName.trim(),
        email: email.trim(),
        role,
        phone: phone.trim(),
        password,
        store_id: targetStoreId,
      });

      if (!result.success) {
        toast.error(result.error || 'Error al crear usuario.');
        return;
      }

      const targetStore = db.getStoreById(targetStoreId);
      toast.success(
        `Usuario "${fullName.trim()}" creado con rol ${ROLE_LABELS[role]} en "${targetStore?.name || 'Organización'}".`
      );
      setIsNewUserModalOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleUserStatus = async (targetUser: UserProfile) => {
    if (targetUser.id === user?.id) {
      toast.error('No puedes desactivar tu propia cuenta activa.');
      return;
    }

    const newStatus = !targetUser.is_active;
    await db.updateProfileStatus(targetUser.id, newStatus, {
      id: user?.id || 'usr-admin',
      name: user?.full_name || 'Administrador',
    });
    toast.success(`Cuenta de ${targetUser.full_name} ${newStatus ? 'activada' : 'desactivada'}.`);
  };

  const columns: Column<UserProfile>[] = [
    {
      key: 'full_name',
      header: 'Nombre Completo / Correo',
      sortable: true,
      render: (u) => (
        <div>
          <span className="font-bold text-slate-900 dark:text-white text-xs block">
            {u.full_name}
          </span>
          <span className="text-[11px] text-slate-400 font-mono">
            {u.email}
          </span>
        </div>
      ),
    },
    {
      key: 'store_name',
      header: 'Organización / Tienda',
      sortable: true,
      render: (u) => {
        const stId = u.store_id || DEFAULT_STORE_ID;
        const st = stores.find((s) => s.id === stId);
        const isDefault = stId === DEFAULT_STORE_ID;
        const isSelf = u.id === user?.id;

        if (isMasterAdmin && !isSelf && stores.length > 1) {
          return (
            <select
              aria-label={`Cambiar organización de ${u.full_name}`}
              value={stId}
              onChange={(e) => {
                const nextStoreId = e.target.value;
                if (nextStoreId && nextStoreId !== stId) {
                  void updateProfileStore(u.id, nextStoreId);
                }
              }}
              className={`px-2 py-1 rounded-md text-[11px] font-bold border cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                isDefault
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
              }`}
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          );
        }

        return (
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                isDefault
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
              }`}
            >
              <Building2 className="w-3 h-3 shrink-0" />
              {st?.name || u.store_name || 'ERP / POS Ecuador'}
            </span>
          </div>
        );
      },
    },
    {
      key: 'role',
      header: 'Rol Asignado',
      sortable: true,
      render: (u) => (
        <span className="font-semibold text-xs text-brand-600 dark:text-brand-400">
          {ROLE_LABELS[u.role] || u.role}
        </span>
      ),
    },
    {
      key: 'is_active',
      header: 'Estado',
      sortable: true,
      render: (u) => (
        <Badge variant={u.is_active ? 'success' : 'danger'}>
          {u.is_active ? 'ACTIVO' : 'INACTIVO'}
        </Badge>
      ),
    },
    {
      key: 'created_at',
      header: 'Fecha Registro',
      sortable: true,
      render: (u) => (
        <span className="text-xs text-slate-500">
          {new Date(u.created_at).toLocaleDateString('es-EC')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Acciones',
      render: (u) => {
        const isSelf = u.id === user?.id;
        return (
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant={u.is_active ? 'secondary' : 'primary'}
              icon={u.is_active ? <UserX className="w-3.5 h-3.5 text-amber-500" /> : <UserCheck className="w-3.5 h-3.5" />}
              onClick={() => toggleUserStatus(u)}
              disabled={isSelf}
              title={isSelf ? 'No puedes desactivar tu propia cuenta activa' : (u.is_active ? 'Desactivar cuenta' : 'Activar cuenta')}
            >
              {u.is_active ? 'Desactivar' : 'Activar'}
            </Button>
            <Button
              size="sm"
              variant="danger"
              icon={<Trash2 className="w-3.5 h-3.5" />}
              onClick={() => setUserToDelete(u)}
              disabled={isSelf}
              title={isSelf ? 'No puedes eliminar tu propia cuenta en sesión' : 'Eliminar usuario permanentemente'}
            >
              Eliminar
            </Button>
          </div>
        );
      },
    },
  ];

  const currentOrgForNonMaster = stores.find((s) => s.id === userStoreId);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Usuarios, Roles & Organizaciones
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isMasterAdmin
              ? 'Crea usuarios asignados a distintas tiendas/organizaciones: cada tienda opera en 0 y completamente aislada.'
              : `Administración de usuarios exclusivos de "${currentOrgForNonMaster?.name || 'tu tienda'}".`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isMasterAdmin && stores.length > 1 && (
            <select
              aria-label="Filtrar por organización"
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <option value="todas">Todas las organizaciones ({stores.length})</option>
              {stores.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name} ({st.code})
                </option>
              ))}
            </select>
          )}

          {hasPermission('manage_users') && (
            <Button
              size="md"
              icon={<Plus className="w-4 h-4" />}
              onClick={openCreateModal}
            >
              Invitar / Crear Usuario
            </Button>
          )}
        </div>
      </div>

      <div className="glass-card p-6 border border-slate-200/80 dark:border-slate-800">
        <DataTable
          columns={columns}
          data={visibleProfiles}
          searchPlaceholder="Buscar por nombre, correo, rol u organización..."
          searchableKeys={['full_name', 'email', 'role', 'store_name']}
          emptyMessage="No se encontraron usuarios registrados en esta organización."
        />
      </div>

      {/* Modal Crear Usuario con Selección o Creación de Organización */}
      <Modal
        isOpen={isNewUserModalOpen}
        onClose={() => !isSubmitting && setIsNewUserModalOpen(false)}
        title="Crear Nuevo Usuario"
        subtitle="Asigne el rol, organización/tienda aislada y credenciales de acceso"
        maxWidth="2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsNewUserModalOpen(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button onClick={handleCreateUser} isLoading={isSubmitting}>
              Registrar Usuario
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateUser} className="space-y-4 py-2 text-xs">
          {/* Bloque de Organización / Tienda */}
          <div className="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/60 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-xs font-bold text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Organización / Tienda Asignada *
              </label>

              {isMasterAdmin && (
                <button
                  type="button"
                  onClick={() => setCreateNewOrgInline(!createNewOrgInline)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                >
                  <StoreIcon className="w-3.5 h-3.5" />
                  {createNewOrgInline ? 'Seleccionar tienda existente' : '+ Crear nueva organización (en 0)'}
                </button>
              )}
            </div>

            {isMasterAdmin ? (
              createNewOrgInline ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <Input
                    label="Nombre de la Nueva Tienda / Organización *"
                    placeholder="Ej: Market Sucursal Sur"
                    value={newOrgName}
                    onChange={(e) => setNewOrgName(e.target.value)}
                    required
                  />
                  <Input
                    label="RUC de la Nueva Tienda *"
                    placeholder="1790099988001"
                    value={newOrgRuc}
                    onChange={(e) => setNewOrgRuc(e.target.value)}
                    required
                  />
                  <div className="sm:col-span-2">
                    <Input
                      label="Dirección (opcional)"
                      placeholder="Quito, Av. Principal..."
                      value={newOrgAddress}
                      onChange={(e) => setNewOrgAddress(e.target.value)}
                    />
                  </div>
                </div>
              ) : (
                <select
                  aria-label="Organización o Tienda Asignada"
                  value={selectedStoreId}
                  onChange={(e) => setSelectedStoreId(e.target.value)}
                  className="input-field font-semibold"
                >
                  {stores.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.code} • RUC: {st.ruc})
                    </option>
                  ))}
                </select>
              )
            ) : (
              <div className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 font-bold text-slate-800 dark:text-slate-100">
                {currentOrgForNonMaster?.name || 'Tu Organización'} ({currentOrgForNonMaster?.code || 'TDA'})
              </div>
            )}

            <p className="text-[11px] text-indigo-900/80 dark:text-indigo-300 flex items-start gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
              <span>
                Este usuario operará únicamente dentro de su organización asignada. Si pertenece a una tienda nueva, verá el sistema completamente en <strong>0</strong> sin acceso a ventas, productos ni clientes de otras tiendas.
              </span>
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Nombre Completo *"
              placeholder="Ej: Lic. Elena Zambrano"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />

            <Input
              label="Correo Electrónico Corporativo *"
              type="email"
              placeholder="usuario@tiendanueva.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <div className="relative">
              <Input
                label="Contraseña de Acceso Inicial *"
                type={showPassword ? 'text' : 'password'}
                placeholder="Mínimo 6 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-7 text-slate-400 hover:text-slate-600 p-1"
                title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Rol del Sistema *
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="input-field"
              >
                <option value="administrador">Administrador de Tienda (Acceso Total en su Tienda)</option>
                <option value="gerente">Gerente Comercial</option>
                <option value="supervisor">Supervisor de Operaciones</option>
                <option value="cajero">Cajero / Punto de Venta</option>
                <option value="encargado_inventario">Encargado de Inventario / Bodega</option>
                <option value="responsable_compras">Responsable de Compras</option>
                <option value="auditor">Auditor y Control Interno</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <Input
                label="Teléfono Celular"
                placeholder="099..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <p className="text-[11px] text-slate-500 mt-1.5">
                Esta cuenta se registrará sincronizada directamente en Supabase Auth y permitirá el acceso inmediato a su organización.
              </p>
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal de Confirmación de Eliminación Permanente de Usuario */}
      {userToDelete && (
        <Modal
          isOpen={!!userToDelete}
          onClose={() => !isDeleting && setUserToDelete(null)}
          title="Confirmar Eliminación Permanente de Usuario"
          maxWidth="sm"
        >
          <div className="space-y-4 py-2">
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-900 dark:text-rose-200 space-y-1">
                <p className="font-bold text-sm">¿Estás seguro de eliminar este usuario?</p>
                <p>
                  El usuario <span className="font-bold">{userToDelete.full_name}</span> ({userToDelete.email}) será borrado permanentemente de la base de datos de Supabase.
                </p>
                <p className="text-[11px] text-rose-700 dark:text-rose-300">
                  Perderá inmediatamente el acceso a todos los módulos y funciones del sistema.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button
                variant="secondary"
                onClick={() => setUserToDelete(null)}
                disabled={isDeleting}
              >
                Cancelar
              </Button>
              <Button
                variant="danger"
                icon={<Trash2 className="w-4 h-4" />}
                isLoading={isDeleting}
                onClick={async () => {
                  setIsDeleting(true);
                  try {
                    await deleteProfile(userToDelete.id);
                    setUserToDelete(null);
                  } catch {
                    // El error ya es reportado por toast en StoreContext
                  } finally {
                    setIsDeleting(false);
                  }
                }}
              >
                Sí, Eliminar Usuario
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
