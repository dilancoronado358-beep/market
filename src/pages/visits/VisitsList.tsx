import React, { useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { SupplierVisit } from '../../types/database';
import { computeVisitPaymentStatus } from '../../lib/databaseState';
import { DataTable, Column } from '../../components/common/DataTable';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { StatCard } from '../../components/common/StatCard';
import { VisitDetailModal } from './VisitDetailModal';
import { NewVisitModal } from './NewVisitModal';
import {
  Truck,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Eye,
  DollarSign,
  CalendarClock,
  RefreshCw,
} from 'lucide-react';

const formatDateShort = (dateStr?: string): string => {
  if (!dateStr) return 'Sin programar';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return new Date(dateStr).toLocaleDateString('es-EC');
};

const getNextVisitMeta = (dateStr?: string): { label: string; variant: 'info' | 'warning' | 'danger' | 'neutral' } | null => {
  if (!dateStr) return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return null;
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return { label: 'Hoy', variant: 'warning' };
  if (diffDays > 0 && diffDays <= 7) return { label: `En ${diffDays} día${diffDays === 1 ? '' : 's'}`, variant: 'info' };
  if (diffDays > 7) return { label: `En ${diffDays} días`, variant: 'neutral' };
  return { label: `Vencida (${Math.abs(diffDays)}d)`, variant: 'danger' };
};

export const VisitsList: React.FC = () => {
  const {
    visits,
    suppliers,
    incidents,
    replacements,
    fulfillSupplierReplacement,
    createSupplierReplacement,
  } = useStore();

  const [activeView, setActiveView] = useState<'visitas' | 'reposiciones'>('visitas');
  const [selectedVisit, setSelectedVisit] = useState<SupplierVisit | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isNewVisitOpen, setIsNewVisitOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('todos');
  const [deliveryQtys, setDeliveryQtys] = useState<Record<string, number>>({});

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
  const todayVisitsCount = visits.filter((v) => isSameDay(v.check_in_time, now)).length;
  const activeVisitsCount = visits.filter((v) => v.status === 'en_curso' || v.status === 'en_recepcion').length;
  const totalPaidToSuppliers = visits.reduce((acc, v) => acc + Number(v.payment_amount || 0), 0);
  const pendingPaymentVisitsCount = visits.filter((v) => {
    const st = computeVisitPaymentStatus(v.invoice_amount, v.payment_amount, v.payment_status);
    return (Number(v.invoice_amount || 0) > 0 && st !== 'pagado') || st === 'parcial';
  }).length;

  const scheduledNextVisits = visits
    .filter((v) => Boolean(v.next_visit_date))
    .sort((a, b) => String(a.next_visit_date).localeCompare(String(b.next_visit_date)));

  const pendingReplacements = replacements.filter(
    (r) => r.status === 'pendiente_entrega' || r.status === 'entrega_parcial' || r.status === 'solicitada'
  );
  const openIncidents = incidents.filter(
    (i) => i.status !== 'resuelto' && i.status !== 'cerrado_sin_compensacion'
  );

  const filteredVisits = visits.filter((v) => {
    if (statusFilter === 'todos') return true;
    if (statusFilter === 'con_proxima_visita') return Boolean(v.next_visit_date);
    if (statusFilter === 'pago_pendiente') {
      const st = computeVisitPaymentStatus(v.invoice_amount, v.payment_amount, v.payment_status);
      return st === 'pendiente' || st === 'parcial';
    }
    return v.status === statusFilter;
  });

  const columns: Column<SupplierVisit>[] = [
    {
      key: 'visit_number',
      header: 'N° Visita',
      sortable: true,
      render: (v) => (
        <span className="font-mono font-bold text-slate-900 dark:text-white">
          {v.visit_number}
        </span>
      ),
    },
    {
      key: 'supplier',
      header: 'Proveedor',
      render: (v) => {
        const s = suppliers.find((sup) => sup.id === v.supplier_id);
        return (
          <div>
            <p className="font-semibold text-slate-800 dark:text-slate-100">
              {s?.trade_name || s?.business_name || 'Proveedor'}
            </p>
            <p className="text-[11px] text-slate-400">RUC: {s?.ruc || 'N/A'}</p>
          </div>
        );
      },
    },
    {
      key: 'sales_rep_name',
      header: 'Vendedor / Factura',
      sortable: true,
      render: (v) => (
        <div>
          <p className="font-medium text-slate-700 dark:text-slate-200">{v.sales_rep_name}</p>
          <p className="text-[11px] text-slate-400 font-mono">Ref: {v.invoice_or_doc_ref || 'S/N'}</p>
        </div>
      ),
    },
    {
      key: 'check_in_time',
      header: 'Llegada',
      sortable: true,
      render: (v) => (
        <div className="text-xs">
          <p className="font-medium text-slate-700 dark:text-slate-200">
            {new Date(v.check_in_time).toLocaleDateString('es-EC')}
          </p>
          <p className="text-[11px] text-slate-400">
            {new Date(v.check_in_time).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
      ),
    },
    {
      key: 'payment_amount',
      header: 'Pago Factura',
      sortable: true,
      render: (v) => {
        const inv = Number(v.invoice_amount || 0);
        const paid = Number(v.payment_amount || 0);
        const payStatus = computeVisitPaymentStatus(inv, paid, v.payment_status);
        const variantMap: Record<string, 'success' | 'warning' | 'neutral'> = {
          pagado: 'success',
          parcial: 'warning',
          pendiente: 'neutral',
        };
        return (
          <div className="space-y-0.5 text-xs">
            <p className="font-mono font-bold text-slate-900 dark:text-white">
              ${paid.toFixed(2)}
              {inv > 0 && <span className="text-[10px] font-normal text-slate-400"> / ${inv.toFixed(2)}</span>}
            </p>
            <div className="flex items-center gap-1">
              <Badge variant={variantMap[payStatus] || 'neutral'}>
                {payStatus === 'pagado' ? 'Pagado' : payStatus === 'parcial' ? 'Parcial' : 'Pendiente'}
              </Badge>
            </div>
          </div>
        );
      },
    },
    {
      key: 'next_visit_date',
      header: 'Próxima Visita',
      sortable: true,
      render: (v) => {
        const meta = getNextVisitMeta(v.next_visit_date);
        if (!v.next_visit_date) {
          return <span className="text-[11px] text-slate-400">Sin programar</span>;
        }
        return (
          <div className="space-y-0.5 text-xs">
            <p className="font-mono font-semibold text-slate-800 dark:text-slate-100">
              {formatDateShort(v.next_visit_date)}
            </p>
            {meta && <Badge variant={meta.variant}>{meta.label}</Badge>}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Estado',
      sortable: true,
      render: (v) => {
        const variantMap: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = {
          en_curso: 'warning',
          en_recepcion: 'info',
          con_incidencias: 'danger',
          finalizada: 'success',
          anulada: 'neutral',
        };
        const visitRepsPending = replacements.filter(
          (r) => r.origin_visit_id === v.id && r.status !== 'completada' && r.status !== 'cancelada'
        ).length;
        return (
          <div className="space-y-1">
            <Badge variant={variantMap[v.status] || 'neutral'}>
              {v.status.replace('_', ' ')}
            </Badge>
            {v.has_incidents && (
              <span className="block text-[10px] text-rose-500 font-semibold">
                ● Mal Estado
              </span>
            )}
            {(v.has_replacements_pending || visitRepsPending > 0) && (
              <span className="block text-[10px] text-blue-600 dark:text-blue-400 font-semibold">
                ● {visitRepsPending || 1} Rep. Pendiente
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Acciones',
      render: (v) => (
        <Button
          size="sm"
          variant="outline"
          icon={<Eye className="w-3.5 h-3.5" />}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedVisit(v);
            setIsDetailOpen(true);
          }}
        >
          Abrir Expediente
        </Button>
      ),
    },
  ];

  const handleQuickCreateReplacementForIncident = (inc: any) => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    const defaultDate = d.toISOString().split('T')[0];
    createSupplierReplacement({
      originVisitId: inc.visit_id,
      originIncidentId: inc.id,
      supplierId: inc.supplier_id,
      productId: inc.product_id,
      affectedQty: inc.affected_qty,
      agreedQty: inc.affected_qty,
      expectedDeliveryDate: defaultDate,
      notes: `Reposición por mal estado (${inc.incident_number}): ${inc.damage_reason}`,
    });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/80 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              OPERACIONES & LOGÍSTICA • RECEPCIÓN FÍSICA
            </span>
            <span className="text-slate-400">•</span>
            <span className="text-[11px] text-slate-500 font-medium">Expediente Digital 360°</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Control de Visitas de Proveedores
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Registro de llegada, pago de facturas, próxima visita programada y reposición de productos en mal estado.
          </p>
        </div>

        <Button
          onClick={() => setIsNewVisitOpen(true)}
          icon={<Plus className="w-4 h-4" />}
          size="md"
        >
          Registrar Llegada de Proveedor
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          title="Visitas de Hoy"
          value={todayVisitsCount}
          subtitle={`${activeVisitsCount} en curso ahora`}
          icon={<Calendar className="w-5 h-5" />}
        />

        <StatCard
          title="Pagos a Proveedores"
          value={`$${totalPaidToSuppliers.toFixed(2)}`}
          subtitle={
            pendingPaymentVisitsCount > 0
              ? `${pendingPaymentVisitsCount} factura(s) con saldo`
              : 'Total abonado en expedientes'
          }
          icon={<DollarSign className="w-5 h-5" />}
          iconBg="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
        />

        <StatCard
          title="Próximas Visitas"
          value={scheduledNextVisits.length}
          subtitle={
            scheduledNextVisits[0]?.next_visit_date
              ? `Siguiente: ${formatDateShort(scheduledNextVisits[0].next_visit_date)}`
              : 'Ninguna fecha programada'
          }
          icon={<CalendarClock className="w-5 h-5" />}
          iconBg="bg-blue-500/10 text-blue-600 dark:text-blue-400"
        />

        <StatCard
          title="Mal Estado / Reposiciones"
          value={pendingReplacements.length}
          subtitle={`${openIncidents.length} producto(s) en mal estado abierto(s)`}
          icon={<AlertTriangle className="w-5 h-5" />}
          iconBg={pendingReplacements.length > 0 || openIncidents.length > 0 ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400' : undefined}
          onClick={() => setActiveView('reposiciones')}
        />
      </div>

      {/* Pestañas principales de vista */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-6">
        <button
          type="button"
          onClick={() => setActiveView('visitas')}
          className={`pb-3 text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeView === 'visitas'
              ? 'text-slate-900 dark:text-white border-b-2 border-slate-900 dark:border-white'
              : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>Expedientes de Visitas ({visits.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('reposiciones')}
          className={`pb-3 text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeView === 'reposiciones'
              ? 'text-slate-900 dark:text-white border-b-2 border-slate-900 dark:border-white'
              : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
          }`}
        >
          <RefreshCw className="w-4 h-4" />
          <span>Productos en Mal Estado & Reposiciones ({pendingReplacements.length} pendientes)</span>
        </button>
      </div>

      {/* VISTA 1: TABLA DE EXPEDIENTES */}
      {activeView === 'visitas' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 p-5 border border-slate-200 dark:border-slate-800 shadow-subtle space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-3">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mr-1">Filtrar:</span>
            {[
              { id: 'todos', label: 'Todos los expedientes' },
              { id: 'en_curso', label: 'En curso' },
              { id: 'en_recepcion', label: 'En recepción' },
              { id: 'con_incidencias', label: 'Con mal estado' },
              { id: 'pago_pendiente', label: 'Pago pendiente / parcial' },
              { id: 'con_proxima_visita', label: 'Con próxima visita' },
              { id: 'finalizada', label: 'Finalizadas' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  statusFilter === st.id
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-subtle'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <DataTable
            columns={columns}
            data={filteredVisits}
            searchPlaceholder="Buscar por N° de visita, vendedor, factura..."
            searchableKeys={['visit_number', 'sales_rep_name', 'invoice_or_doc_ref', 'next_visit_date']}
            onRowClick={(row) => {
              setSelectedVisit(row);
              setIsDetailOpen(true);
            }}
            emptyMessage="No se encontraron visitas de proveedores registradas."
          />
        </div>
      )}

      {/* VISTA 2: CONSOLIDADO DE PRODUCTOS EN MAL ESTADO Y REPOSICIONES */}
      {activeView === 'reposiciones' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Panel Izquierdo: Compromisos de Reposición */}
          <div className="rounded-xl bg-white dark:bg-slate-900 p-5 border border-slate-200 dark:border-slate-800 shadow-subtle space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-blue-600" />
                  Reposiciones Pactadas ({replacements.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Confirme entregas totales o parciales cuando el proveedor reponga el producto.
                </p>
              </div>
              <Badge variant={pendingReplacements.length > 0 ? 'info' : 'success'}>
                {pendingReplacements.length} pendiente(s)
              </Badge>
            </div>

            <div className="space-y-3">
              {replacements.map((rep) => {
                const sup = suppliers.find((s) => s.id === rep.supplier_id);
                const remaining = Math.max(0, rep.agreed_qty - rep.delivered_qty);
                const qtyInput = deliveryQtys[rep.id] ?? remaining;

                return (
                  <div
                    key={rep.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/40 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                          {rep.replacement_number}
                        </span>
                        <Badge variant={rep.status === 'completada' ? 'success' : rep.status === 'entrega_parcial' ? 'warning' : 'info'}>
                          {rep.status.replace('_', ' ')}
                        </Badge>
                      </div>
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                        {rep.delivered_qty} / {rep.agreed_qty} unid.
                      </span>
                    </div>

                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{rep.product_name || 'Producto'}</p>
                      <p className="text-[11px] text-slate-500">
                        Proveedor: <span className="font-semibold">{sup?.trade_name || sup?.business_name || 'Proveedor'}</span> • Prometida: <span className="font-semibold">{formatDateShort(rep.expected_delivery_date)}</span>
                      </p>
                      {rep.notes && <p className="text-[11px] text-slate-500 mt-0.5">{rep.notes}</p>}
                    </div>

                    {rep.status !== 'completada' && remaining > 0 && (
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                        <span className="text-[11px] text-slate-500">Recibir:</span>
                        <input
                          type="number"
                          min={1}
                          max={remaining}
                          value={qtyInput}
                          onChange={(e) =>
                            setDeliveryQtys((prev) => ({
                              ...prev,
                              [rep.id]: Math.max(1, Math.min(remaining, parseInt(e.target.value) || 1)),
                            }))
                          }
                          className="w-16 px-2 py-1 text-center font-mono font-bold text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <Button
                          size="sm"
                          icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          onClick={() => fulfillSupplierReplacement(rep.id, qtyInput)}
                        >
                          Confirmar Reposición
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}

              {replacements.length === 0 && (
                <p className="text-center py-8 text-xs text-slate-400">
                  No hay reposiciones pactadas registradas todavía.
                </p>
              )}
            </div>
          </div>

          {/* Panel Derecho: Productos en Mal Estado Reportados */}
          <div className="rounded-xl bg-white dark:bg-slate-900 p-5 border border-slate-200 dark:border-slate-800 shadow-subtle space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  Productos en Mal Estado ({incidents.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Mercadería averiada o caducada segregada a cuarentena para reclamo o reposición.
                </p>
              </div>
              <Badge variant={openIncidents.length > 0 ? 'danger' : 'success'}>
                {openIncidents.length} abierto(s)
              </Badge>
            </div>

            <div className="space-y-3">
              {incidents.map((inc) => {
                const sup = suppliers.find((s) => s.id === inc.supplier_id);
                const hasRep = replacements.some(
                  (r) => r.origin_incident_id === inc.id || (r.origin_visit_id === inc.visit_id && r.product_id === inc.product_id)
                );
                return (
                  <div
                    key={inc.id}
                    className="p-3.5 rounded-xl border border-rose-200/70 dark:border-rose-900/40 bg-rose-50/20 dark:bg-rose-950/15 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-rose-700 dark:text-rose-400">
                          {inc.incident_number}
                        </span>
                        <Badge variant={inc.status === 'resuelto' ? 'success' : inc.status === 'pendiente_reposicion' ? 'info' : 'danger'}>
                          {inc.status.replace('_', ' ')}
                        </Badge>
                      </div>
                      <span className="font-mono font-bold text-rose-600">
                        {inc.affected_qty} unid. • ${Number(inc.estimated_value || 0).toFixed(2)}
                      </span>
                    </div>

                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{inc.product_name || 'Producto'}</p>
                      <p className="text-[11px] text-slate-500">
                        Proveedor: <span className="font-semibold">{sup?.trade_name || sup?.business_name || 'Proveedor'}</span>
                      </p>
                      <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                        Motivo: {inc.damage_reason}
                      </p>
                    </div>

                    {!hasRep && inc.status !== 'resuelto' && (
                      <div className="flex justify-end pt-2 border-t border-rose-200/50 dark:border-rose-900/30">
                        <Button
                          size="sm"
                          variant="outline"
                          icon={<RefreshCw className="w-3.5 h-3.5" />}
                          onClick={() => handleQuickCreateReplacementForIncident(inc)}
                        >
                          Agendar Reposición
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}

              {incidents.length === 0 && (
                <p className="text-center py-8 text-xs text-slate-400">
                  No hay productos en mal estado reportados.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal de Detalle de Visita */}
      {selectedVisit && selectedVisit.id && (
        <VisitDetailModal
          isOpen={isDetailOpen}
          onClose={() => {
            setIsDetailOpen(false);
            setSelectedVisit(null);
          }}
          visit={visits.find((v) => v.id === selectedVisit.id) || selectedVisit}
        />
      )}

      {/* Modal de Nueva Visita */}
      <NewVisitModal
        isOpen={isNewVisitOpen}
        onClose={() => setIsNewVisitOpen(false)}
        onVisitCreated={(v) => {
          if (v && v.id) {
            setSelectedVisit(v);
            setIsDetailOpen(true);
          }
        }}
      />
    </div>
  );
};
