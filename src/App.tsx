import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { StoreProvider, useStore } from './context/StoreContext';
import { AppShell } from './components/layout/AppShell';
import { Login } from './pages/auth/Login';
import { Dashboard } from './pages/dashboard/Dashboard';
import { VisitsList } from './pages/visits/VisitsList';
import { PointOfSale } from './pages/pos/PointOfSale';
import { KardexView } from './pages/inventory/KardexView';
import { ProductsList } from './pages/products/ProductsList';
import { SuppliersList } from './pages/suppliers/SuppliersList';
import { PurchaseOrdersList } from './pages/purchases/PurchaseOrdersList';
import { SalesHistory } from './pages/sales/SalesHistory';
import { CustomersList } from './pages/customers/CustomersList';
import { CashRegister } from './pages/cash/CashRegister';
import { InternalDocsList } from './pages/internal-docs/InternalDocsList';
import { SriInvoicing } from './pages/sri/SriInvoicing';
import { ReportsView } from './pages/reports/ReportsView';
import { EmailCenter } from './pages/emails/EmailCenter';
import { AutomationsList } from './pages/automations/AutomationsList';
import { AuditTrail } from './pages/audit/AuditTrail';
import { UsersManagement } from './pages/users/UsersManagement';
import { SystemSettings } from './pages/settings/SystemSettings';
import { PermissionKey, ROLE_LABELS } from './types/auth';
import { DEFAULT_LOGO_URL, DEFAULT_STORE_ID, isStoreEffectivelySuspended } from './lib/databaseState';
import { PwaInstallPrompt } from './components/common/PwaInstallPrompt';
import { AppSplashScreen, WelcomeTransitionOverlay } from './components/common/WelcomeTransitionOverlay';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { Toaster } from 'sonner';
import { ShieldAlert, Lock, RefreshCw, LogOut } from 'lucide-react';

const LoadingScreen: React.FC<{ message?: string }> = ({
  message = 'Cargando entorno seguro de ERP / POS Ecuador...',
}) => <AppSplashScreen message={message} logoUrl={DEFAULT_LOGO_URL} />;

const AppWelcomeGate: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const { settings } = useStore();
  return (
    <WelcomeTransitionOverlay
      isAuthenticated={isAuthenticated}
      userName={user?.full_name}
      userRoleLabel={user?.role ? ROLE_LABELS[user.role] : undefined}
      logoUrl={settings?.logo_url || DEFAULT_LOGO_URL}
    />
  );
};

