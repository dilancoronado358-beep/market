import React from 'react';
import { clsx } from 'clsx';
import { useStore } from '../../context/StoreContext';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_LOGO_URL } from '../../lib/databaseState';
import { StatCard } from '../../components/common/StatCard';
import {
  DollarSign,
  ShoppingCart,
  Boxes,
  Truck,
  AlertTriangle,
  FileCode2,
  Package,
  Clock,
  ArrowUpRight,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

interface DashboardProps {
  onNavigate: (route: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const {
    settings,
    sales,
    products,
    visits,
    replacements,
    incidents,
    electronicDocs,
    emailQueue,
    cashSessions,
  } = useStore();

  // Utilidad para comparar fechas en horario local del usuario
  const isSameDay = (dateStr: string | null | undefined, targetDate: Date) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    return (
      d.getFullYear() === targetDate.getFullYear() &&
      d.getMonth() === targetDate.getMonth() &&
      d.getDate() === targetDate.getDate()
    );
  };

  const now = new Date();

  // 1. Indicadores de Ventas (solo ventas completadas válidas)
  const validSales = sales.filter((s) => s.status === 'completada');
  const todaySales = validSales.filter((s) => isSameDay(s.created_at, now));
  const todayRevenue = todaySales.reduce((acc, s) => acc + (s.total_amount || 0), 0);
  const totalSalesRevenue = validSales.reduce((acc, s) => acc + (s.total_amount || 0), 0);
  const avgTicket = todaySales.length > 0 ? todayRevenue / todaySales.length : 0;

  // Comparativa real de ventas con el día anterior
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdaySales = validSales.filter((s) => isSameDay(s.created_at, yesterday));
  const yesterdayRevenue = yesterdaySales.reduce((acc, s) => acc + (s.total_amount || 0), 0);

  let salesTrend: { value: number; isPositive: boolean } | undefined = undefined;
  if (yesterdayRevenue > 0) {
    const diff = ((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100;
    salesTrend = {
      value: Math.abs(Number(diff.toFixed(1))),
      isPositive: diff >= 0,
    };
  } else if (todayRevenue > 0) {
    salesTrend = {
      value: 100,
      isPositive: true,
    };
  }

  // 2. Indicadores de Inventario
  const lowStockProducts = products.filter((p) => p.current_stock <= p.min_stock && p.is_active);
  const zeroStockProducts = products.filter((p) => p.current_stock <= 0 && p.is_active);
  const totalCostValuation = products.reduce((acc, p) => {
    const stock = Math.max(0, p.current_stock || 0);
    const cost = p.avg_cost && p.avg_cost > 0 ? p.avg_cost : (p.cost_price || 0);
    return acc + (stock * cost);
  }, 0);
  const totalRetailValuation = products.reduce((acc, p) => {
    const stock = Math.max(0, p.current_stock || 0);
    const price = p.sale_price || 0;
    return acc + (stock * price);
  }, 0);
  const totalQuarantineUnits = products.reduce((acc, p) => acc + (p.quarantine_stock || 0), 0);

  // 3. Indicadores de Proveedores y Visitas
  const todayVisits = visits.filter((v) => isSameDay(v.check_in_time, now));
  const activeVisits = visits.filter((v) => v.status === 'en_curso' || v.status === 'en_recepcion');
  const pendingReplacements = replacements.filter((r) => r.status === 'pendiente_entrega' || r.status === 'solicitada');
  const openIncidents = incidents.filter((i) => i.status !== 'resuelto' && i.status !== 'cerrado_sin_compensacion');

  // 4. Indicadores Administrativos y SRI
  const pendingSriDocs = electronicDocs.filter((d) => d.status === 'pendiente' || d.status === 'enviado');
  const failedEmails = emailQueue.filter((e) => e.status === 'fallido');
  const activeCashSession = cashSessions.find((cs) => cs.status === 'abierta');

  // 5. Datos Reales para Gráfico de Ventas de la Semana en Curso (Lunes a Domingo)
  const currentDayOfWeek = now.getDay();
  const mondayOffset = (currentDayOfWeek + 6) % 7;
  const monday = new Date(now);
  monday.setDate(now.getDate() - mondayOffset);
  monday.setHours(0, 0, 0, 0);

  const dayNames = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const weeklyData = dayNames.map((dayName, idx) => {
    const targetDate = new Date(monday);
    targetDate.setDate(monday.getDate() + idx);
    const daySales = validSales.filter((s) => isSameDay(s.created_at, targetDate));
    const total = daySales.reduce((acc, s) => acc + (s.total_amount || 0), 0);
    return {
      day: dayName,
      date: `${targetDate.getDate()}/${targetDate.getMonth() + 1}`,
      total: Number(total.toFixed(2)),
      count: daySales.length,
    };
  });

  // 6. Métodos de Pago Reales (solo ventas completadas)
  const cashSalesCount = validSales.filter((s) => s.payment_method === 'efectivo').length;
  const cardSalesCount = validSales.filter((s) => s.payment_method === 'tarjeta').length;
  const transferSalesCount = validSales.filter((s) => s.payment_method === 'transferencia').length;
  const totalPaymentOperations = cashSalesCount + cardSalesCount + transferSalesCount;

  const paymentData = [
    { name: 'Efectivo', value: cashSalesCount, color: '#0F1E36' },
    { name: 'Tarjeta', value: cardSalesCount, color: '#1D4ED8' },
    { name: 'Transferencia', value: transferSalesCount, color: '#64748B' },
  ];

  const formattedDate = now.toLocaleDateString('es-EC', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Cabecera Ejecutiva Institucional */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-[#D8E0EA] dark:border-[#1E2B44]">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span className="font-semibold uppercase tracking-[0.08em] text-slate-700 dark:text-slate-300">
              {settings.store_name}
            </span>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <span className="font-mono text-slate-500">RUC {settings.ruc}</span>
            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
            <span className="capitalize hidden sm:inline">{formattedDate}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white truncate">
            Resumen Ejecutivo — {user?.full_name}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Consolidado operativo y financiero en tiempo real de ventas, inventario valorizado, caja y proveedores.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => onNavigate('pos')}
            className="btn-primary"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Punto de Venta</span>
          </button>
          <button
            onClick={() => onNavigate('productos')}
            className="btn-secondary"
          >
            <Boxes className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>Catálogo</span>
          </button>
          <button
            onClick={() => onNavigate('caja')}
            className="btn-secondary"
          >
            <Wallet className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>Caja</span>
          </button>
          <button
            onClick={() => onNavigate('visitas')}
            className="btn-secondary"
          >
            <Truck className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>Visitas</span>
          </button>
        </div>
      </div>

      {/* Grid de KPIs Principales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Ventas de Hoy"
          value={`$${todayRevenue.toFixed(2)}`}
          subtitle={`${todaySales.length} transacciones registradas`}
          icon={<DollarSign className="w-4 h-4" />}
          trend={salesTrend}
          onClick={() => onNavigate('ventas')}
        />

        <StatCard
          title="Stock Bajo / Crítico"
          value={lowStockProducts.length}
          subtitle={`${zeroStockProducts.length} agotados`}
          icon={<AlertTriangle className="w-4 h-4" />}
          onClick={() => onNavigate('productos')}
        />

        <StatCard
          title="Visitas Proveedor Hoy"
          value={todayVisits.length}
          subtitle={`${activeVisits.length} en curso ahora`}
          icon={<Truck className="w-4 h-4" />}
          onClick={() => onNavigate('visitas')}
        />

        <StatCard
          title="Valor de Inventario"
          value={`$${totalCostValuation.toFixed(2)}`}
          subtitle={`PVP Estimado: $${totalRetailValuation.toFixed(2)}`}
          icon={<Boxes className="w-4 h-4" />}
          onClick={() => onNavigate('inventario')}
        />
      </div>

      {/* Fila Secundaria de Indicadores Operativos (Franja Unificada) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-md bg-white dark:bg-[#0D1526] border border-[#D8E0EA] dark:border-[#1E2B44] divide-y lg:divide-y-0 lg:divide-x divide-[#E8EDF4] dark:divide-[#1E2B44]">
        <div className="p-4">
          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-[0.08em]">Ticket Promedio</p>
          <p className="text-lg font-mono font-semibold text-slate-900 dark:text-slate-100 mt-1">
            ${avgTicket.toFixed(2)}
          </p>
          <span className="text-[11px] text-slate-400">Promedio por operación hoy</span>
        </div>

        <div className="p-4">
          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-[0.08em]">En Cuarentena / Dañado</p>
          <p className="text-lg font-mono font-semibold text-slate-900 dark:text-slate-100 mt-1">
            {totalQuarantineUnits} <span className="text-xs font-sans text-slate-500 font-normal">unid.</span>
          </p>
          <span className="text-[11px] text-slate-400">{openIncidents.length} incidencias abiertas</span>
        </div>

        <div className="p-4">
          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-[0.08em]">Reposiciones Proveedor</p>
          <p className="text-lg font-mono font-semibold text-slate-900 dark:text-slate-100 mt-1">
            {pendingReplacements.length} <span className="text-xs font-sans text-slate-500 font-normal">pendientes</span>
          </p>
          <span className="text-[11px] text-slate-400">Compromisos vigentes</span>
        </div>

        <div className="p-4">
          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-[0.08em]">Estado de Caja</p>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100 mt-1 flex items-center gap-2">
            <span className={clsx('w-2 h-2 rounded-full', activeCashSession ? 'bg-[#059669]' : 'bg-slate-400')} />
            {activeCashSession ? 'Turno Abierto' : 'Cerrado'}
          </p>
          <span className="text-[11px] text-slate-400">
            {activeCashSession ? `Fondo inicial: $${activeCashSession.opening_float}` : 'Requiere apertura de turno'}
          </span>
        </div>
      </div>

      {/* Gráficos y Desglose Visual */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Gráfico de Ventas Semanales */}
        <div className="lg:col-span-2 rounded-md bg-white dark:bg-[#0D1526] border border-[#D8E0EA] dark:border-[#1E2B44] overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F8FAFC] dark:bg-[#0A1120] border-b border-[#E8EDF4] dark:border-[#1E2B44] flex items-center justify-between">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-800 dark:text-white">
                Evolución de Ventas Semanales
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Ingresos diarios consolidados en dólares estadounidenses (USD)
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-[#121C30] px-2.5 py-1 rounded-sm border border-[#D8E0EA] dark:border-[#24324D]">
              <TrendingUp className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
              <span>Semana en Curso</span>
            </div>
          </div>

          <div className="p-5">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.12} />
                  <XAxis dataKey="day" stroke="#64748b" fontSize={11} tickLine={false} />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} tickFormatter={(val) => `$${val}`} />
                  <Tooltip
                    formatter={(value: any, _name: any, item: any) => {
                      const count = item?.payload?.count || 0;
                      return [`$${Number(value).toFixed(2)} (${count} venta${count === 1 ? '' : 's'})`, 'Ventas'];
                    }}
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: '1px solid #1E293B',
                      borderRadius: '4px',
                      color: '#fff',
                      fontSize: '11px',
                    }}
                  />
                  <Bar dataKey="total" fill="#0F172A" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Métodos de Pago y Resumen de Caja */}
        <div className="rounded-md bg-white dark:bg-[#0D1526] border border-[#D8E0EA] dark:border-[#1E2B44] overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 bg-[#F8FAFC] dark:bg-[#0A1120] border-b border-[#E8EDF4] dark:border-[#1E2B44]">
            <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-800 dark:text-white">
              Ventas por Método de Pago
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Distribución por canal de cobro
            </p>
          </div>
          <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
            <div className="h-44 w-full flex items-center justify-center">
            {totalPaymentOperations > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentData.filter((p) => p.value > 0)}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={70}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {paymentData.filter((p) => p.value > 0).map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: any) => [val, 'Operaciones']}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #1e293b',
                      borderRadius: '6px',
                      color: '#fff',
                      fontSize: '11px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center text-xs text-slate-400 py-6">
                Sin ventas registradas
              </div>
            )}
          </div>

          <div className="space-y-2 pt-3 border-t border-[#E8EDF4] dark:border-[#1E2B44] text-xs">
            {paymentData.map((p) => (
              <div key={p.name} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: p.color }} />
                  <span className="text-slate-600 dark:text-slate-300 text-[11px] font-medium">{p.name}</span>
                </div>
                <span className="font-mono font-semibold text-slate-900 dark:text-white text-[11px]">{p.value} ventas</span>
              </div>
            ))}
          </div>
          </div>
        </div>
      </div>

      {/* Tablas Inferiores: Visitas Recientes y Productos con Alerta */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Visitas de Proveedores de Atención Inmediata */}
        <div className="rounded-md bg-white dark:bg-[#0D1526] border border-[#D8E0EA] dark:border-[#1E2B44] overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F8FAFC] dark:bg-[#0A1120] border-b border-[#E8EDF4] dark:border-[#1E2B44] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-800 dark:text-white">
                Expedientes de Visitas Recientes
              </h2>
            </div>
            <button
              onClick={() => onNavigate('visitas')}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-0.5 cursor-pointer"
            >
              <span>Ver todas</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-4 space-y-2">
            {visits.slice(0, 4).map((v) => (
              <div
                key={v.id}
                onClick={() => onNavigate('visitas')}
                className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors flex items-center justify-between"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-slate-900 dark:text-white">
                      {v.visit_number}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold uppercase">
                      {v.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Rep: {v.sales_rep_name} • Ref: {v.invoice_or_doc_ref || 'S/N'}
                    {Number(v.payment_amount || 0) > 0 && ` • Pago: $${Number(v.payment_amount).toFixed(2)}`}
                  </p>
                  {v.next_visit_date && (
                    <p className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                      Próxima visita: {v.next_visit_date}
                    </p>
                  )}
                </div>

                <div className="text-right">
                  <span className="text-[11px] font-mono text-slate-400 block">
                    {new Date(v.check_in_time).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  {v.has_incidents && (
                    <span className="text-[10px] text-rose-500 font-semibold block">
                      Con incidencias
                    </span>
                  )}
                </div>
              </div>
            ))}
            {visits.length === 0 && (
              <div className="py-8 px-4 text-center rounded-lg bg-slate-50/50 dark:bg-slate-850/50 border border-slate-100 dark:border-slate-800 text-xs text-slate-400">
                No se registran visitas de proveedores en la jornada actual.
              </div>
            )}
          </div>
        </div>

        {/* Productos Críticos para Reordenar */}
        <div className="rounded-md bg-white dark:bg-[#0D1526] border border-[#D8E0EA] dark:border-[#1E2B44] overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F8FAFC] dark:bg-[#0A1120] border-b border-[#E8EDF4] dark:border-[#1E2B44] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-800 dark:text-white">
                Productos con Stock Crítico
              </h2>
            </div>
            <button
              onClick={() => onNavigate('productos')}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-0.5 cursor-pointer"
            >
              <span>Ver catálogo</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-4 space-y-2">
            {lowStockProducts.slice(0, 4).map((p) => (
              <div
                key={p.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between"
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {p.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    {p.internal_code} • {p.brand || 'General'}
                  </p>
                </div>

                <div className="text-right">
                  <span className="inline-block px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                    {p.current_stock} / min {p.min_stock} {p.unit_of_measure}
                  </span>
                </div>
              </div>
            ))}
            {lowStockProducts.length === 0 && (
              <div className="py-8 px-4 text-center rounded-lg bg-slate-50/50 dark:bg-slate-850/50 border border-slate-100 dark:border-slate-800 text-xs text-slate-400">
                Todo el inventario se encuentra dentro de los márgenes óptimos de seguridad.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
