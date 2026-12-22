// ==============================================================================
// CONTEXTO REACTIVO GENERAL DEL NEGOCIO (STORE CONTEXT)
// Sincroniza todos los módulos con el motor de base de datos en tiempo real (Supabase PostgreSQL)
// ==============================================================================

import React, { createContext, useContext, useState, useEffect } from 'react';
import { db, DatabaseSnapshot, DEFAULT_STORE_ID } from '../lib/databaseState';
import { Store, UserProfile } from '../types/database';
import { useAuth } from './AuthContext';
import { toast } from 'sonner';

interface StoreContextType extends DatabaseSnapshot {
  isStoreLoading: boolean;
  activeStore: Store | undefined;
  refresh: () => Promise<void>;
  setActiveStore: (storeId: string) => void;
  createStore: (
    storeData: {
      name: string;
      trade_name?: string;
      ruc: string;
      address?: string;
      phone?: string;
      email?: string;
      establishment_code?: string;
      emission_point_code?: string;
      logo_url?: string;
    },
    options?: {
      switchToNew?: boolean;
      initialAdmin?: { full_name: string; email: string; password: string; phone?: string };
    }
  ) => Promise<{ store: Store; adminUser?: UserProfile; adminError?: string }>;
  resetStoreData: (options?: {
    targetStoreId?: string;
    newStoreName?: string;
    newTradeName?: string;
    newRuc?: string;
    newAddress?: string;
    newPhone?: string;
    newEmail?: string;
  }) => Promise<{ clearedCount: number }>;
  deleteStore: (
    storeId: string,
    options?: { deleteAssignedUsers?: boolean }
  ) => Promise<{ deletedUsersCount: number }>;
  updateStoreControl: (
    storeId: string,
    updates: {
      is_active?: boolean;
      announcement_enabled?: boolean;
      announcement_text?: string;
      announcement_type?: 'info' | 'warning' | 'danger';
      auto_deactivate_at?: string | null;
      suspension_reason?: string | null;
    }
  ) => Promise<Store>;
  broadcastAnnouncementToOtherStores: (params: {
    enabled: boolean;
    text: string;
    type: 'info' | 'warning' | 'danger';
    scheduleDays?: number | null;
  }) => Promise<number>;
  updateProfileStore: (userId: string, storeId: string) => Promise<boolean>;
  // Métodos de negocio asíncronos con persistencia directa en Supabase
  createProduct: (data: any, initialStock: number) => Promise<any>;
  updateProduct: (id: string, updates: any, reason: string) => Promise<any>;
  createSupplierVisit: (data: any) => Promise<any>;
  updateSupplierVisit: (visitId: string, updates: any) => Promise<any>;
  addVisitReceiptItem: (visitId: string, itemData: any) => Promise<any>;
  createProductFromVisit: (visitId: string, productData: any, receiptData: any) => Promise<any>;
  reportSupplierIncident: (data: any) => any;
  registerSupplierReturn: (data: any) => any;
  processSupplierExchange: (data: any) => any;
  createSupplierReplacement: (data: any) => any;
  fulfillSupplierReplacement: (replacementId: string, qtyDelivered: number) => any;
  closeSupplierVisit: (visitId: string, notes: string, extra?: any) => any;
  processSale: (data: any) => Promise<any>;
  cancelSale: (saleId: string, reason: string) => Promise<any>;
  openCashSession: (registerCode: string, openingFloat: number, notes: string) => any;
  registerCashMovement: (sessionId: string, type: any, amount: number, reason: string) => any;
  closeCashSession: (sessionId: string, actualCountedCash: number, notes: string, supervisorId: string) => any;
  registerElectronicDocument: (doc: any) => any;
  updateElectronicDocumentStatus: (id: string, status: any, authNumber?: string, errorMessage?: string) => any;
  enqueueEmail: (recipient: string, subject: string, bodyHtml: string, templateType: string, docId?: string) => any;
  retryEmail: (id: string) => any;
  markNotificationAsRead: (id: string) => any;
  updateSettings: (newSettings: any) => any;
  createCustomer: (data: any) => Promise<any>;
  createSupplier: (data: any) => Promise<any>;
  createPurchaseOrder: (data: any) => Promise<any>;
  deleteProduct: (id: string) => Promise<boolean>;
  deleteSupplier: (id: string) => Promise<boolean>;
  deleteCustomer: (id: string) => Promise<boolean>;
  deletePurchaseOrder: (id: string) => Promise<boolean>;
  deleteProfile: (id: string) => Promise<boolean>;
  toggleAutomationRule: (id: string) => any;
  createAutomationRule: (data: { name: string; event_trigger: string; action_type: string; conditionDescription?: string }) => any;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [snapshot, setSnapshot] = useState<DatabaseSnapshot>(db.getSnapshot());
  const [isStoreLoading, setIsStoreLoading] = useState<boolean>(!db.isInitialized);
  const { user, isMasterAdmin } = useAuth();