interface ProtectedRouteProps {
  permission?: PermissionKey;
  children: React.ReactNode;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ permission, children }) => {
  const { user, isAuthenticated, isMasterAdmin, isLoading, hasPermission, logout } = useAuth();
  const { stores, refresh } = useStore();
  const navigate = useNavigate();
  const [clockTick, setClockTick] = React.useState(() => Date.now());

  const userStore = React.useMemo(
    () => stores.find((s) => s.id === (user?.store_id || DEFAULT_STORE_ID)),
    [stores, user?.store_id]
  );

  // Revisión periódica automática para desactivar al instante cuando venza la fecha programada
  React.useEffect(() => {
    if (!isAuthenticated || isMasterAdmin || !userStore?.auto_deactivate_at) return;
    const timer = window.setInterval(() => setClockTick(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [isAuthenticated, isMasterAdmin, userStore?.auto_deactivate_at]);

  if (isLoading) {
    return <LoadingScreen message="Cargando entorno seguro de ERP / POS Ecuador..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Bloqueo inmediato si la organización del usuario fue suspendida o venció su período de prueba/mensualidad
  if (!isMasterAdmin) {
    const suspension = isStoreEffectivelySuspended(userStore, clockTick);
    if (suspension.suspended) {
      return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-rose-800/60 shadow-2xl p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto">
              <Lock className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/30">
                {suspension.expiredBySchedule ? 'Período Finalizado' : 'Organización Suspendida'}
              </span>
              <h2 className="text-xl font-bold text-white">
                {userStore?.name || 'Acceso Restringido'}
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                {suspension.reason}
              </p>
              {userStore?.auto_deactivate_at && (
                <p className="text-[11px] font-mono text-slate-400">
                  Fecha de corte: {new Date(userStore.auto_deactivate_at).toLocaleString('es-EC')}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => void refresh()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold border border-slate-700 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Verificar Estado
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Cerrar Sesión
              </button>
            </div>
          </div>
        </div>
      );
    }
  }

  if (permission && !hasPermission(permission)) {
    return (
      <LayoutWrapper>
        <div className="glass-card p-12 text-center max-w-lg mx-auto space-y-4 my-12 border border-rose-200 dark:border-rose-900/50">
          <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Acceso Restringido por Nivel de Rol
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Su perfil actual no dispone del permiso <code>{permission}</code> para operar este módulo. Si requiere acceso, contacte con el Administrador General o cambie de rol en el selector superior.
          </p>
          <button
            onClick={() => navigate('/dashboard')}
            className="btn-primary text-xs"
          >
            Volver al Dashboard
          </button>
        </div>
      </LayoutWrapper>
    );
  }

  return <LayoutWrapper>{children}</LayoutWrapper>;
};

const LayoutWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const currentRoute = location.pathname.replace(/^\//, '') || 'dashboard';

  return (
    <AppShell currentRoute={currentRoute} onNavigate={(route) => navigate('/' + route)}>
      <ErrorBoundary resetKey={location.pathname} onGoHome={() => navigate('/dashboard')}>
        <div className="animate-workspace-reveal">{children}</div>
      </ErrorBoundary>
    </AppShell>
  );
};

const LoginRoute: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingScreen message="Cargando entorno seguro..." />;
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Login />;
};

function AppRoutes() {
  const navigate = useNavigate();

  return (
    <Routes>
      <Route path="/login" element={<LoginRoute />} />
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute permission="view_dashboard">
            <Dashboard onNavigate={(route) => navigate('/' + route)} />
          </ProtectedRoute>
        }
      />

      <Route
        path="/visitas"
        element={
          <ProtectedRoute permission="manage_visits">
            <VisitsList />
          </ProtectedRoute>
        }
      />

      <Route
        path="/pos"
        element={
          <ProtectedRoute permission="pos_sales">
            <PointOfSale />
          </ProtectedRoute>
        }
      />

      <Route
        path="/inventario"
        element={
          <ProtectedRoute permission="view_inventory">
            <KardexView />
          </ProtectedRoute>
        }
      />

      <Route
        path="/productos"
        element={
          <ProtectedRoute permission="view_products">
            <ProductsList />
          </ProtectedRoute>
        }
      />

      <Route
        path="/proveedores"
        element={
          <ProtectedRoute permission="view_suppliers">
            <SuppliersList />
          </ProtectedRoute>
        }
      />

      <Route
        path="/compras"
        element={
          <ProtectedRoute permission="view_purchases">
            <PurchaseOrdersList />
          </ProtectedRoute>
        }
      />

      <Route
        path="/ventas"
        element={
          <ProtectedRoute permission="view_reports">
            <SalesHistory />
          </ProtectedRoute>
        }
      />

      <Route
        path="/clientes"
        element={
          <ProtectedRoute permission="view_customers">
            <CustomersList />
          </ProtectedRoute>
        }
      />

      <Route
        path="/caja"
        element={
          <ProtectedRoute permission="view_cash">
            <CashRegister />
          </ProtectedRoute>
        }
      />

      <Route
        path="/docs-internos"
        element={
          <ProtectedRoute permission="view_internal_docs">
            <InternalDocsList />
          </ProtectedRoute>
        }
      />

      <Route
        path="/sri"
        element={
          <ProtectedRoute permission="sri_invoicing">
            <SriInvoicing />
          </ProtectedRoute>
        }
      />

      <Route
        path="/reportes"
        element={
          <ProtectedRoute permission="view_reports">
            <ReportsView />
          </ProtectedRoute>
        }
      />

      <Route
        path="/correos"
        element={
          <ProtectedRoute permission="email_center">
            <EmailCenter />
          </ProtectedRoute>
        }
      />

      <Route
        path="/automatizaciones"
        element={
          <ProtectedRoute permission="automations">
            <AutomationsList />
          </ProtectedRoute>
        }
      />

      <Route
        path="/auditoria"
        element={
          <ProtectedRoute permission="access_audit_logs">
            <AuditTrail />
          </ProtectedRoute>
        }
      />

      <Route
        path="/usuarios"
        element={
          <ProtectedRoute permission="manage_users">
            <UsersManagement />
          </ProtectedRoute>
        }
      />

      <Route
        path="/configuracion"
        element={
          <ProtectedRoute permission="system_settings">
            <SystemSettings />
          </ProtectedRoute>
        }
      />

      {/* Fallback de ruta no encontrada */}
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <StoreProvider>
            <AppRoutes />
            <AppWelcomeGate />
            <PwaInstallPrompt />
            <Toaster position="top-right" richColors />
          </StoreProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
