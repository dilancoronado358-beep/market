import React, { useState } from 'react';
import { Modal } from '../../components/common/Modal';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Badge } from '../../components/common/Badge';
import { useStore } from '../../context/StoreContext';
import { SupplierPaymentMethod } from '../../types/database';
import { computeVisitPaymentStatus } from '../../lib/databaseState';
import {
  Truck,
  DollarSign,
  CalendarClock,
  AlertTriangle,
  Plus,
  Trash2,
  CheckCircle2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';

interface NewVisitModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVisitCreated: (visit: any) => void;
}

interface DraftDamagedItem {
  product_id: string;
  product_name: string;
  affected_qty: number;
  damage_reason: string;
  lot_number?: string;
  schedule_replacement: boolean;
  expected_delivery_date: string;
  replacement_notes?: string;
}

const getOffsetDateStr = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const NewVisitModal: React.FC<NewVisitModalProps> = ({
  isOpen,
  onClose,
  onVisitCreated,
}) => {
  const { suppliers, products, cashSessions, createSupplierVisit, createSupplier } = useStore();

  // 1. Datos generales de llegada
  const [supplierId, setSupplierId] = useState('');
  const [salesRepName, setSalesRepName] = useState('');
  const [reason, setReason] = useState('Entrega regular de mercadería y revisión de inventario');
  const [invoiceRef, setInvoiceRef] = useState('');
  const [notes, setNotes] = useState('');

  // Registro rápido de proveedor si no hay ninguno
  const [showQuickSupplier, setShowQuickSupplier] = useState(false);
  const [qsRuc, setQsRuc] = useState('');
  const [qsName, setQsName] = useState('');
  const [qsPhone, setQsPhone] = useState('');

  // 2. Pago (monto) de factura al proveedor
  const [invoiceAmount, setInvoiceAmount] = useState<string>('');
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<SupplierPaymentMethod>('efectivo');
  const [paymentReference, setPaymentReference] = useState('');
  const [registerCashOutflow, setRegisterCashOutflow] = useState(false);

  // 3. Próxima visita
  const [nextVisitDate, setNextVisitDate] = useState<string>('');
  const [nextVisitNotes, setNextVisitNotes] = useState<string>('');

  // 4. Productos en mal estado / reposición
  const [damagedItems, setDamagedItems] = useState<DraftDamagedItem[]>([]);
  const [dmgProductId, setDmgProductId] = useState('');
  const [dmgQty, setDmgQty] = useState<number>(1);
  const [dmgReason, setDmgReason] = useState('');
  const [dmgLot, setDmgLot] = useState('');
  const [dmgScheduleReplacement, setDmgScheduleReplacement] = useState(true);
  const [dmgExpectedDate, setDmgExpectedDate] = useState(() => getOffsetDateStr(7));

  const [isSubmitting, setIsSubmitting] = useState(false);

  const openCashSession = cashSessions.find((s) => s.status === 'abierta');

  const parsedInvoiceAmount = Math.max(0, parseFloat(invoiceAmount) || 0);
  const parsedPaymentAmount = Math.max(0, parseFloat(paymentAmount) || 0);
  const computedPaymentStatus = computeVisitPaymentStatus(parsedInvoiceAmount, parsedPaymentAmount);
  const pendingBalance = Math.max(0, Number((parsedInvoiceAmount - parsedPaymentAmount).toFixed(2)));

  const resetForm = () => {
    setSupplierId('');
    setSalesRepName('');
    setReason('Entrega regular de mercadería y revisión de inventario');
    setInvoiceRef('');
    setNotes('');
    setInvoiceAmount('');
    setPaymentAmount('');
    setPaymentMethod('efectivo');
    setPaymentReference('');
    setRegisterCashOutflow(false);
    setNextVisitDate('');
    setNextVisitNotes('');
    setDamagedItems([]);
    setDmgProductId('');
    setDmgQty(1);
    setDmgReason('');
    setDmgLot('');
    setDmgScheduleReplacement(true);
    setDmgExpectedDate(getOffsetDateStr(7));
    setShowQuickSupplier(false);
    setQsRuc('');
    setQsName('');
    setQsPhone('');
  };

  const handleQuickCreateSupplier = async () => {
    if (!qsRuc.trim() || !qsName.trim()) {
      toast.error('Ingrese RUC y Nombre Comercial del proveedor');
      return;
    }
    try {
      const created = await createSupplier({
        ruc: qsRuc.trim(),
        business_name: qsName.trim(),
        trade_name: qsName.trim(),
        address: 'Ecuador',
        city: 'Quito',
        phone: qsPhone.trim() || undefined,
        payment_terms_days: 15,
        lead_time_days: 2,
        is_active: true,
      });
      if (created?.id) {
        setSupplierId(created.id);
        setShowQuickSupplier(false);
        setQsRuc('');
        setQsName('');
        setQsPhone('');
      }
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo crear el proveedor');
    }
  };

  const handleAddDamagedItem = () => {
    if (!dmgProductId) {
      toast.error('Seleccione el producto en mal estado');
      return;
    }
    if (dmgQty <= 0) {
      toast.error('La cantidad afectada debe ser mayor a 0');
      return;
    }
    const reasonClean = dmgReason.trim() || 'Producto en mal estado / requiere reposición';
    const prod = products.find((p) => p.id === dmgProductId);

    setDamagedItems((prev) => [
      ...prev,
      {
        product_id: dmgProductId,
        product_name: prod?.name || 'Producto',
        affected_qty: dmgQty,
        damage_reason: reasonClean,
        lot_number: dmgLot.trim() || undefined,
        schedule_replacement: dmgScheduleReplacement,
        expected_delivery_date: dmgExpectedDate || nextVisitDate || getOffsetDateStr(7),
      },
    ]);

    setDmgProductId('');
    setDmgQty(1);
    setDmgReason('');
    setDmgLot('');
    toast.success(`Agregado a lista de mal estado / reposición: ${prod?.name || 'Producto'}`);
  };

  const handleRemoveDamagedItem = (index: number) => {
    setDamagedItems((prev) => prev.filter((_, i) => i !== index));
  };

  const submitVisit = async () => {
    if (isSubmitting) return;

    if (!supplierId) {
      toast.error('Seleccione la empresa proveedora antes de guardar');
      return;
    }
    if (!salesRepName.trim()) {
      toast.error('Ingrese el nombre del vendedor o transportista');
      return;
    }

    // Si el usuario dejó un producto en mal estado seleccionado sin pulsar "+", incluirlo automáticamente
    const finalDamagedItems: DraftDamagedItem[] = [...damagedItems];
    if (dmgProductId && dmgQty > 0) {
      const prod = products.find((p) => p.id === dmgProductId);
      finalDamagedItems.push({
        product_id: dmgProductId,
        product_name: prod?.name || 'Producto',
        affected_qty: dmgQty,
        damage_reason: dmgReason.trim() || 'Producto en mal estado / requiere reposición',
        lot_number: dmgLot.trim() || undefined,
        schedule_replacement: dmgScheduleReplacement,
        expected_delivery_date: dmgExpectedDate || nextVisitDate || getOffsetDateStr(7),
      });
    }

    setIsSubmitting(true);
    try {
      const newVisit = await createSupplierVisit({
        supplier_id: supplierId,
        sales_rep_name: salesRepName.trim(),
        reason: reason.trim() || 'Entrega regular de mercadería y revisión de inventario',
        invoice_or_doc_ref: invoiceRef.trim() || undefined,
        invoice_amount: parsedInvoiceAmount,
        payment_amount: parsedPaymentAmount,
        payment_method: parsedPaymentAmount > 0 ? paymentMethod : (paymentMethod === 'credito' ? 'credito' : 'pendiente'),
        payment_status: computedPaymentStatus,
        payment_reference: paymentReference.trim() || undefined,
        next_visit_date: nextVisitDate.trim() || undefined,
        next_visit_notes: nextVisitNotes.trim() || undefined,
        notes: notes.trim() || undefined,
        register_cash_outflow: registerCashOutflow && paymentMethod === 'efectivo' && parsedPaymentAmount > 0,
        damaged_items: finalDamagedItems.map((item) => ({
          product_id: item.product_id,
          affected_qty: item.affected_qty,
          damage_reason: item.damage_reason,
          lot_number: item.lot_number,
          schedule_replacement: item.schedule_replacement,
          expected_delivery_date: item.expected_delivery_date,
        })),
      });

      if (newVisit && newVisit.id) {
        onVisitCreated(newVisit);
        resetForm();
        onClose();
      } else {
        toast.error('No se pudo inicializar la visita. Intente nuevamente.');
      }
    } catch (err: any) {
      console.error('Error al registrar visita:', err);
      toast.error(err?.message || 'Error al registrar la llegada del proveedor');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitVisit();
  };

  const handleSelectNextVisitShortcut = (days: number) => {
    const target = getOffsetDateStr(days);
    setNextVisitDate(target);
    if (!dmgExpectedDate || dmgExpectedDate === getOffsetDateStr(7)) {
      setDmgExpectedDate(target);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Registrar Llegada de Proveedor"
      subtitle="Registre la llegada, pago de factura, próxima visita y productos en mal estado para reposición"
      maxWidth="3xl"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={submitVisit}
            isLoading={isSubmitting}
            disabled={isSubmitting}
            icon={<Truck className="w-4 h-4" />}
          >
            {isSubmitting ? 'Guardando Llegada...' : 'Guardar Llegada & Abrir Expediente'}
          </Button>
        </>
      }
    >
      <form id="form-new-visit" onSubmit={handleSubmitForm} noValidate className="space-y-5 py-1 text-xs">
        {/* SECCIÓN 1: DATOS DE LLEGADA DEL PROVEEDOR */}
        <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-brand-600" />
              1. Datos de Llegada del Proveedor
            </span>
            <button
              type="button"
              onClick={() => setShowQuickSupplier((v) => !v)}
              className="text-[11px] font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-0.5"
            >
              <Plus className="w-3 h-3" />
              {showQuickSupplier ? 'Ocultar alta rápida' : 'Nuevo proveedor rápido'}
            </button>
          </div>

          {showQuickSupplier && (
            <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-brand-200 dark:border-brand-800 space-y-2.5">
              <span className="text-[11px] font-bold text-brand-700 dark:text-brand-400 block">
                Alta Rápida de Proveedor
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="RUC (13 dígitos) *"
                  value={qsRuc}
                  onChange={(e) => setQsRuc(e.target.value)}
                  className="input-field py-2 text-xs font-mono"
                />
                <input
                  type="text"
                  placeholder="Nombre Comercial / Empresa *"
                  value={qsName}
                  onChange={(e) => setQsName(e.target.value)}
                  className="input-field py-2 text-xs"
                />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="Teléfono"
                    value={qsPhone}
                    onChange={(e) => setQsPhone(e.target.value)}
                    className="input-field py-2 text-xs flex-1"
                  />
                  <Button type="button" size="sm" onClick={handleQuickCreateSupplier}>
                    Crear
                  </Button>
                </div>
              </div>
            </div>
          )}

          {suppliers.length === 0 && !showQuickSupplier && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
              <span>No existen proveedores registrados aún. Cree uno rápido para registrar la visita.</span>
              <Button type="button" size="sm" onClick={() => setShowQuickSupplier(true)}>
                Crear Proveedor
              </Button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Empresa Proveedora *
              </label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="input-field"
              >
                <option value="">-- Seleccionar Proveedor --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.trade_name || s.business_name} (RUC: {s.ruc})
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Nombre del Vendedor o Transportista *"
              placeholder="Ej: Esteban Carrera"
              value={salesRepName}
              onChange={(e) => setSalesRepName(e.target.value)}
            />

            <Input
              label="N° Factura o Guía de Remisión"
              placeholder="Ej: FAC-001-002-00045123"
              value={invoiceRef}
              onChange={(e) => setInvoiceRef(e.target.value)}
            />

            <Input
              label="Motivo de la Visita"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>

        {/* SECCIÓN 2: PAGO (MONTO) DE FACTURA AL PROVEEDOR */}
        <div className="p-4 rounded-xl bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
              <DollarSign className="w-3.5 h-3.5" />
              2. Pago (Monto) de Factura al Proveedor
            </span>
            <div className="flex items-center gap-2">
              <Badge
                variant={
                  computedPaymentStatus === 'pagado'
                    ? 'success'
                    : computedPaymentStatus === 'parcial'
                    ? 'warning'
                    : 'neutral'
                }
              >
                {computedPaymentStatus === 'pagado'
                  ? 'Pagado'
                  : computedPaymentStatus === 'parcial'
                  ? `Pago Parcial (Saldo: $${pendingBalance.toFixed(2)})`
                  : parsedInvoiceAmount > 0
                  ? `Pendiente ($${parsedInvoiceAmount.toFixed(2)})`
                  : 'Sin pago registrado'}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Monto Total Factura ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={invoiceAmount}
                onChange={(e) => setInvoiceAmount(e.target.value)}
                className="input-field font-mono font-semibold"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Monto Pagado ($)
                </label>
                {parsedInvoiceAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => setPaymentAmount(parsedInvoiceAmount.toFixed(2))}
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
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                className="input-field font-mono font-bold text-emerald-700 dark:text-emerald-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Forma de Pago
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as SupplierPaymentMethod)}
                className="input-field"
              >
                <option value="efectivo">Efectivo</option>
                <option value="transferencia">Transferencia Bancaria</option>
                <option value="cheque">Cheque</option>
                <option value="credito">Crédito / A plazo</option>
                <option value="pendiente">Pendiente de pago</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Ref. / Comprobante
              </label>
              <input
                type="text"
                placeholder="Ej: Transf. #4521"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                className="input-field"
              />
            </div>
          </div>

          {paymentMethod === 'efectivo' && parsedPaymentAmount > 0 && openCashSession && (
            <label className="flex items-center gap-2 pt-1 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={registerCashOutflow}
                onChange={(e) => setRegisterCashOutflow(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600"
              />
              <Wallet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                Registrar automáticamente como egreso en el turno de caja abierto ({openCashSession.session_number} — Disp: ${openCashSession.expected_cash.toFixed(2)})
              </span>
            </label>
          )}
        </div>

        {/* SECCIÓN 3: PRÓXIMA VISITA PROGRAMADA */}
        <div className="p-4 rounded-xl bg-blue-50/40 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-900/50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5" />
              3. Próxima Visita Programada
            </span>
            <div className="flex items-center gap-1">
              {[
                { label: '+7 días', days: 7 },
                { label: '+15 días', days: 15 },
                { label: '+30 días', days: 30 },
              ].map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => handleSelectNextVisitShortcut(opt.days)}
                  className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-800 text-[10px] font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors"
                >
                  {opt.label}
                </button>
              ))}
              {nextVisitDate && (
                <button
                  type="button"
                  onClick={() => setNextVisitDate('')}
                  className="px-2 py-0.5 rounded text-[10px] font-semibold text-slate-500 hover:text-slate-800"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Fecha de Próxima Visita
              </label>
              <input
                type="date"
                value={nextVisitDate}
                onChange={(e) => {
                  setNextVisitDate(e.target.value);
                  if (e.target.value) setDmgExpectedDate(e.target.value);
                }}
                className="input-field font-semibold"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Acuerdos / Recordatorio para Próxima Visita
              </label>
              <input
                type="text"
                placeholder="Ej: Traer reposición de mercadería averiada, nueva lista de precios o saldo pendiente..."
                value={nextVisitNotes}
                onChange={(e) => setNextVisitNotes(e.target.value)}
                className="input-field"
              />
            </div>
          </div>
        </div>

        {/* SECCIÓN 4: PRODUCTOS EN MAL ESTADO Y REPOSICIÓN */}
        <div className="p-4 rounded-xl bg-rose-50/35 dark:bg-rose-950/20 border border-rose-200/80 dark:border-rose-900/50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              4. Productos en Mal Estado / Reposición (Opcional)
            </span>
            <span className="text-[11px] text-slate-500">
              {damagedItems.length > 0
                ? `${damagedItems.length} producto(s) registrado(s) para cuarentena y reposición`
                : 'También puede agregar más productos dentro del expediente'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Producto en Mal Estado
              </label>
              <select
                value={dmgProductId}
                onChange={(e) => setDmgProductId(e.target.value)}
                className="input-field py-2 text-xs"
              >
                <option value="">-- Seleccionar Producto --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.internal_code})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Cant. Dañada
              </label>
              <input
                type="number"
                min="1"
                value={dmgQty}
                onChange={(e) => setDmgQty(Math.max(1, parseInt(e.target.value) || 1))}
                className="input-field py-2 text-xs font-bold text-rose-600 text-center"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Motivo del Mal Estado
              </label>
              <input
                type="text"
                placeholder="Ej: Empaque roto, caducado, abollado..."
                value={dmgReason}
                onChange={(e) => setDmgReason(e.target.value)}
                className="input-field py-2 text-xs"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Lote (Opcional)
              </label>
              <input
                type="text"
                placeholder="Ej: L-2026-A"
                value={dmgLot}
                onChange={(e) => setDmgLot(e.target.value)}
                className="input-field py-2 text-xs"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Fecha Prometida de Reposición
              </label>
              <input
                type="date"
                value={dmgExpectedDate}
                onChange={(e) => setDmgExpectedDate(e.target.value)}
                disabled={!dmgScheduleReplacement}
                className="input-field py-2 text-xs disabled:opacity-50"
              />
            </div>

            <div className="sm:col-span-3 flex items-center pb-2">
              <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={dmgScheduleReplacement}
                  onChange={(e) => setDmgScheduleReplacement(e.target.checked)}
                  className="rounded border-slate-300 text-rose-600"
                />
                <span>Agendar reposición</span>
              </label>
            </div>

            <div className="sm:col-span-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full"
                icon={<Plus className="w-3.5 h-3.5" />}
                onClick={handleAddDamagedItem}
              >
                Añadir
              </Button>
            </div>
          </div>

          {damagedItems.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-rose-200/60 dark:border-rose-900/40">
              {damagedItems.map((item, idx) => (
                <div
                  key={`${item.product_id}-${idx}`}
                  className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {item.affected_qty}x {item.product_name}
                      </span>
                      {item.schedule_replacement && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          Reposición: {item.expected_delivery_date}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 truncate">
                      {item.damage_reason} {item.lot_number ? `• Lote: ${item.lot_number}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveDamagedItem(idx)}
                    className="p-1 text-slate-400 hover:text-rose-600 transition-colors shrink-0"
                    title="Quitar de la lista"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* OBSERVACIONES GENERALES */}
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Observaciones Iniciales
          </label>
          <textarea
            rows={2}
            placeholder="Comentarios sobre estado de empaques, vehículo de reparto, precintos o acuerdos previos..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="input-field"
          />
        </div>
      </form>
    </Modal>
  );
};
