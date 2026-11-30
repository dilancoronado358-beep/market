import React, { useState, useEffect } from 'react';
import {
  SupplierVisit,
  SupplierPaymentMethod,
} from '../../types/database';
import { useStore } from '../../context/StoreContext';
import { useAuth } from '../../context/AuthContext';
import { computeVisitPaymentStatus } from '../../lib/databaseState';
import { Modal } from '../../components/common/Modal';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { generateActaVisitaPdf } from '../../lib/pdfGenerator';
import {
  PackagePlus,
  Plus,
  AlertTriangle,
  RotateCcw,
  ArrowRightLeft,
  CalendarClock,
  Printer,
  FileCheck2,
  CheckCircle,
  Clock,
  Boxes,
  DollarSign,
  Save,
  Wallet,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';

interface VisitDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  visit: SupplierVisit;
}

const getOffsetDateStr = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDateShort = (dateStr?: string): string => {
  if (!dateStr) return 'Sin programar';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return new Date(dateStr).toLocaleDateString('es-EC');
};

export const VisitDetailModal: React.FC<VisitDetailModalProps> = ({
  isOpen,
  onClose,
  visit,
}) => {
  const { user } = useAuth();
  const {
    suppliers,
    products,
    categories,
    visitItems,
    incidents,
    returns,
    exchanges,
    replacements,
    cashSessions,
    updateSupplierVisit,
    addVisitReceiptItem,
    createProductFromVisit,
    reportSupplierIncident,
    registerSupplierReturn,
    processSupplierExchange,
    createSupplierReplacement,
    fulfillSupplierReplacement,
    closeSupplierVisit,
  } = useStore();

  const [activeTab, setActiveTab] = useState<
    'recepcion' | 'pago_seguimiento' | 'nuevo_producto' | 'retiros' | 'cambios' | 'incidencias' | 'reposiciones' | 'cierre'
  >('recepcion');

  const supplier = suppliers.find((s) => s.id === visit?.supplier_id);
  const itemsOfVisit = visitItems.filter((i) => i.visit_id === visit?.id);
  const incidentsOfVisit = incidents.filter((i) => i.visit_id === visit?.id);
  const returnsOfVisit = returns.filter((r) => r.visit_id === visit?.id);
  const exchangesOfVisit = exchanges.filter((e) => e.visit_id === visit?.id);
  const replacementsOfVisit = replacements.filter((r) => r.origin_visit_id === visit?.id);

  const openCashSession = cashSessions.find((s) => s.status === 'abierta');
  const totalReceivedAmount = Number(
    itemsOfVisit.reduce((acc, i) => acc + i.accepted_qty * i.unit_cost, 0).toFixed(2)
  );

  // Formulario de Pago de Factura y Próxima Visita
  const [editInvoiceRef, setEditInvoiceRef] = useState(visit?.invoice_or_doc_ref || '');
  const [editInvoiceAmount, setEditInvoiceAmount] = useState<string>(
    visit?.invoice_amount ? String(visit.invoice_amount) : ''
  );
  const [editPaymentAmount, setEditPaymentAmount] = useState<string>(
    visit?.payment_amount ? String(visit.payment_amount) : ''
  );
  const [editPaymentMethod, setEditPaymentMethod] = useState<SupplierPaymentMethod>(
    visit?.payment_method || 'efectivo'
  );
  const [editPaymentRef, setEditPaymentRef] = useState(visit?.payment_reference || '');
  const [editNextVisitDate, setEditNextVisitDate] = useState(visit?.next_visit_date || '');
  const [editNextVisitNotes, setEditNextVisitNotes] = useState(visit?.next_visit_notes || '');
  const [registerCashDelta, setRegisterCashDelta] = useState(false);
  const [isSavingPayment, setIsSavingPayment] = useState(false);

  // Formulario de Recepción de Mercadería
  const [selectedProductId, setSelectedProductId] = useState('');
  const [declaredQty, setDeclaredQty] = useState<number>(1);
  const [acceptedQty, setAcceptedQty] = useState<number>(1);
  const [rejectedQty, setRejectedQty] = useState<number>(0);
  const [receiptCost, setReceiptCost] = useState<number>(0);
  const [receiptLot, setReceiptLot] = useState('');
  const [receiptExpiry, setReceiptExpiry] = useState('');
  const [differenceReason, setDifferenceReason] = useState('');

  // Formulario de Producto Nuevo en Visita
  const [npCode, setNpCode] = useState('');
  const [npBarcode, setNpBarcode] = useState('');
  const [npName, setNpName] = useState('');
  const [npCategory, setNpCategory] = useState('');
  const [npBrand, setNpBrand] = useState('');
  const [npUnit] = useState('unidad');
  const [npCost, setNpCost] = useState<number>(1.0);
  const [npSalePrice, setNpSalePrice] = useState<number>(1.5);
  const [npIvaRate, setNpIvaRate] = useState<number>(15.0);
  const [npDeclaredQty] = useState<number>(10);
  const [npAcceptedQty, setNpAcceptedQty] = useState<number>(10);

  // Formulario de Retiro / Devolución
  const [returnProductId, setReturnProductId] = useState('');
  const [returnQty, setReturnQty] = useState<number>(1);
  const [returnReason, setReturnReason] = useState('Producto con daño físico / tara');
  const [confirmDeparture, setConfirmDeparture] = useState(true);

  // Formulario de Cambio Mano a Mano
  const [exOrigProdId, setExOrigProdId] = useState('');
  const [exOrigQty, setExOrigQty] = useState<number>(1);
  const [exReplProdId, setExReplProdId] = useState('');
  const [exReplQty, setExReplQty] = useState<number>(1);
  const [exReason] = useState('Cambio por daño o fecha próxima de vencimiento');

  // Formulario de Compromiso de Reposición
  const [repProdId, setRepProdId] = useState('');
  const [repQty, setRepQty] = useState<number>(1);
  const [repDate, setRepDate] = useState(() => visit?.next_visit_date || getOffsetDateStr(7));
  const [repNotes, setRepNotes] = useState('');
  const [partialDeliveryQtys, setPartialDeliveryQtys] = useState<Record<string, number>>({});

  // Formulario de Reporte de Incidencia / Producto en Mal Estado + Reposición
  const [incProductId, setIncProductId] = useState('');
  const [incAffectedQty, setIncAffectedQty] = useState<number>(1);
  const [incDamageReason, setIncDamageReason] = useState('');
  const [incLotNumber, setIncLotNumber] = useState('');
  const [incScheduleReplacement, setIncScheduleReplacement] = useState<boolean>(true);
  const [incRepDate, setIncRepDate] = useState<string>(() => visit?.next_visit_date || getOffsetDateStr(7));
  const [incRepNotes, setIncRepNotes] = useState<string>('');

  // Cierre de Visita
  const [closingNotes, setClosingNotes] = useState('');

  useEffect(() => {
    if (!visit?.id) return;
    setEditInvoiceRef(visit.invoice_or_doc_ref || '');
    setEditInvoiceAmount(visit.invoice_amount ? String(visit.invoice_amount) : '');
    setEditPaymentAmount(visit.payment_amount ? String(visit.payment_amount) : '');
    setEditPaymentMethod(visit.payment_method || 'efectivo');
    setEditPaymentRef(visit.payment_reference || '');
    setEditNextVisitDate(visit.next_visit_date || '');
    setEditNextVisitNotes(visit.next_visit_notes || '');
    setRegisterCashDelta(false);
    if (visit.next_visit_date) {
      setRepDate(visit.next_visit_date);
      setIncRepDate(visit.next_visit_date);
    }
  }, [
    visit?.id,
    visit?.invoice_or_doc_ref,
    visit?.invoice_amount,
    visit?.payment_amount,
    visit?.payment_method,
    visit?.payment_reference,
    visit?.next_visit_date,
    visit?.next_visit_notes,
  ]);

  if (!visit || !visit.id) return null;

  const parsedEditInvoice = Math.max(0, parseFloat(editInvoiceAmount) || 0);
  const parsedEditPayment = Math.max(0, parseFloat(editPaymentAmount) || 0);
  const previewPaymentStatus = computeVisitPaymentStatus(parsedEditInvoice, parsedEditPayment);
  const previewPendingBalance = Math.max(0, Number((parsedEditInvoice - parsedEditPayment).toFixed(2)));
  const cashPaymentDelta = Number((parsedEditPayment - Number(visit.payment_amount || 0)).toFixed(2));

  // Guardar Pago de Factura y Próxima Visita
  const handleSavePaymentAndNextVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingPayment(true);
    try {
      await updateSupplierVisit(visit.id, {
        invoice_or_doc_ref: editInvoiceRef,
        invoice_amount: parsedEditInvoice,
        payment_amount: parsedEditPayment,
        payment_method: editPaymentMethod,
        payment_status: previewPaymentStatus,
        payment_reference: editPaymentRef,
        next_visit_date: editNextVisitDate,
        next_visit_notes: editNextVisitNotes,
        register_cash_outflow: registerCashDelta && editPaymentMethod === 'efectivo' && cashPaymentDelta > 0,
      });
      setRegisterCashDelta(false);
    } catch (err: any) {
      toast.error(err?.message || 'Error al guardar pago y próxima visita');
    } finally {
      setIsSavingPayment(false);
    }
  };

  // Manejador selección de producto para auto-cargar costo
  const handleSelectProduct = (prodId: string) => {
    setSelectedProductId(prodId);
    const prod = products.find((p) => p.id === prodId);
    if (prod) {
      setReceiptCost(prod.cost_price || 0);
    }
  };

  // Agregar línea recibida
  const handleAddReceiptItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId) {
      toast.error('Seleccione un producto para la recepción');
      return;
    }
    const isDamaged = rejectedQty > 0;
    try {
      await addVisitReceiptItem(visit.id, {
        productId: selectedProductId,
        declaredQty,
        receivedQty: acceptedQty + rejectedQty,
        acceptedQty,
        rejectedQty,
        unitCost: receiptCost,
        lotNumber: receiptLot,
        expirationDate: receiptExpiry,
        status: isDamaged ? 'dañado' : (acceptedQty === declaredQty ? 'recibido_conforme' : 'recibido_con_diferencias'),
        differenceReason: differenceReason || (isDamaged ? 'Mercadería dañada o con diferencias' : undefined),
      });

      setSelectedProductId('');
      setDeclaredQty(1);
      setAcceptedQty(1);
      setRejectedQty(0);
      setDifferenceReason('');
    } catch (err: any) {
      toast.error(err.message || 'Error al agregar línea recibida');
    }
  };

  // Crear producto nuevo en la visita
  const handleCreateProductInVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!npCode || !npName) {
      toast.error('Código y Nombre son obligatorios');
      return;
    }

    try {
      await createProductFromVisit(
        visit.id,
        {
          internal_code: npCode,
          barcode: npBarcode,
          name: npName,
          category_id: npCategory || undefined,
          brand: npBrand,
          unit_of_measure: npUnit,
          cost_price: npCost,
          sale_price: npSalePrice,
          iva_rate: npIvaRate,
        },
        {
          declaredQty: Math.max(npDeclaredQty, npAcceptedQty),
          acceptedQty: npAcceptedQty,
          rejectedQty: 0,
          notes: 'Producto nuevo ingresado durante la visita de proveedor',
        }
      );

      setActiveTab('recepcion');
      setNpCode('');
      setNpBarcode('');
      setNpName('');
    } catch (err: any) {
      toast.error(err.message || 'Error al crear producto nuevo en visita');
    }
  };

  // Procesar Retiro de Mercadería
  const handleRegisterReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnProductId) {
      toast.error('Seleccione un producto para el retiro');
      return;
    }

    registerSupplierReturn({
      supplierId: visit.supplier_id,
      visitId: visit.id,
      items: [{ productId: returnProductId, quantity: returnQty, reason: returnReason }],
      carrierOrRepName: visit.sales_rep_name,
      documentRef: visit.invoice_or_doc_ref,
      confirmPhysicalExit: confirmDeparture,
    });

    setReturnProductId('');
    setReturnQty(1);
  };

  // Procesar Cambio Mano a Mano
  const handleProcessExchange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!exOrigProdId || !exReplProdId) {
      toast.error('Seleccione el producto original y el producto de reemplazo');
      return;
    }

    processSupplierExchange({
      visitId: visit.id,
      supplierId: visit.supplier_id,
      originalProductId: exOrigProdId,
      originalQty: exOrigQty,
      replacementProductId: exReplProdId,
      replacementQty: exReplQty,
      reason: exReason,
    });

    setExOrigProdId('');
    setExReplProdId('');
  };

  // Agendar Compromiso de Reposición
  const handleCreateReplacement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!repProdId) {
      toast.error('Seleccione el producto para el compromiso de reposición');
      return;
    }

    createSupplierReplacement({
      originVisitId: visit.id,
      supplierId: visit.supplier_id,
      productId: repProdId,
      affectedQty: repQty,
      agreedQty: repQty,
      expectedDeliveryDate: repDate || editNextVisitDate || getOffsetDateStr(7),
      notes: repNotes.trim() || undefined,
    });

    setRepProdId('');
    setRepQty(1);
    setRepNotes('');
  };

  // Reportar Incidencia de Producto en Mal Estado (con opción de reposición automática)
  const handleReportIncident = (e: React.FormEvent) => {
    e.preventDefault();
    if (!incProductId) {
      toast.error('Seleccione el producto en mal estado');
      return;
    }
    if (!incDamageReason.trim()) {
      toast.error('Indique el motivo o descripción del mal estado');
      return;
    }

    const prod = products.find((p) => p.id === incProductId);
    const estimatedValue = Number((incAffectedQty * (prod?.cost_price || 0)).toFixed(2));

    reportSupplierIncident({
      visit_id: visit.id,
      supplier_id: visit.supplier_id,
      product_id: incProductId,
      affected_qty: incAffectedQty,
      damage_reason: incDamageReason.trim(),
      estimated_value: estimatedValue,
      lot_number: incLotNumber.trim() || undefined,
      schedule_replacement: incScheduleReplacement,
      expected_delivery_date: incRepDate || editNextVisitDate || getOffsetDateStr(7),
      replacement_notes: incRepNotes.trim() || undefined,
    });

    setIncProductId('');
    setIncAffectedQty(1);
    setIncDamageReason('');
    setIncLotNumber('');
    setIncRepNotes('');
  };

  // Solicitar reposición rápida desde un producto dañado ya reportado
  const handleRequestReplacementFromIncident = (inc: any) => {
    createSupplierReplacement({
      originVisitId: visit.id,
      originIncidentId: inc.id,
      supplierId: visit.supplier_id,
      productId: inc.product_id,
      affectedQty: inc.affected_qty,
      agreedQty: inc.affected_qty,
      expectedDeliveryDate: editNextVisitDate || visit.next_visit_date || getOffsetDateStr(7),
      notes: `Reposición vinculada a ${inc.incident_number}: ${inc.damage_reason}`,
    });
  };

  // Descargar Acta en PDF
  const handleDownloadActa = () => {
    const doc = generateActaVisitaPdf({
      visit,
      supplierName: supplier?.business_name || 'Proveedor',
      supplierRuc: supplier?.ruc || '1790000000001',
      receiverName: user?.full_name || 'Personal ERP / POS Ecuador',
      items: itemsOfVisit,
      incidents: incidentsOfVisit,
      replacements: replacementsOfVisit,
    });
    doc.save(`Acta_Visita_${visit.visit_number}.pdf`);
    toast.success('Acta de visita descargada en formato PDF');
  };

  // Cerrar Visita Formalmente
  const handleCloseVisit = () => {
    if (visit.status === 'finalizada') {
      toast.info('Esta visita ya ha sido cerrada previamente');
      return;
    }
    closeSupplierVisit(visit.id, closingNotes, {
      next_visit_date: editNextVisitDate,
      next_visit_notes: editNextVisitNotes,
      invoice_amount: parsedEditInvoice,
      payment_amount: parsedEditPayment,
      payment_method: editPaymentMethod,
      payment_reference: editPaymentRef,
    });
  };

  const currentPaymentStatus = computeVisitPaymentStatus(visit.invoice_amount, visit.payment_amount);
  const currentPendingBalance = Math.max(
    0,
    Number(((visit.invoice_amount || 0) - (visit.payment_amount || 0)).toFixed(2))
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Expediente Digital: ${visit?.visit_number || 'Visita'}`}
      subtitle={`Proveedor: ${supplier?.trade_name || supplier?.business_name || 'Proveedor'} • Vendedor: ${visit?.sales_rep_name || 'N/A'}`}
      maxWidth="5xl"
      footer={
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              icon={<Printer className="w-4 h-4" />}
              onClick={handleDownloadActa}
            >
              Imprimir / PDF Acta
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cerrar Expediente
            </Button>
            {visit.status !== 'finalizada' && (
              <Button
                variant="primary"
                icon={<CheckCircle className="w-4 h-4" />}
                onClick={() => setActiveTab('cierre')}
              >
                Finalizar Visita
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Cabecera del Expediente */}
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <span className="text-slate-400 font-semibold block uppercase text-[10px]">Estado Visita</span>
            <span className="font-bold text-slate-800 dark:text-white capitalize">
              {visit.status.replace('_', ' ')}
            </span>
          </div>

          <div>
            <span className="text-slate-400 font-semibold block uppercase text-[10px]">Llegada</span>
            <span className="font-medium text-slate-800 dark:text-white flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-brand-500 shrink-0" />
              {new Date(visit.check_in_time).toLocaleString('es-EC', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>

          <div>
            <span className="text-slate-400 font-semibold block uppercase text-[10px]">Factura / Guía Ref</span>
            <span className="font-mono font-medium text-slate-800 dark:text-white truncate block">
              {visit.invoice_or_doc_ref || 'Sin documento'}
            </span>
          </div>

          <div>
            <span className="text-slate-400 font-semibold block uppercase text-[10px]">Pago Factura</span>
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 block">
              ${Number(visit.payment_amount || 0).toFixed(2)}
              {Number(visit.invoice_amount || 0) > 0 && (
                <span className="text-slate-400 font-normal"> / ${Number(visit.invoice_amount).toFixed(2)}</span>
              )}
            </span>
            <span className="text-[10px] capitalize text-slate-500">
              {currentPaymentStatus === 'pagado'
                ? `Pagado (${visit.payment_method || 'efectivo'})`
                : currentPaymentStatus === 'parcial'
                ? `Parcial • Saldo $${currentPendingBalance.toFixed(2)}`
                : 'Pendiente'}
            </span>
          </div>

          <div>
            <span className="text-slate-400 font-semibold block uppercase text-[10px]">Próxima Visita</span>
            <span className="font-bold text-blue-700 dark:text-blue-400 flex items-center gap-1">
              <CalendarClock className="w-3.5 h-3.5 shrink-0" />
              {formatDateShort(visit.next_visit_date)}
            </span>
          </div>

          <div>
            <span className="text-slate-400 font-semibold block uppercase text-[10px]">Mal Estado / Rep.</span>
            <span className="font-medium">
              {incidentsOfVisit.length > 0 || replacementsOfVisit.some((r) => r.status !== 'completada') ? (
                <span className="text-rose-600 dark:text-rose-400 font-bold flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  {incidentsOfVisit.length} daño(s) • {replacementsOfVisit.filter((r) => r.status !== 'completada').length} rep.
                </span>
              ) : (
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">Sin anomalías</span>
              )}
            </span>
          </div>
        </div>

        {/* Pestañas del Expediente */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 gap-1 overflow-x-auto text-xs font-semibold">
          {[
            { id: 'recepcion', label: `Mercadería Recibida (${itemsOfVisit.length})`, icon: <Boxes className="w-4 h-4" /> },
            { id: 'pago_seguimiento', label: 'Pago & Próxima Visita', icon: <DollarSign className="w-4 h-4 text-emerald-600" /> },
            { id: 'incidencias', label: `Mal Estado (${incidentsOfVisit.length})`, icon: <AlertTriangle className="w-4 h-4 text-rose-500" /> },
            { id: 'reposiciones', label: `Reposiciones (${replacementsOfVisit.length})`, icon: <CalendarClock className="w-4 h-4 text-blue-500" /> },
            { id: 'nuevo_producto', label: 'Crear Producto', icon: <PackagePlus className="w-4 h-4" /> },
            { id: 'retiros', label: `Retiros (${returnsOfVisit.length})`, icon: <RotateCcw className="w-4 h-4" /> },
            { id: 'cambios', label: `Cambios (${exchangesOfVisit.length})`, icon: <ArrowRightLeft className="w-4 h-4" /> },
            { id: 'cierre', label: 'Acta & Cierre', icon: <FileCheck2 className="w-4 h-4" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-1.5 px-3 py-2.5 border-b-2 whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'border-brand-600 text-brand-600 dark:text-brand-400 dark:border-brand-400'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* 1. TAB: RECEPCIÓN DE MERCADERÍA */}
        {activeTab === 'recepcion' && (
          <div className="space-y-6">
            {visit.status !== 'finalizada' && (
              <form onSubmit={handleAddReceiptItem} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/50 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Registrar Línea de Mercadería Entregada
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    Las unidades aceptadas se sumarán al Kardex automáticamente
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Producto del Catálogo
                    </label>
                    <select
                      value={selectedProductId}
                      onChange={(e) => handleSelectProduct(e.target.value)}
                      className="input-field"
                      required
                    >
                      <option value="">-- Seleccionar Producto --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.internal_code}) — Stock Actual: {p.current_stock}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Costo Unitario ($)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={receiptCost}
                      onChange={(e) => setReceiptCost(parseFloat(e.target.value) || 0)}
                      className="input-field"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Cant. Declarada
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={declaredQty}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        setDeclaredQty(val);
                        setAcceptedQty(val);
                      }}
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-emerald-600 mb-1">
                      Cant. Aceptada (Venta)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={acceptedQty}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        setAcceptedQty(val);
                        setRejectedQty(Math.max(0, declaredQty - val));
                      }}
                      className="input-field font-bold text-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-rose-500 mb-1">
                      Cant. Rechazada / Dañada
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={rejectedQty}
                      onChange={(e) => setRejectedQty(parseInt(e.target.value) || 0)}
                      className="input-field font-bold text-rose-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Lote
                    </label>
                    <input
                      type="text"
                      placeholder="L-2026-X"
                      value={receiptLot}
                      onChange={(e) => setReceiptLot(e.target.value)}
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Caducidad
                    </label>
                    <input
                      type="date"
                      value={receiptExpiry}
                      onChange={(e) => setReceiptExpiry(e.target.value)}
                      className="input-field"
                    />
                  </div>
                </div>

                {rejectedQty > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-rose-600 mb-1">
                      Motivo de Rechazo o Daño Físico (Se enviará a cuarentena)
                    </label>
                    <input
                      type="text"
                      placeholder="Ej: Empaque roto, frasco quebrado, fuga de líquido"
                      value={differenceReason}
                      onChange={(e) => setDifferenceReason(e.target.value)}
                      className="input-field border-rose-300 text-rose-700"
                      required
                    />
                  </div>
                )}

                <div className="flex justify-end">
                  <Button type="submit" size="sm" icon={<Plus className="w-4 h-4" />}>
                    Confirmar Línea de Mercadería
                  </Button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-850 font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Producto</th>
                    <th className="px-4 py-3 text-center">Declarado</th>
                    <th className="px-4 py-3 text-center">Aceptado</th>
                    <th className="px-4 py-3 text-center">Rechazado</th>
                    <th className="px-4 py-3 text-right">Costo Unit.</th>
                    <th className="px-4 py-3 text-right">Subtotal Aceptado</th>
                    <th className="px-4 py-3">Estado Línea</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {itemsOfVisit.length > 0 ? (
                    itemsOfVisit.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-850">
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                          {item.product_name}
                          {item.is_new_product && (
                            <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] bg-brand-100 text-brand-800 dark:bg-brand-950 dark:text-brand-300 font-bold">
                              NUEVO
                            </span>
                          )}
                          {item.lot_number && (
                            <span className="block text-[10px] text-slate-400 font-mono">
                              Lote: {item.lot_number} • Vence: {item.expiration_date || 'N/A'}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center font-mono">{item.declared_qty}</td>
                        <td className="px-4 py-3 text-center font-bold text-emerald-600 font-mono">
                          {item.accepted_qty}
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-rose-600 font-mono">
                          {item.rejected_qty}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">${item.unit_cost.toFixed(2)}</td>
                        <td className="px-4 py-3 text-right font-bold font-mono">
                          ${(item.accepted_qty * item.unit_cost).toFixed(2)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={item.rejected_qty > 0 ? 'danger' : 'success'}>
                            {item.status.replace('_', ' ')}
                          </Badge>
                          {item.difference_reason && (
                            <p className="text-[10px] text-rose-500 mt-0.5">{item.difference_reason}</p>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        No se ha registrado mercadería para esta visita todavía.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 2. TAB: PAGO DE FACTURA AL PROVEEDOR & PRÓXIMA VISITA */}
        {activeTab === 'pago_seguimiento' && (
          <form onSubmit={handleSavePaymentAndNextVisit} className="space-y-5 text-xs">
            {/* Pago de Factura */}
            <div className="p-4 rounded-xl bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4" />
                    Pago (Monto) de Factura al Proveedor
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Registre o actualice el valor de factura, el monto pagado y el saldo pendiente con el proveedor.
                  </p>
                </div>
                <Badge
                  variant={
                    previewPaymentStatus === 'pagado'
                      ? 'success'
                      : previewPaymentStatus === 'parcial'
                      ? 'warning'
                      : 'neutral'
                  }
                >
                  {previewPaymentStatus === 'pagado'
                    ? 'PAGADO'
                    : previewPaymentStatus === 'parcial'
                    ? `PAGO PARCIAL • SALDO $${previewPendingBalance.toFixed(2)}`
                    : 'PENDIENTE DE PAGO'}
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    N° Factura / Guía
                  </label>
                  <input
                    type="text"
                    placeholder="FAC-001-002-000123"
                    value={editInvoiceRef}
                    onChange={(e) => setEditInvoiceRef(e.target.value)}
                    className="input-field font-mono"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Monto Total Factura ($)
                    </label>
                    {totalReceivedAmount > 0 && (
                      <button
                        type="button"
                        onClick={() => setEditInvoiceAmount(totalReceivedAmount.toFixed(2))}
                        className="text-[10px] font-bold text-brand-600 hover:underline"
                      >
                        Usar recibido (${totalReceivedAmount.toFixed(2)})
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={editInvoiceAmount}
                    onChange={(e) => setEditInvoiceAmount(e.target.value)}
                    className="input-field font-mono font-semibold"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      Monto Pagado ($)
                    </label>
                    {parsedEditInvoice > 0 && (
                      <button
                        type="button"
                        onClick={() => setEditPaymentAmount(parsedEditInvoice.toFixed(2))}
                        className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        Pagar total
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={editPaymentAmount}
                    onChange={(e) => setEditPaymentAmount(e.target.value)}
                    className="input-field font-mono font-bold text-emerald-700 dark:text-emerald-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Forma de Pago
                  </label>
                  <select
                    value={editPaymentMethod}
                    onChange={(e) => setEditPaymentMethod(e.target.value as SupplierPaymentMethod)}
                    className="input-field"
                  >
                    <option value="efectivo">Efectivo</option>
                    <option value="transferencia">Transferencia Bancaria</option>
                    <option value="cheque">Cheque</option>
                    <option value="credito">Crédito / A plazo</option>
                    <option value="pendiente">Pendiente de pago</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Referencia / Comprobante de Pago
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Recibo de caja #102, Transferencia Pichincha #9981"
                    value={editPaymentRef}
                    onChange={(e) => setEditPaymentRef(e.target.value)}
                    className="input-field"
                  />
                </div>

                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                  <span className="text-slate-500 font-semibold">Saldo Pendiente por Pagar:</span>
                  <span className={`font-mono text-base font-extrabold ${previewPendingBalance > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                    ${previewPendingBalance.toFixed(2)}
                  </span>
                </div>
              </div>

              {editPaymentMethod === 'efectivo' && cashPaymentDelta > 0 && openCashSession && (
                <label className="flex items-center gap-2 pt-1 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={registerCashDelta}
                    onChange={(e) => setRegisterCashDelta(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  <Wallet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    Registrar egreso adicional de ${cashPaymentDelta.toFixed(2)} en el turno de caja activo ({openCashSession.session_number})
                  </span>
                </label>
              )}
            </div>

            {/* Próxima Visita */}
            <div className="p-4 rounded-xl bg-blue-50/40 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/50 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                    <CalendarClock className="w-4 h-4" />
                    Programación de Próxima Visita
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Defina cuándo regresará este proveedor para nuevas entregas, cobros o reposiciones.
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {[
                    { label: '+7 días', days: 7 },
                    { label: '+15 días', days: 15 },
                    { label: '+30 días', days: 30 },
                  ].map((opt) => (
                    <button
                      key={opt.days}
                      type="button"
                      onClick={() => setEditNextVisitDate(getOffsetDateStr(opt.days))}
                      className="px-2 py-1 rounded bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-800 text-[10px] font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-100"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Fecha de Próxima Visita
                  </label>
                  <input
                    type="date"
                    value={editNextVisitDate}
                    onChange={(e) => setEditNextVisitDate(e.target.value)}
                    className="input-field font-semibold"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Notas / Pedidos para la Próxima Visita
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Traer reposición pendiente y pedido de bebidas para fin de semana..."
                    value={editNextVisitNotes}
                    onChange={(e) => setEditNextVisitNotes(e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" size="md" isLoading={isSavingPayment} icon={<Save className="w-4 h-4" />}>
                Guardar Pago & Próxima Visita
              </Button>
            </div>
          </form>
        )}

        {/* 3. TAB: CREAR PRODUCTO NUEVO EN VISITA */}
        {activeTab === 'nuevo_producto' && (
          <form onSubmit={handleCreateProductInVisit} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/50 space-y-4">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                Incorporación Rápida de Producto Nuevo
              </h4>
              <p className="text-xs text-slate-500">
                Permite crear un producto que el proveedor trae por primera vez, vinculándolo automáticamente a este proveedor y recepción.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Código Interno Único *
                </label>
                <input
                  type="text"
                  placeholder="Ej: BEB-008"
                  value={npCode}
                  onChange={(e) => setNpCode(e.target.value)}
                  className="input-field"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Código de Barras EAN
                </label>
                <input
                  type="text"
                  placeholder="786..."
                  value={npBarcode}
                  onChange={(e) => setNpBarcode(e.target.value)}
                  className="input-field"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Categoría
                </label>
                <select
                  value={npCategory}
                  onChange={(e) => setNpCategory(e.target.value)}
                  className="input-field"
                >
                  <option value="">General</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nombre Completo del Producto *
                </label>
                <input
                  type="text"
                  placeholder="Ej: Jugo Del Valle Naranja 1L Tetrapack"
                  value={npName}
                  onChange={(e) => setNpName(e.target.value)}
                  className="input-field"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Marca
                </label>
                <input
                  type="text"
                  placeholder="Ej: Del Valle"
                  value={npBrand}
                  onChange={(e) => setNpBrand(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Costo de Compra ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={npCost}
                  onChange={(e) => setNpCost(parseFloat(e.target.value) || 0)}
                  className="input-field font-semibold"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Precio de Venta ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={npSalePrice}
                  onChange={(e) => setNpSalePrice(parseFloat(e.target.value) || 0)}
                  className="input-field font-bold text-emerald-600"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tarifa IVA Ecuador
                </label>
                <select
                  value={npIvaRate}
                  onChange={(e) => setNpIvaRate(parseFloat(e.target.value))}
                  className="input-field"
                >
                  <option value={15.0}>15% (Tarifa General)</option>
                  <option value={0.0}>0% (Canasta Básica)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-brand-600 mb-1">
                  Cant. Recibida Ahora
                </label>
                <input
                  type="number"
                  min="1"
                  value={npAcceptedQty}
                  onChange={(e) => setNpAcceptedQty(parseInt(e.target.value) || 1)}
                  className="input-field font-bold text-brand-600"
                  required
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" size="md" icon={<PackagePlus className="w-4 h-4" />}>
                Crear Producto e Ingresar a Recepción
              </Button>
            </div>
          </form>
        )}

        {/* 4. TAB: MERCADERÍA QUE SE LLEVA EL PROVEEDOR */}
        {activeTab === 'retiros' && (
          <div className="space-y-6">
            {visit.status !== 'finalizada' && (
              <form onSubmit={handleRegisterReturn} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/50 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Registrar Retiro Físico de Mercadería
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Producto a Retirar
                    </label>
                    <select
                      value={returnProductId}
                      onChange={(e) => setReturnProductId(e.target.value)}
                      className="input-field"
                      required
                    >
                      <option value="">-- Seleccionar --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (Cuarentena: {p.quarantine_stock || 0} | Vendible: {p.current_stock})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Cantidad
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={returnQty}
                      onChange={(e) => setReturnQty(parseInt(e.target.value) || 1)}
                      className="input-field"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Motivo de Salida
                    </label>
                    <select
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                      className="input-field"
                    >
                      <option value="Producto con daño físico / tara">Producto Dañado / Tara</option>
                      <option value="Producto vencido o próximo a caducar">Producto Vencido</option>
                      <option value="Error de despacho / Producto equivocado">Error de Despacho</option>
                      <option value="Retiro comercial acordado">Retiro Comercial</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={confirmDeparture}
                      onChange={(e) => setConfirmDeparture(e.target.checked)}
                      className="rounded border-slate-300 text-brand-600"
                    />
                    <span>Confirmar que la mercadería ya cruzó la puerta físicamente</span>
                  </label>

                  <Button type="submit" size="sm" icon={<RotateCcw className="w-4 h-4" />}>
                    Registrar Retiro
                  </Button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {returnsOfVisit.map((ret) => (
                <div key={ret.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{ret.return_number}</span>
                      <Badge variant={ret.status === 'retirado_confirmado' ? 'success' : 'warning'}>
                        {ret.status.replace('_', ' ')}
                      </Badge>
                    </div>
                    <p className="text-slate-500 mt-1">
                      {(ret.items || []).length > 0
                        ? (ret.items || []).map((i) => `${i.quantity}x ${i.product_name} (${i.reason})`).join(', ')
                        : ret.notes || 'Retiro registrado'}
                    </p>
                  </div>

                  <span className="font-mono text-slate-400">
                    {new Date(ret.created_at).toLocaleTimeString('es-EC')}
                  </span>
                </div>
              ))}
              {returnsOfVisit.length === 0 && (
                <p className="text-center py-8 text-xs text-slate-400">
                  El proveedor no ha retirado mercadería durante esta visita.
                </p>
              )}
            </div>
          </div>
        )}

        {/* 5. TAB: CAMBIOS MANO A MANO */}
        {activeTab === 'cambios' && (
          <div className="space-y-6">
            {visit.status !== 'finalizada' && (
              <form onSubmit={handleProcessExchange} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/50 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Intercambio Mano a Mano (Producto Dañado por Reemplazo Nuevo)
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-950/60 bg-rose-50/30 dark:bg-rose-950/20 space-y-2">
                    <span className="text-[11px] font-bold text-rose-600 block uppercase">
                      1. Producto que Sale (Dañado/Vencido)
                    </span>
                    <select
                      value={exOrigProdId}
                      onChange={(e) => setExOrigProdId(e.target.value)}
                      className="input-field"
                      required
                    >
                      <option value="">-- Seleccionar --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      placeholder="Cantidad"
                      value={exOrigQty}
                      onChange={(e) => setExOrigQty(parseInt(e.target.value) || 1)}
                      className="input-field"
                      required
                    />
                  </div>

                  <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-950/60 bg-emerald-50/30 dark:bg-emerald-950/20 space-y-2">
                    <span className="text-[11px] font-bold text-emerald-600 block uppercase">
                      2. Producto de Reemplazo (Nuevo y Aceptado)
                    </span>
                    <select
                      value={exReplProdId}
                      onChange={(e) => setExReplProdId(e.target.value)}
                      className="input-field"
                      required
                    >
                      <option value="">-- Seleccionar --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      placeholder="Cantidad"
                      value={exReplQty}
                      onChange={(e) => setExReplQty(parseInt(e.target.value) || 1)}
                      className="input-field"
                      required
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button type="submit" size="sm" icon={<ArrowRightLeft className="w-4 h-4" />}>
                    Procesar Cambio e Impactar Kardex
                  </Button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {exchangesOfVisit.map((exc) => (
                <div key={exc.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white">{exc.exchange_number}</span>
                    <p className="text-slate-500 mt-1">
                      {(exc.items || []).length > 0
                        ? (exc.items || []).map((i) => `Se cambió ${i.original_qty}x ${i.original_product_name} por ${i.replacement_qty}x ${i.replacement_product_name}`).join(', ')
                        : exc.notes || 'Cambio mano a mano registrado'}
                    </p>
                    <span className="text-[11px] text-slate-400">
                      Diferencia: ${Number(exc.price_difference || 0).toFixed(2)} ({exc.treatment_of_difference || 'Sin diferencia'})
                    </span>
                  </div>
                  <Badge variant="success">Completado</Badge>
                </div>
              ))}
              {exchangesOfVisit.length === 0 && (
                <p className="text-center py-8 text-xs text-slate-400">
                  No se han registrado intercambios de productos en esta visita.
                </p>
              )}
            </div>
          </div>
        )}

        {/* 6. TAB: PRODUCTOS EN MAL ESTADO & SOLICITUD DE REPOSICIÓN */}
        {activeTab === 'incidencias' && (
          <div className="space-y-6">
            <form onSubmit={handleReportIncident} className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/30 dark:bg-rose-950/20 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                  Reportar Producto en Mal Estado y Solicitar Reposición
                </h4>
                <span className="text-[11px] text-slate-500">
                  Envía a cuarentena y programa la reposición automática con el proveedor
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Producto en Mal Estado *
                  </label>
                  <select
                    value={incProductId}
                    onChange={(e) => setIncProductId(e.target.value)}
                    className="input-field"
                    required
                  >
                    <option value="">-- Seleccionar Producto --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.internal_code}) — Costo: ${p.cost_price.toFixed(2)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Cantidad en Mal Estado *
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={incAffectedQty}
                    onChange={(e) => setIncAffectedQty(Math.max(1, parseInt(e.target.value) || 1))}
                    className="input-field font-bold text-rose-600"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Lote (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: L-2026-A"
                    value={incLotNumber}
                    onChange={(e) => setIncLotNumber(e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Motivo / Descripción del Mal Estado *
                </label>
                <input
                  type="text"
                  placeholder="Ej: Envase abollado, sello de seguridad roto, producto vencido o con humedad..."
                  value={incDamageReason}
                  onChange={(e) => setIncDamageReason(e.target.value)}
                  className="input-field"
                  required
                />
              </div>

              {/* Vinculación directa con Reposición */}
              <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/50 space-y-3">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-blue-700 dark:text-blue-400">
                  <input
                    type="checkbox"
                    checked={incScheduleReplacement}
                    onChange={(e) => setIncScheduleReplacement(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Agendar compromiso de reposición automáticamente para este producto</span>
                </label>

                {incScheduleReplacement && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Fecha Prometida de Reposición
                      </label>
                      <input
                        type="date"
                        value={incRepDate}
                        onChange={(e) => setIncRepDate(e.target.value)}
                        className="input-field py-2 text-xs"
                        required
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Notas de Reposición (Opcional)
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: El proveedor repondrá sin costo en la próxima visita"
                        value={incRepNotes}
                        onChange={(e) => setIncRepNotes(e.target.value)}
                        className="input-field py-2 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <Button type="submit" variant="danger" size="sm" icon={<AlertTriangle className="w-4 h-4" />}>
                  {incScheduleReplacement ? 'Reportar Mal Estado y Agendar Reposición' : 'Reportar Producto en Mal Estado'}
                </Button>
              </div>
            </form>

            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-rose-600">
                Productos en Mal Estado Registrados ({incidentsOfVisit.length})
              </h4>
              <span className="text-xs text-slate-400">
                Aislados en stock de cuarentena fuera del inventario vendible
              </span>
            </div>

            <div className="space-y-3">
              {incidentsOfVisit.map((inc) => {
                const linkedRep = replacementsOfVisit.find(
                  (r) => r.origin_incident_id === inc.id || (r.product_id === inc.product_id && r.affected_qty === inc.affected_qty)
                );
                return (
                  <div key={inc.id} className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/20 dark:bg-rose-950/20 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-rose-700 dark:text-rose-400">{inc.incident_number}</span>
                        <Badge variant={inc.status === 'resuelto' ? 'success' : inc.status === 'pendiente_reposicion' ? 'info' : 'danger'}>
                          {inc.status.replace('_', ' ')}
                        </Badge>
                        {linkedRep && (
                          <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-[10px] font-bold">
                            Reposición: {linkedRep.replacement_number} ({linkedRep.delivered_qty}/{linkedRep.agreed_qty})
                          </span>
                        )}
                      </div>

                      {!linkedRep && inc.status !== 'resuelto' && (
                        <Button
                          size="sm"
                          variant="outline"
                          icon={<RefreshCw className="w-3.5 h-3.5" />}
                          onClick={() => handleRequestReplacementFromIncident(inc)}
                        >
                          Solicitar Reposición
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-slate-600 dark:text-slate-300">
                      <div>
                        <span className="text-slate-400 block text-[10px]">Producto</span>
                        <span className="font-semibold text-slate-900 dark:text-white">{inc.product_name}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Cantidad en Mal Estado</span>
                        <span className="font-bold text-rose-600">{inc.affected_qty} unidades</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Valor Estimado</span>
                        <span className="font-mono font-bold">${Number(inc.estimated_value || 0).toFixed(2)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Ubicación Física</span>
                        <span>{inc.physical_location}</span>
                      </div>
                    </div>

                    <p className="text-slate-600 dark:text-slate-400 pt-1 border-t border-rose-200/50 dark:border-rose-900/30">
                      <span className="font-semibold">Motivo:</span> {inc.damage_reason}
                      {inc.lot_number ? ` • Lote: ${inc.lot_number}` : ''}
                    </p>
                  </div>
                );
              })}
              {incidentsOfVisit.length === 0 && (
                <p className="text-center py-8 text-xs text-slate-400">
                  No existen productos en mal estado reportados en este expediente.
                </p>
              )}
            </div>
          </div>
        )}

        {/* 7. TAB: COMPROMISOS DE REPOSICIÓN PENDIENTES */}
        {activeTab === 'reposiciones' && (
          <div className="space-y-6">
            <form onSubmit={handleCreateReplacement} className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/30 dark:bg-blue-950/20 space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                Agendar Compromiso de Reposición por Productos en Mal Estado / Faltantes
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Producto a Reponer *
                  </label>
                  <select
                    value={repProdId}
                    onChange={(e) => setRepProdId(e.target.value)}
                    className="input-field"
                    required
                  >
                    <option value="">-- Seleccionar --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.internal_code})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Cantidad Acordada *
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={repQty}
                    onChange={(e) => setRepQty(Math.max(1, parseInt(e.target.value) || 1))}
                    className="input-field font-bold"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Fecha Prometida de Reposición *
                  </label>
                  <input
                    type="date"
                    value={repDate}
                    onChange={(e) => setRepDate(e.target.value)}
                    className="input-field"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Motivo / Observaciones de Reposición
                </label>
                <input
                  type="text"
                  placeholder="Ej: Reposición por 4 unidades con empaque roto / caducadas"
                  value={repNotes}
                  onChange={(e) => setRepNotes(e.target.value)}
                  className="input-field"
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" size="sm" icon={<CalendarClock className="w-4 h-4" />}>
                  Agendar Compromiso de Reposición
                </Button>
              </div>
            </form>

            <div className="space-y-3">
              {replacementsOfVisit.map((rep) => {
                const remaining = Math.max(0, rep.agreed_qty - rep.delivered_qty);
                const deliveryQty = partialDeliveryQtys[rep.id] ?? remaining;
                const progressPct = rep.agreed_qty > 0 ? Math.min(100, Math.round((rep.delivered_qty / rep.agreed_qty) * 100)) : 0;

                return (
                  <div key={rep.id} className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/40 bg-blue-50/20 dark:bg-blue-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-blue-700 dark:text-blue-400">{rep.replacement_number}</span>
                        <Badge variant={rep.status === 'completada' ? 'success' : rep.status === 'entrega_parcial' ? 'warning' : 'info'}>
                          {rep.status.replace('_', ' ')}
                        </Badge>
                        <span className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          {rep.delivered_qty} / {rep.agreed_qty} repuestas
                        </span>
                      </div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {rep.agreed_qty}x {rep.product_name}
                      </p>
                      {rep.notes && (
                        <p className="text-slate-500 text-[11px]">{rep.notes}</p>
                      )}
                      <div className="flex items-center gap-3">
                        <span className="text-slate-400 text-[11px]">
                          Fecha Prometida: <span className="font-bold text-slate-700 dark:text-slate-200">{formatDateShort(rep.expected_delivery_date)}</span>
                        </span>
                        <div className="w-24 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${rep.status === 'completada' ? 'bg-emerald-500' : 'bg-blue-500'}`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {rep.status !== 'completada' && remaining > 0 && (
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-slate-500">Cant.:</span>
                          <input
                            type="number"
                            min={1}
                            max={remaining}
                            value={deliveryQty}
                            onChange={(e) =>
                              setPartialDeliveryQtys((prev) => ({
                                ...prev,
                                [rep.id]: Math.max(1, Math.min(remaining, parseInt(e.target.value) || 1)),
                              }))
                            }
                            className="w-16 px-2 py-1 text-center font-mono font-bold text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <Button
                          size="sm"
                          variant="primary"
                          icon={<CheckCircle className="w-3.5 h-3.5" />}
                          onClick={() => fulfillSupplierReplacement(rep.id, deliveryQty)}
                        >
                          Recibir Reposición
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
              {replacementsOfVisit.length === 0 && (
                <p className="text-center py-8 text-xs text-slate-400">
                  No hay compromisos de reposición pactados en esta visita.
                </p>
              )}
            </div>
          </div>
        )}

        {/* 8. TAB: CIERRE Y RESUMEN DEL ACTA */}
        {activeTab === 'cierre' && (
          <div className="space-y-6">
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-brand-600" />
                <span>Resumen de Cierre de Visita & Generación de Acta</span>
              </h4>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2">
                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Aceptadas</span>
                  <span className="text-base font-extrabold text-emerald-600">
                    {itemsOfVisit.reduce((acc, i) => acc + i.accepted_qty, 0)} unid.
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Mal Estado</span>
                  <span className="text-base font-extrabold text-rose-600">
                    {incidentsOfVisit.reduce((acc, i) => acc + i.affected_qty, 0)} unid.
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Retirados</span>
                  <span className="text-base font-extrabold text-amber-600">
                    {returnsOfVisit.reduce((acc, r) => acc + (r.items || []).reduce((s, i) => s + i.quantity, 0), 0)} unid.
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Reposiciones</span>
                  <span className="text-base font-extrabold text-blue-600">
                    {replacementsOfVisit.length} pactada(s)
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/50">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Pago Factura</span>
                  <span className="text-base font-extrabold font-mono text-emerald-700 dark:text-emerald-400">
                    ${Number(visit.payment_amount || 0).toFixed(2)}
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/50">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Próxima Visita</span>
                  <span className="text-sm font-extrabold text-blue-700 dark:text-blue-400">
                    {formatDateShort(editNextVisitDate || visit.next_visit_date)}
                  </span>
                </div>
              </div>

              {visit.status !== 'finalizada' ? (
                <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Confirmar Próxima Visita
                      </label>
                      <input
                        type="date"
                        value={editNextVisitDate}
                        onChange={(e) => setEditNextVisitDate(e.target.value)}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Confirmar Pago Factura ($)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editPaymentAmount}
                        onChange={(e) => setEditPaymentAmount(e.target.value)}
                        className="input-field font-mono font-bold text-emerald-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Forma de Pago
                      </label>
                      <select
                        value={editPaymentMethod}
                        onChange={(e) => setEditPaymentMethod(e.target.value as SupplierPaymentMethod)}
                        className="input-field"
                      >
                        <option value="efectivo">Efectivo</option>
                        <option value="transferencia">Transferencia</option>
                        <option value="cheque">Cheque</option>
                        <option value="credito">Crédito</option>
                        <option value="pendiente">Pendiente</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Observaciones Finales de Cierre de Visita
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Detalles adicionales, acuerdos de pago o notas para la siguiente visita..."
                      value={closingNotes}
                      onChange={(e) => setClosingNotes(e.target.value)}
                      className="input-field"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button
                      variant="primary"
                      size="lg"
                      icon={<CheckCircle className="w-5 h-5" />}
                      onClick={handleCloseVisit}
                    >
                      Cerrar y Firmar Expediente Formalmente
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <CheckCircle className="w-5 h-5" />
                    <div>
                      <p className="font-bold">Esta visita fue finalizada exitosamente</p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                        Check-out registrado el {visit.check_out_time ? new Date(visit.check_out_time).toLocaleString('es-EC') : 'N/A'}. Acta digital archivada.
                      </p>
                    </div>
                  </div>

                  <Button size="sm" onClick={handleDownloadActa} icon={<Printer className="w-4 h-4" />}>
                    Descargar Acta PDF
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