  // Garantizar aislamiento estricto de organización para usuarios asignados a una tienda específica
  useEffect(() => {
    if (user && !isMasterAdmin) {
      const assignedStore = user.store_id || DEFAULT_STORE_ID;
      db.lockTenantStore(assignedStore);
      setSnapshot(db.getSnapshot());
    } else if (user && isMasterAdmin) {
      db.clearTenantLock();
    }
  }, [user, isMasterAdmin]);

  useEffect(() => {
    let isMounted = true;

    // 1. Suscribirse a cambios locales y en tiempo real
    const unsubscribe = db.subscribe(() => {
      if (isMounted) {
        setSnapshot({ ...db.getSnapshot() });
      }
    });

    // 2. Activar Realtime con Supabase (multi-dispositivo)
    db.initRealtime();

    // 3. Forzar sincronización completa con Supabase al montar el Provider
    db.syncWithSupabase()
      .then((liveData) => {
        if (isMounted) {
          setSnapshot({ ...liveData });
          setIsStoreLoading(false);
        }
      })
      .catch((err) => {
        console.warn('Error en sincronización inicial con Supabase:', err);
        if (isMounted) {
          setIsStoreLoading(false);
        }
      });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const refresh = async () => {
    setIsStoreLoading(true);
    try {
      const liveData = await db.syncWithSupabase();
      setSnapshot({ ...liveData });
      toast.success('Datos actualizados desde Supabase en la nube.');
    } catch {
      toast.error('Error al sincronizar con Supabase');
    } finally {
      setIsStoreLoading(false);
    }
  };

  const currentUserId = user?.id || 'usr-system';
  const currentUserName = user?.full_name || 'Sistema';
  const activeStore = snapshot.stores.find((s) => s.id === snapshot.activeStoreId) || snapshot.stores[0];

  return (
    <StoreContext.Provider
      value={{
        ...snapshot,
        isStoreLoading,
        activeStore,
        refresh,
        setActiveStore: (storeId: string) => {
          if (user && !isMasterAdmin && storeId !== (user.store_id || DEFAULT_STORE_ID)) {
            toast.error('Su usuario solo tiene acceso a su organización asignada.');
            return;
          }
          db.setActiveStore(storeId);
          setSnapshot(db.getSnapshot());
          const target = db.getStoreById(storeId);
          if (target) {
            toast.info(`Entorno cambiado a: ${target.name}`);
          }
        },
        createStore: async (storeData, options) => {
          if (!isMasterAdmin) {
            const msg = 'Solo la organización principal Matriz (MATRIZ-001) puede crear nuevas organizaciones.';
            toast.error(msg);
            throw new Error(msg);
          }
          try {
            const res = await db.createStore(storeData, currentUserId, currentUserName, options);
            setSnapshot(db.getSnapshot());
            if (res.adminError) {
              toast.warning(`Tienda "${res.store.name}" creada en 0, pero el usuario inicial dio aviso: ${res.adminError}`);
            } else {
              toast.success(
                `Nueva tienda "${res.store.name}" creada en 0.${res.adminUser ? ` Usuario ${res.adminUser.email} listo.` : ''}`
              );
            }
            return res;
          } catch (e: any) {
            toast.error(e.message || 'Error al crear nueva tienda');
            throw e;
          }
        },
        resetStoreData: async (options) => {
          if (!isMasterAdmin) {
            const msg = 'Solo la organización principal Matriz (MATRIZ-001) tiene permiso para reiniciar una tienda en 0.';
            toast.error(msg);
            throw new Error(msg);
          }
          try {
            const targetId = options?.targetStoreId || snapshot.activeStoreId;
            const res = await db.resetStoreData(targetId, options, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success('Nueva tienda iniciada: todos los datos operativos fueron eliminados y el sistema quedó en 0.');
            return res;
          } catch (e: any) {
            toast.error(e.message || 'Error al reiniciar tienda en 0');
            throw e;
          }
        },
        deleteStore: async (storeId: string, options?: { deleteAssignedUsers?: boolean }) => {
          if (!isMasterAdmin) {
            const msg = 'Solo la organización principal Matriz (MATRIZ-001) puede eliminar organizaciones.';
            toast.error(msg);
            throw new Error(msg);
          }
          try {
            const targetName = db.getStoreById(storeId)?.name || 'Organización';
            const res = await db.deleteStore(storeId, options, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success(
              `Organización "${targetName}" eliminada permanentemente.${
                res.deletedUsersCount > 0 ? ` (${res.deletedUsersCount} usuario${res.deletedUsersCount === 1 ? '' : 's'} removido${res.deletedUsersCount === 1 ? '' : 's'}).` : ''
              }`
            );
            return res;
          } catch (e: any) {
            toast.error(e.message || 'Error al eliminar la organización');
            throw e;
          }
        },
        updateStoreControl: async (storeId, updates) => {
          if (!isMasterAdmin) {
            const msg = 'Solo la organización principal Matriz (MATRIZ-001) puede administrar anuncios, planes o suspensiones.';
            toast.error(msg);
            throw new Error(msg);
          }
          try {
            const updated = await db.updateStoreControl(storeId, updates, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success(`Control actualizado para "${updated.name}".`);
            return updated;
          } catch (e: any) {
            toast.error(e.message || 'Error al actualizar estado de la organización');
            throw e;
          }
        },
        broadcastAnnouncementToOtherStores: async (params) => {
          if (!isMasterAdmin) {
            const msg = 'Solo la organización principal Matriz (MATRIZ-001) puede publicar anuncios globales.';
            toast.error(msg);
            throw new Error(msg);
          }
          try {
            const count = await db.broadcastAnnouncementToOtherStores(params, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            if (count === 0) {
              toast.info('No hay otras organizaciones registradas aún para aplicar el anuncio.');
            } else {
              toast.success(
                params.enabled
                  ? `Anuncio publicado en ${count} organizaci${count === 1 ? 'ón' : 'ones'}.`
                  : `Anuncio desactivado en ${count} organizaci${count === 1 ? 'ón' : 'ones'}.`
              );
            }
            return count;
          } catch (e: any) {
            toast.error(e.message || 'Error al publicar anuncio');
            throw e;
          }
        },
        updateProfileStore: async (userId: string, storeId: string) => {
          try {
            const ok = await db.updateProfileStore(userId, storeId, { id: currentUserId, name: currentUserName });
            setSnapshot(db.getSnapshot());
            if (ok) toast.success('Organización del usuario actualizada correctamente.');
            return ok;
          } catch (e: any) {
            toast.error(e.message || 'Error al reasignar organización');
            throw e;
          }
        },
        createProduct: async (data, initialStock) => {
          try {
            const prod = await db.createProduct(data, initialStock, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success(`Producto "${prod.name}" guardado exitosamente en Supabase.`);
            return prod;
          } catch (e: any) {
            toast.error(e.message || 'Error al guardar producto en Supabase');
            throw e;
          }
        },
        updateProduct: async (id, updates, reason) => {
          try {
            const prod = await db.updateProduct(id, updates, currentUserId, currentUserName, reason);
            setSnapshot(db.getSnapshot());
            toast.success(`Producto "${prod.name}" actualizado en Supabase.`);
            return prod;
          } catch (e: any) {
            toast.error(e.message || 'Error al actualizar producto en Supabase');
            throw e;
          }
        },
        createSupplierVisit: async (data) => {
          try {
            const visit = await db.createSupplierVisit(data, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success(`Visita ${visit.visit_number} registrada correctamente.`);
            return visit;
          } catch (e: any) {
            toast.error(e.message || 'Error al registrar visita');
            throw e;
          }
        },
        updateSupplierVisit: async (visitId, updates) => {
          try {
            const visit = await db.updateSupplierVisit(visitId, updates, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success(`Expediente ${visit.visit_number} actualizado correctamente.`);
            return visit;
          } catch (e: any) {
            toast.error(e.message || 'Error al actualizar visita');
            throw e;
          }
        },
        addVisitReceiptItem: async (visitId, itemData) => {
          try {
            const item = await db.addVisitReceiptItem(visitId, itemData, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success(`Línea agregada a la recepción (${item.accepted_qty} aceptadas).`);
            return item;
          } catch (e: any) {
            toast.error(e.message || 'Error al agregar línea');
            throw e;
          }
        },
        createProductFromVisit: async (visitId, productData, receiptData) => {
          try {
            const prod = await db.createProductFromVisit(visitId, productData, receiptData, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success(`Producto nuevo "${prod.name}" creado e incorporado a la visita.`);
            return prod;
          } catch (e: any) {
            toast.error(e.message || 'Error al crear producto en visita');
            throw e;
          }
        },
        reportSupplierIncident: (data) => {
          try {
            const inc = db.reportSupplierIncident(data, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.warning(`Incidencia ${inc.incident_number} reportada.`);
            return inc;
          } catch (e: any) {
            toast.error(e.message || 'Error al reportar daño');
            throw e;
          }
        },
        registerSupplierReturn: (data) => {
          try {
            const ret = db.registerSupplierReturn(data, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success(`Retiro ${ret.return_number} registrado (${data.confirmPhysicalExit ? 'Salida confirmada' : 'Segregado'}).`);
            return ret;
          } catch (e: any) {
            toast.error(e.message || 'Error al registrar retiro');
            throw e;
          }
        },
        processSupplierExchange: (data) => {
          try {
            const exc = db.processSupplierExchange(data, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success(`Cambio de producto ${exc.exchange_number} completado.`);
            return exc;
          } catch (e: any) {
            toast.error(e.message || 'Error al procesar cambio');
            throw e;
          }
        },
        createSupplierReplacement: (data) => {
          try {
            const rep = db.createSupplierReplacement(data, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.info(`Compromiso ${rep.replacement_number} agendado para ${rep.expected_delivery_date}.`);
            return rep;
          } catch (e: any) {
            toast.error(e.message || 'Error al agendar reposición');
            throw e;
          }
        },
        fulfillSupplierReplacement: (repId, qty) => {
          try {
            const rep = db.fulfillSupplierReplacement(repId, qty, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success(`Reposición ${rep.replacement_number}: ${qty} unidades recibidas e ingresadas a inventario.`);
            return rep;
          } catch (e: any) {
            toast.error(e.message || 'Error al cumplir reposición');
            throw e;
          }
        },
        closeSupplierVisit: (visitId, notes, extra) => {
          try {
            const visit = db.closeSupplierVisit(visitId, notes, currentUserId, currentUserName, extra);
            setSnapshot(db.getSnapshot());
            toast.success(`Visita ${visit.visit_number} finalizada y acta digital generada.`);
            return visit;
          } catch (e: any) {
            toast.error(e.message || 'Error al cerrar visita');
            throw e;
          }
        },
        processSale: async (data) => {
          try {
            const sale = await db.processSale(data, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success(`Venta ${sale.sale_number} completada en Supabase ($${sale.total_amount.toFixed(2)}).`);
            return sale;
          } catch (e: any) {
            toast.error(e.message || 'Error al procesar venta');
            throw e;
          }
        },
        cancelSale: async (saleId, reason) => {
          try {
            const sale = await db.cancelSale(saleId, reason, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.warning(`Venta ${sale.sale_number} anulada e inventario revertido.`);
            return sale;
          } catch (e: any) {
            toast.error(e.message || 'Error al anular venta');
            throw e;
          }
        },
        openCashSession: (registerCode, floatAmount, notes) => {
          try {
            const session = db.openCashSession(registerCode, floatAmount, notes, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success(`Turno de caja ${session.session_number} abierto.`);
            return session;
          } catch (e: any) {
            toast.error(e.message || 'Error al abrir turno');
            throw e;
          }
        },
        registerCashMovement: (sessionId, type, amount, reason) => {
          try {
            const mov = db.registerCashMovement(sessionId, type, amount, reason, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success(`Movimiento de caja registrado ($${amount.toFixed(2)}).`);
            return mov;
          } catch (e: any) {
            toast.error(e.message || 'Error al registrar movimiento en caja');
            throw e;
          }
        },
        closeCashSession: (sessionId, counted, notes, supervisorId) => {
          try {
            const session = db.closeCashSession(sessionId, counted, notes, supervisorId, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.info(`Turno de caja ${session.session_number} cerrado. Diferencia: $${Number(session.difference ?? 0).toFixed(2)}`);
            return session;
          } catch (e: any) {
            toast.error(e.message || 'Error al cerrar turno de caja');
            throw e;
          }
        },
        registerElectronicDocument: (doc) => {
          db.registerElectronicDocument(doc, currentUserId, currentUserName);
          setSnapshot(db.getSnapshot());
        },
        updateElectronicDocumentStatus: (id, status, authNum, errorMsg) => {
          db.updateElectronicDocumentStatus(id, status, authNum, errorMsg);
          setSnapshot(db.getSnapshot());
        },
        enqueueEmail: (rec, subj, html, tpl, docId) => {
          const res = db.enqueueEmail(rec, subj, html, tpl, docId);
          setSnapshot(db.getSnapshot());
          return res;
        },
        retryEmail: (id) => {
          db.retryEmail(id);
          setSnapshot(db.getSnapshot());
          toast.success('Correo reenviado con éxito.');
        },
        markNotificationAsRead: (id) => {
          db.markNotificationAsRead(id);
          setSnapshot(db.getSnapshot());
        },
        updateSettings: (newSettings) => {
          db.updateSettings(newSettings, currentUserId, currentUserName);
          setSnapshot(db.getSnapshot());
          toast.success('Configuración general actualizada.');
        },
        createCustomer: async (data) => {
          try {
            const cust = await db.createCustomer(data);
            setSnapshot(db.getSnapshot());
            toast.success(`Cliente "${cust.full_name}" registrado en Supabase.`);
            return cust;
          } catch (e: any) {
            toast.error(e.message || 'Error al registrar cliente');
            throw e;
          }
        },
        createSupplier: async (data) => {
          try {
            const sup = await db.createSupplier(data);
            setSnapshot(db.getSnapshot());
            toast.success(`Proveedor "${sup.trade_name || sup.business_name}" registrado en Supabase.`);
            return sup;
          } catch (e: any) {
            toast.error(e.message || 'Error al registrar proveedor');
            throw e;
          }
        },
        createPurchaseOrder: async (data) => {
          try {
            const po = await db.createPurchaseOrder(data);
            setSnapshot(db.getSnapshot());
            toast.success(`Orden de compra "${po.order_number}" registrada en Supabase.`);
            return po;
          } catch (e: any) {
            toast.error(e.message || 'Error al registrar orden de compra');
            throw e;
          }
        },
        deleteProduct: async (id: string) => {
          try {
            const res = await db.deleteProduct(id, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success('Producto eliminado del catálogo exitosamente.');
            return res;
          } catch (e: any) {
            toast.error(e.message || 'Error al eliminar producto');
            throw e;
          }
        },
        deleteSupplier: async (id: string) => {
          try {
            const res = await db.deleteSupplier(id, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success('Proveedor eliminado exitosamente.');
            return res;
          } catch (e: any) {
            toast.error(e.message || 'Error al eliminar proveedor');
            throw e;
          }
        },
        deleteCustomer: async (id: string) => {
          try {
            const res = await db.deleteCustomer(id, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success('Cliente eliminado exitosamente.');
            return res;
          } catch (e: any) {
            toast.error(e.message || 'Error al eliminar cliente');
            throw e;
          }
        },
        deletePurchaseOrder: async (id: string) => {
          try {
            const res = await db.deletePurchaseOrder(id, currentUserId, currentUserName);
            setSnapshot(db.getSnapshot());
            toast.success('Orden de compra eliminada exitosamente.');
            return res;
          } catch (e: any) {
            toast.error(e.message || 'Error al eliminar orden de compra');
            throw e;
          }
        },
        deleteProfile: async (id: string) => {
          try {
            const res = await db.deleteProfile(id, { id: currentUserId, name: currentUserName });
            setSnapshot(db.getSnapshot());
            toast.success('Usuario eliminado permanentemente exitosamente.');
            return res;
          } catch (e: any) {
            toast.error(e.message || 'Error al eliminar usuario');
            throw e;
          }
        },
        toggleAutomationRule: (id: string) => {
          const rule = db.toggleAutomationRule(id, currentUserId, currentUserName);
          setSnapshot(db.getSnapshot());
          if (rule) {
            toast.success(`Regla "${rule.name}" ${rule.is_active ? 'activada' : 'pausada'}.`);
          }
          return rule;
        },
        createAutomationRule: (data) => {
          const rule = db.createAutomationRule(data, currentUserId, currentUserName);
          setSnapshot(db.getSnapshot());
          toast.success(`Regla "${rule.name}" creada exitosamente.`);
          return rule;
        },
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore debe ser utilizado dentro de un StoreProvider');
  }
  return context;
};
