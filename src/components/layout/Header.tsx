import React, { useState, useRef, useEffect } from 'react';
import {
  Bell,
  Search,
  Sun,
  Moon,
  LogOut,
  UserCheck,
  Building2,
  ShoppingCart,
  Truck,
  CheckCircle2,
  AlertTriangle,
  Menu,
  ChevronDown,
  Shield,
  Settings,
  Check,
  Plus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { DEFAULT_LOGO_URL } from '../../lib/databaseState';
import { ROLE_LABELS } from '../../types/auth';
import { clsx } from 'clsx';

interface HeaderProps {
  onOpenSearch: () => void;
  onNavigate: (route: string) => void;
  onToggleMobileMenu?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenSearch, onNavigate, onToggleMobileMenu }) => {
  const { user, logout, isMasterAdmin } = useAuth();
  const { settings, stores, activeStoreId, setActiveStore, notifications, markNotificationAsRead } = useStore();

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return document.documentElement.classList.contains('dark') ||
      window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isRoleMenuOpen, setIsRoleMenuOpen] = useState(false);
  const [isStoreMenuOpen, setIsStoreMenuOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const roleRef = useRef<HTMLDivElement>(null);
  const storeRef = useRef<HTMLDivElement>(null);

  // Alternar modo oscuro
  const toggleDarkMode = () => {
    const next = !darkMode;
    setDarkMode(next);
    if (next) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  // Cerrar dropdowns al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
      if (roleRef.current && !roleRef.current.contains(e.target as Node)) {
        setIsRoleMenuOpen(false);
      }
      if (storeRef.current && !storeRef.current.contains(e.target as Node)) {
        setIsStoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadNotifs = notifications.filter((n) => !n.is_read);

  return (
    <header className="min-h-14 pt-[env(safe-area-inset-top,0px)] px-3 sm:px-6 bg-white dark:bg-[#0c1322] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 z-30 transition-colors shadow-subtle">
      {/* Botón menú móvil + Local / Sucursal y Búsqueda */}
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
        {/* Botón menú hamburguesa en móviles */}
        <button
          onClick={onToggleMobileMenu}
          className="lg:hidden p-2.5 text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-all shrink-0 active:scale-95 flex items-center justify-center border border-slate-200/80 dark:border-slate-700 shadow-xs"
          title="Abrir menú de opciones"
        >
          <Menu className="w-5 h-5 text-slate-900 dark:text-white" />
        </button>

        {/* Logo y título compacto en móvil */}
        <div className="flex lg:hidden items-center gap-1.5 shrink-0">
          <img
            src={settings.logo_url || DEFAULT_LOGO_URL}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = '/pwa-icon-512.png';
            }}
            alt="Logo Insignia"
            className="w-6 h-6 object-cover rounded bg-slate-900 p-0.5"
          />
          <span className="font-extrabold text-xs tracking-tight text-slate-900 dark:text-white sm:inline hidden">
            POS Ecuador
          </span>
        </div>

        <div className="hidden md:block relative" ref={storeRef}>
          {isMasterAdmin && stores.length > 1 ? (
            <>
              <button
                type="button"
                onClick={() => setIsStoreMenuOpen(!isStoreMenuOpen)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50/90 hover:bg-slate-100 dark:bg-slate-850/70 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
                title="Cambiar de organización / tienda"
              >
                <img
                  src={settings.logo_url || DEFAULT_LOGO_URL}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/pwa-icon-512.png';
                  }}
                  alt="Logo Insignia"
                  className="w-5 h-5 object-cover rounded bg-slate-900 p-0.5 shrink-0"
                />
                <Building2 className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
                <span className="font-semibold truncate max-w-[200px]">
                  {settings.store_name} ({settings.establishment_code})
                </span>
                <ChevronDown className={clsx('w-3.5 h-3.5 text-slate-400 transition-transform', isStoreMenuOpen && 'rotate-180')} />
              </button>

              {isStoreMenuOpen && (
                <div className="absolute left-0 mt-2 w-72 rounded-xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 p-1.5 z-50 animate-slide-up">
                  <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      Organizaciones / Tiendas ({stores.length})
                    </p>
                  </div>
                  <div className="py-1 max-h-60 overflow-y-auto space-y-0.5">
                    {stores.map((st) => {
                      const isActive = st.id === activeStoreId;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setActiveStore(st.id);
                            setIsStoreMenuOpen(false);
                          }}
                          className={clsx(
                            'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer',
                            isActive
                              ? 'bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300 font-bold'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          )}
                        >
                          <div className="min-w-0">
                            <p className="truncate">{st.name}</p>
                            <p className="text-[10px] text-slate-400 font-mono">
                              {st.code} • RUC: {st.ruc}
                            </p>
                          </div>
                          {isActive && <Check className="w-4 h-4 text-brand-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setIsStoreMenuOpen(false);
                        onNavigate('configuracion');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/30 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Gestionar / Crear Nueva Tienda</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50/90 dark:bg-slate-850/70 border border-slate-200/80 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
              <img
                src={settings.logo_url || DEFAULT_LOGO_URL}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/pwa-icon-512.png';
                }}
                alt="Logo Insignia"
                className="w-5 h-5 object-cover rounded bg-slate-900 p-0.5 shrink-0"
              />
              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="font-semibold truncate max-w-[220px]">{settings.store_name} ({settings.establishment_code})</span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold uppercase tracking-wider shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                SRI En Línea
              </span>
            </div>
          )}
        </div>

        {/* Botón Búsqueda Móvil Compacto */}
        <button
          onClick={onOpenSearch}
          className="sm:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          title="Buscar"
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Botón Búsqueda Desktop / Tablet */}
        <button
          onClick={onOpenSearch}
          className="hidden sm:flex items-center gap-2.5 px-3.5 h-8.5 rounded-lg bg-slate-50 dark:bg-slate-850/60 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs transition-colors border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 w-56 lg:w-72 shadow-2xs truncate"
        >
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="text-slate-500 truncate">Buscar producto, visita, venta...</span>
          <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-400 ml-auto shrink-0">
            Ctrl+K
          </kbd>
        </button>
      </div>

      {/* Acciones Rápidas y Menú de Perfil */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {/* Atajo: Nueva Venta */}
        <button
          onClick={() => onNavigate('pos')}
          className="hidden sm:inline-flex items-center gap-2 h-8.5 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-850 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold shadow-xs transition-all whitespace-nowrap shrink-0 active:scale-95 cursor-pointer border border-slate-950/20 dark:border-white/20 tracking-tight"
          title="Acceso directo a Punto de Venta (POS)"
        >
          <ShoppingCart className="w-3.5 h-3.5 shrink-0 stroke-[2.2]" />
          <span>Nueva Venta</span>
        </button>

        {/* Atajo: Registrar Visita */}
        <button
          onClick={() => onNavigate('visitas')}
          className="hidden md:inline-flex items-center gap-2 h-8.5 px-3.5 rounded-lg bg-white hover:bg-slate-50 dark:bg-slate-850 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-250 dark:border-slate-700 shadow-xs transition-all whitespace-nowrap shrink-0 active:scale-95 cursor-pointer tracking-tight"
          title="Registrar llegada o visita de proveedor"
        >
          <Truck className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 stroke-[2]" />
          <span>Registrar Visita</span>
        </button>

        {/* Notificaciones */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setIsNotifOpen(!isNotifOpen)}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors relative shrink-0 cursor-pointer"
            title="Notificaciones"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifs.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900 animate-pulse" />
            )}
          </button>

          {isNotifOpen && (
            <div className="absolute right-0 mt-2 w-[calc(100vw-1.5rem)] max-w-sm sm:w-96 rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 py-3 z-50 animate-slide-up">
              <div className="px-4 pb-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Notificaciones del Sistema
                </span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                  {unreadNotifs.length} nuevas
                </span>
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                {notifications.length > 0 ? (
                  notifications.slice(0, 6).map((n) => (
                    <div
                      key={n.id}
                      onClick={() => {
                        markNotificationAsRead(n.id);
                        if (n.link_url) {
                          onNavigate(n.link_url.replace('/', ''));
                          setIsNotifOpen(false);
                        }
                      }}
                      className={clsx(
                        'p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors',
                        !n.is_read && 'bg-brand-50/30 dark:bg-brand-950/20'
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        {n.type === 'warning' || n.type === 'danger' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-brand-500 shrink-0 mt-0.5" />
                        )}
                        <div className="flex-1 space-y-0.5">
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {n.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                            {n.message}
                          </p>
                          <span className="text-[10px] text-slate-400">
                            {new Date(n.created_at).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No hay notificaciones activas.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Toggle Dark Mode */}
        <button
          onClick={toggleDarkMode}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          title={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Separador vertical sutil */}
        <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-0.5 hidden sm:block" />

        {/* Menú Dropdown de Usuario / Perfil Corporativo */}
        <div className="relative" ref={roleRef}>
          <button
            onClick={() => setIsRoleMenuOpen(!isRoleMenuOpen)}
            className={clsx(
              "flex items-center gap-2.5 h-9 pl-1.5 pr-2.5 rounded-lg border text-xs transition-all cursor-pointer select-none shrink-0",
              isRoleMenuOpen
                ? "bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-600 shadow-xs ring-2 ring-slate-400/10"
                : "bg-white hover:bg-slate-50 dark:bg-slate-850 dark:hover:bg-slate-800 border-slate-200/90 dark:border-slate-750 text-slate-750 dark:text-slate-200 shadow-2xs"
            )}
            title="Opciones de cuenta y perfil"
          >
            <div className="w-6 h-6 rounded-md bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 flex items-center justify-center text-[11px] font-bold shadow-xs shrink-0 tracking-tight">
              {user?.full_name ? user.full_name.charAt(0).toUpperCase() : 'A'}
            </div>
            <div className="text-left hidden sm:flex flex-col leading-tight">
              <span className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[130px] text-xs">
                {user?.full_name || 'Administrador'}
              </span>
              <span className="text-[10px] text-slate-400 font-medium tracking-tight">
                {user?.role ? ROLE_LABELS[user.role] : 'Administrador General'}
              </span>
            </div>
            <ChevronDown className={clsx("w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200", isRoleMenuOpen && "rotate-180")} />
          </button>

          {isRoleMenuOpen && (
            <div className="absolute right-0 mt-2 w-72 rounded-xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200/90 dark:border-slate-800 p-1.5 z-50 animate-slide-up">
              {/* Cabecera de Identidad Corporativa */}
              <div className="p-3 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-850/40 rounded-lg mb-1">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
                    {user?.full_name ? user.full_name.charAt(0).toUpperCase() : 'A'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {user?.full_name || 'Administrador Principal'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {user?.email || 'admin@sistema.ec'}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        <Shield className="w-2.5 h-2.5 text-slate-500" />
                        {user?.role ? ROLE_LABELS[user.role] : 'Administrador General'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Accesos de Navegación del Sistema */}
              <div className="py-1 space-y-0.5">
                <button
                  onClick={() => {
                    setIsRoleMenuOpen(false);
                    onNavigate('configuracion');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors text-left cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Configuración del Sistema</span>
                </button>

                <button
                  onClick={() => {
                    setIsRoleMenuOpen(false);
                    onNavigate('usuarios');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors text-left cursor-pointer"
                >
                  <UserCheck className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Gestión de Usuarios y Accesos</span>
                </button>
              </div>


              {/* Botón Cerrar Sesión Formal */}
              <div className="pt-1 border-t border-slate-100 dark:border-slate-800 px-1 mt-1">
                <button
                  onClick={async () => {
                    setIsRoleMenuOpen(false);
                    await logout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer text-left"
                >
                  <LogOut className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>Cerrar Sesión</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
