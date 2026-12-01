import React, { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { GlobalSearch } from './GlobalSearch';
import { MobileBottomNav } from './MobileBottomNav';
import { useStore } from '../../context/StoreContext';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_STORE_ID, getDaysRemaining } from '../../lib/databaseState';
import { Megaphone, Clock, AlertTriangle } from 'lucide-react';
import { clsx } from 'clsx';

interface AppShellProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  currentRoute,
  onNavigate,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const { activeStore } = useStore();
  const { isMasterAdmin } = useAuth();

  const isClientOrg = Boolean(activeStore && activeStore.id !== DEFAULT_STORE_ID);
  const daysLeft = isClientOrg ? getDaysRemaining(activeStore?.auto_deactivate_at) : null;
  const showAnnouncementBanner = Boolean(
    isClientOrg &&
      ((activeStore?.announcement_enabled && activeStore?.announcement_text?.trim()) ||
        (daysLeft !== null && daysLeft >= 0))
  );
  const bannerType = activeStore?.announcement_type || (daysLeft !== null && daysLeft <= 3 ? 'danger' : 'warning');

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-navy-950 text-slate-900 dark:text-slate-100 flex transition-colors">
      {/* Sidebar fijo en desktop, drawer emergente en móvil */}
      <Sidebar
        currentRoute={currentRoute}
        onNavigate={onNavigate}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        isMobileOpen={isMobileOpen}
        onCloseMobile={() => setIsMobileOpen(false)}
      />

      {/* Contenido principal: ancho completo en móvil, desplazado según Sidebar en desktop */}
      <div
        className={clsx(
          'flex-1 flex flex-col min-w-0 transition-all duration-300 w-full',
          sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        )}
      >
        <Header
          onOpenSearch={() => setIsSearchOpen(true)}
          onNavigate={onNavigate}
          onToggleMobileMenu={() => setIsMobileOpen(!isMobileOpen)}
        />

        {showAnnouncementBanner && activeStore && (
          <div
            role="status"
            className={clsx(
              'px-4 sm:px-6 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs font-medium',
              bannerType === 'danger'
                ? 'bg-rose-50 dark:bg-rose-950/70 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-100'
                : bannerType === 'info'
                ? 'bg-blue-50 dark:bg-blue-950/70 border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-100'
                : 'bg-amber-50 dark:bg-amber-950/70 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100'
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {bannerType === 'danger' ? (
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              ) : (
                <Megaphone
                  className={clsx(
                    'w-4 h-4 shrink-0',
                    bannerType === 'info'
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-amber-600 dark:text-amber-400'
                  )}
                />
              )}
              <span className="font-semibold leading-snug">
                {activeStore.announcement_enabled && activeStore.announcement_text?.trim()
                  ? activeStore.announcement_text.trim()
                  : `Período de prueba / suscripción activa para ${activeStore.name}.`}
              </span>
              {isMasterAdmin && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-black/10 dark:bg-white/10 shrink-0">
                  Vista previa Matriz
                </span>
              )}
            </div>

            {activeStore.auto_deactivate_at && daysLeft !== null && (
              <span
                className={clsx(
                  'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 border',
                  daysLeft <= 3
                    ? 'bg-rose-100 dark:bg-rose-900/70 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-700'
                    : 'bg-white/80 dark:bg-slate-900/70 text-slate-800 dark:text-slate-100 border-current/20'
                )}
              >
                <Clock className="w-3.5 h-3.5" />
                {daysLeft === 0
                  ? 'Vence hoy'
                  : daysLeft === 1
                  ? 'Queda 1 día'
                  : `Quedan ${daysLeft} días`}
                {' · '}
                {new Date(activeStore.auto_deactivate_at).toLocaleDateString('es-EC')}
              </span>
            )}
          </div>
        )}

        <main className="flex-1 p-3 sm:p-5 lg:p-7 overflow-y-auto pb-24 lg:pb-7">
          {children}
        </main>
      </div>

      {/* Barra de navegación inferior móvil ergonómica para celulares (iOS / Android) */}
      <MobileBottomNav
        currentRoute={currentRoute}
        onNavigate={onNavigate}
        onOpenMobileMenu={() => setIsMobileOpen(!isMobileOpen)}
        isMobileMenuOpen={isMobileOpen}
      />

      {/* Modal de búsqueda global */}
      <GlobalSearch
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onNavigate={onNavigate}
      />
    </div>
  );
};
