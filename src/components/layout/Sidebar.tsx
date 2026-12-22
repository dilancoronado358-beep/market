import React from 'react';
import {
  LayoutDashboard,
  Truck,
  ShoppingCart,
  Boxes,
  Package,
  Users2,
  FileSpreadsheet,
  Receipt,
  Wallet,
  FileCheck2,
  FileCode2,
  BarChart3,
  Mail,
  Zap,
  ShieldCheck,
  UserCog,
  Settings,
  ChevronLeft,
  ChevronRight,
  X,
  Smartphone,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { DEFAULT_LOGO_URL } from '../../lib/databaseState';
import { ROLE_LABELS } from '../../types/auth';
import { clsx } from 'clsx';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  permission?: import('../../types/auth').PermissionKey;
  badge?: string | number;
  highlight?: boolean;
}

interface SidebarProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentRoute,
  onNavigate,
  collapsed,
  onToggleCollapse,
  isMobileOpen = false,
  onCloseMobile,
}) => {
  const { user, hasPermission, logout } = useAuth();
  const { settings } = useStore();

  const navGroups: { group: string; items: NavItem[] }[] = [
    {
      group: 'Operaciones Clave',
      items: [
        { id: 'dashboard', label: 'Dashboard Ejecutivo', icon: <LayoutDashboard className="w-5 h-5" />, permission: 'view_dashboard' },
        { id: 'visitas', label: 'Visitas Proveedores', icon: <Truck className="w-5 h-5" />, permission: 'manage_visits', highlight: true },
        { id: 'pos', label: 'Punto de Venta (POS)', icon: <ShoppingCart className="w-5 h-5" />, permission: 'pos_sales' },
        { id: 'inventario', label: 'Inventario & Kardex', icon: <Boxes className="w-5 h-5" />, permission: 'view_inventory' },
        { id: 'productos', label: 'Catálogo Productos', icon: <Package className="w-5 h-5" />, permission: 'view_products' },
      ],
    },
    {
      group: 'Gestión Comercial',
      items: [
        { id: 'proveedores', label: 'Proveedores', icon: <Truck className="w-5 h-5" />, permission: 'view_suppliers' },
        { id: 'compras', label: 'Órdenes de Compra', icon: <FileSpreadsheet className="w-5 h-5" />, permission: 'view_purchases' },
        { id: 'ventas', label: 'Historial de Ventas', icon: <Receipt className="w-5 h-5" />, permission: 'view_reports' },
        { id: 'clientes', label: 'Clientes', icon: <Users2 className="w-5 h-5" />, permission: 'view_customers' },
      ],
    },
    {
      group: 'Caja & Facturación',
      items: [
        { id: 'caja', label: 'Caja & Turnos', icon: <Wallet className="w-5 h-5" />, permission: 'view_cash' },
        { id: 'docs-internos', label: 'Documentos Internos', icon: <FileCheck2 className="w-5 h-5" />, permission: 'view_internal_docs' },
        { id: 'sri', label: 'Facturación SRI', icon: <FileCode2 className="w-5 h-5" />, permission: 'sri_invoicing' },
      ],
    },
    {
      group: 'Administración & Control',
      items: [
        { id: 'reportes', label: 'Reportes & Métricas', icon: <BarChart3 className="w-5 h-5" />, permission: 'view_reports' },
        { id: 'correos', label: 'Centro de Correos', icon: <Mail className="w-5 h-5" />, permission: 'email_center' },
        { id: 'automatizaciones', label: 'Automatizaciones', icon: <Zap className="w-5 h-5" />, permission: 'automations' },
        { id: 'auditoria', label: 'Bitácora de Auditoría', icon: <ShieldCheck className="w-5 h-5" />, permission: 'access_audit_logs' },
        { id: 'usuarios', label: 'Usuarios & Permisos', icon: <UserCog className="w-5 h-5" />, permission: 'manage_users' },
        { id: 'configuracion', label: 'Configuración Tienda', icon: <Settings className="w-5 h-5" />, permission: 'system_settings' },
      ],
    },
  ];

  return (
    <>
      {/* Backdrop para oscurecer y desenfocar el fondo en móviles */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={clsx(
          'fixed top-0 left-0 z-50 h-screen transition-transform lg:transition-all duration-300 bg-white dark:bg-[#0B1220] text-slate-800 dark:text-slate-200 border-r border-[#E2E8F0] dark:border-[#1A253A] flex flex-col shadow-xl lg:shadow-none',
          isMobileOpen ? 'translate-x-0 w-72 max-w-[86vw]' : '-translate-x-full lg:translate-x-0',
          collapsed ? 'lg:w-20' : 'lg:w-64'
        )}
      >
        {/* Brand Header Corporativo Blanco */}
        <div className="min-h-14 pt-[env(safe-area-inset-top,0px)] flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0] dark:border-[#1A253A] shrink-0">
          <div className="flex items-center gap-3 overflow-hidden">
            <img
              src={settings?.logo_url || DEFAULT_LOGO_URL}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = '/pwa-icon-512.png';
              }}
              alt="Logo"
              className={clsx(
                'object-cover rounded-md border border-[#E2E8F0] dark:border-white/15 shrink-0 bg-white',
                collapsed ? 'mx-auto w-8 h-8' : 'w-8 h-8'
              )}
            />
            {(!collapsed || isMobileOpen) && (
              <div className="leading-tight truncate">
                <span className="font-semibold text-[13px] tracking-tight text-slate-900 dark:text-white block truncate">
                  {settings?.store_name || 'ERP / POS Ecuador'}
                </span>
                <p className="text-[10px] uppercase tracking-[0.09em] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                  Gestión Empresarial
                </p>
              </div>
            )}
          </div>

          {/* Botón cerrar en móvil */}
          <button
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white bg-slate-100 dark:bg-[#131E32] hover:bg-slate-200 dark:hover:bg-[#1B2A44] transition-colors"
            title="Cerrar menú"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Botón colapsar en desktop */}
          <button
            onClick={onToggleCollapse}
            className={clsx(
              'hidden lg:block p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131E32] transition-colors',
              collapsed && 'mx-auto'
            )}
            title={collapsed ? 'Expandir menú' : 'Colapsar menú'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

      {/* Nav List */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5 pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
        {navGroups.map((group, gIdx) => {
          // Filtrar items según permisos
          const visibleItems = group.items.filter((item) => !item.permission || hasPermission(item.permission));
          if (visibleItems.length === 0) return null;

          return (
            <div key={gIdx} className="space-y-0.5">
              {(!collapsed || isMobileOpen) && (
                <p className="px-2.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500 mb-1.5">
                  {group.group}
                </p>
              )}
              {visibleItems.map((item) => {
                const isActive = currentRoute === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onNavigate(item.id);
                      if (onCloseMobile) onCloseMobile();
                    }}
                    title={collapsed && !isMobileOpen ? item.label : undefined}
                    className={clsx(
                      'w-full flex items-center gap-3 px-2.5 py-2 rounded-md text-[13px] transition-colors duration-150 relative group cursor-pointer',
                      isActive
                        ? 'bg-[#F1F5F9] dark:bg-[#162238] text-[#0F1E36] dark:text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-[#F8FAFC] dark:hover:bg-[#121C2E] hover:text-slate-900 dark:hover:text-slate-100 font-medium',
                      collapsed && !isMobileOpen && 'justify-center px-0'
                    )}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#0F1E36] dark:bg-[#3B82F6]" />
                    )}
                    <span className={clsx('shrink-0 [&>svg]:w-[17px] [&>svg]:h-[17px]', isActive ? 'text-[#0F1E36] dark:text-[#60A5FA]' : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-300')}>
                      {item.icon}
                    </span>

                    {(!collapsed || isMobileOpen) && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Acceso discreto para instalar PWA */}
      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={() => {
            if (onCloseMobile) onCloseMobile();
            window.dispatchEvent(new CustomEvent('open-pwa-install'));
          }}
          className={clsx(
            'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer',
            'bg-[#F8FAFC] hover:bg-slate-100 dark:bg-[#111B2E] dark:hover:bg-[#17253F] text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white border border-[#E2E8F0] dark:border-[#1E2E4A]',
            collapsed && !isMobileOpen && 'justify-center px-0'
          )}
          title="Instalar aplicación de escritorio o móvil"
        >
          <Smartphone className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
          {(!collapsed || isMobileOpen) && (
            <span className="truncate text-[11px]">
              Instalar App Móvil
            </span>
          )}
        </button>
      </div>

      {/* User profile compact footer */}
      {user && (
        <div className="p-3 border-t border-[#E2E8F0] dark:border-[#1A253A] shrink-0 bg-[#FAFBFC] dark:bg-[#080E1A] space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#0F1E36] dark:bg-[#162238] text-white dark:text-slate-200 flex items-center justify-center font-semibold text-xs uppercase shrink-0">
              {user.full_name.slice(0, 2)}
            </div>
            {(!collapsed || isMobileOpen) && (
              <div className="truncate flex-1">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {user.full_name}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate">
                  {ROLE_LABELS[user.role]}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={async () => {
              if (onCloseMobile) onCloseMobile();
              await logout();
            }}
            className={clsx(
              'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200 dark:hover:border-rose-900/60 transition-colors cursor-pointer',
              collapsed && !isMobileOpen && 'justify-center px-0'
            )}
            title="Cerrar Sesión del sistema"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {(!collapsed || isMobileOpen) && <span>Cerrar Sesión</span>}
          </button>
        </div>
      )}
    </aside>
    </>
  );
};
