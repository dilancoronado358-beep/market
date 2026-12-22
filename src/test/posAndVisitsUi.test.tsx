import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AuthProvider } from '../context/AuthContext';
import { StoreProvider } from '../context/StoreContext';
import { PointOfSale } from '../pages/pos/PointOfSale';
import { VisitsList } from '../pages/visits/VisitsList';
import { CashRegister } from '../pages/cash/CashRegister';
import { SystemSettings } from '../pages/settings/SystemSettings';
import { UsersManagement } from '../pages/users/UsersManagement';
import { AppShell } from '../components/layout/AppShell';
import {
  db,
  DEFAULT_STORE_ID,
  isMasterAdmin,
  isStoreEffectivelySuspended,
  getDaysRemaining,
} from '../lib/databaseState';

const renderWithProviders = (ui: React.ReactElement) =>
  render(
    <AuthProvider>
      <StoreProvider>{ui}</StoreProvider>
    </AuthProvider>
  );

describe('Pruebas E2E de Interfaz: Visitas de Proveedores y Buscador de Cliente POS', () => {
  beforeEach(async () => {
    db.seedTestData();
    const exists = db.getSnapshot().customers.some((c) => c.identification_number === '1234123454');
    if (!exists) {
      await db.createCustomer({
        identification_type: 'cedula',
        identification_number: '1234123454',
        full_name: 'Juanita Pérez',
        is_active: true,
      });
    }
  });

  it('POS Ticket de Venta: busca por nombre sin tildes, por cédula, ofrece alta rápida si no existe y vuelve a C. Final', async () => {
    renderWithProviders(<PointOfSale />);

    const searchInput = screen.getByPlaceholderText(/Buscar cliente por nombre o cédula/i);
    expect(searchInput).toBeTruthy();

    // 1. Buscar por nombre sin tilde ("perez" -> "Juanita Pérez")
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'perez' } });
    const matchByName = await screen.findByText('Juanita Pérez');
    expect(matchByName).toBeTruthy();

    // 2. Buscar por número de cédula ("1234123454") y seleccionar
    fireEvent.change(searchInput, { target: { value: '1234123454' } });
    const matchByCedula = await screen.findByText('Juanita Pérez');
    fireEvent.click(matchByCedula);
    expect(screen.getByText('(1234123454)')).toBeTruthy();

    // 3. Probar botón rápido "C. Final" para volver a Consumidor Final
    const cfBtn = screen.getByRole('button', { name: /C\. Final/i });
    fireEvent.click(cfBtn);
    expect(screen.getByText('(9999999999999)')).toBeTruthy();

    // 4. Buscar una cédula inexistente y comprobar botón de registro rápido prellenado
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: '1723456789' } });
    const quickCreateBtn = await screen.findByRole('button', { name: /Registrar "1723456789"/i });
    expect(quickCreateBtn).toBeTruthy();
    fireEvent.click(quickCreateBtn);

    // El modal de nuevo cliente debe abrirse con la cédula ya prellenada
    const modalTitle = await screen.findByText(/Registrar Nuevo Cliente en POS/i);
    expect(modalTitle).toBeTruthy();
    const idInputs = screen.getAllByDisplayValue('1723456789');
    expect(idInputs.length).toBeGreaterThanOrEqual(2);
  });

  it('Visitas de Proveedores: flujo completo de llegada, pago parcial->total, próxima visita y mal estado/reposición', async () => {
    renderWithProviders(<VisitsList />);

    // 1. Abrir modal "Registrar Llegada de Proveedor"
    const openNewBtn = screen.getByRole('button', { name: /Registrar Llegada de Proveedor/i });
    fireEvent.click(openNewBtn);

    const supplier = db.getSnapshot().suppliers[0];
    const product = db.getSnapshot().products[0];
    const initialStock = product.current_stock;

    // Seleccionar proveedor
    const combos = screen.getAllByRole('combobox');
    fireEvent.change(combos[0], { target: { value: supplier.id } });

    // Vendedor y Factura
    fireEvent.change(screen.getByPlaceholderText(/Esteban Carrera/i), {
      target: { value: 'Carlos Mendoza E2E' },
    });
    fireEvent.change(screen.getByPlaceholderText(/FAC-001-002/i), {
      target: { value: 'FAC-E2E-777' },
    });

    // Pago de factura: Total $200, Pagado $120 (Pago Parcial)
    const amountInputs = screen.getAllByPlaceholderText('0.00');
    fireEvent.change(amountInputs[0], { target: { value: '200' } });
    fireEvent.change(amountInputs[1], { target: { value: '120' } });
    expect(screen.getByText(/Pago Parcial \(Saldo: \$80\.00\)/i)).toBeTruthy();

    // Próxima visita (+7 días) y notas
    fireEvent.click(screen.getByRole('button', { name: '+7 días' }));
    fireEvent.change(screen.getByPlaceholderText(/Traer reposición de mercadería/i), {
      target: { value: 'Traer reposición E2E' },
    });

    // Producto en mal estado con reposición automática
    const damagedProductSelect = combos[2];
    fireEvent.change(damagedProductSelect, { target: { value: product.id } });
    fireEvent.change(screen.getByPlaceholderText(/Empaque roto, caducado/i), {
      target: { value: 'Botellas rotas en transporte E2E' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Añadir/i }));
    expect(screen.getByText(/1x Aceite Comestible 1L/i)).toBeTruthy();

    // Guardar llegada y abrir expediente digital
    fireEvent.click(screen.getByRole('button', { name: /Guardar Llegada/i }));

    // 2. Verificar que el Expediente Digital se abrió con los datos guardados
    await waitFor(() => {
      expect(screen.getByText(/Expediente Digital:/i)).toBeTruthy();
    });
    expect(screen.getAllByText(/\$120\.00/).length).toBeGreaterThanOrEqual(1);

    // 3. Actualizar pago al monto total ($200) desde la pestaña "Pago & Próxima Visita"
    fireEvent.click(screen.getByRole('button', { name: /Pago & Próxima Visita/i }));
    fireEvent.click(screen.getByRole('button', { name: /Pagar total/i }));
    fireEvent.click(screen.getByRole('button', { name: /Guardar Pago & Próxima Visita/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/PAGADO/i).length).toBeGreaterThanOrEqual(1);
    });

    // 4. Ir a pestaña "Reposiciones" y confirmar la reposición del producto en mal estado
    fireEvent.click(screen.getByRole('button', { name: /Reposiciones \(1\)/i }));
    const confirmRepBtn = await screen.findByRole('button', { name: /Recibir Reposición/i });
    fireEvent.click(confirmRepBtn);

    await waitFor(() => {
      expect(screen.getByText(/1 \/ 1 repuestas/i)).toBeTruthy();
    });

    // Confirmar que el stock del producto subió +1 en Kardex
    const updatedProduct = db.getSnapshot().products.find((p) => p.id === product.id)!;
    expect(updatedProduct.current_stock).toBe(initialStock + 1);

    // 5. Cerrar expediente y verificar vista consolidada "Productos en Mal Estado & Reposiciones"
    fireEvent.click(screen.getByRole('button', { name: /Cerrar Expediente/i }));
    expect(screen.getByText('Carlos Mendoza E2E')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Productos en Mal Estado & Reposiciones/i }));
    expect(screen.getAllByText(/Botellas rotas en transporte E2E/i).length).toBeGreaterThanOrEqual(2);
  });

  it('Caja & Turnos: renderiza sin pantalla en blanco con registros de Supabase que traen nulls y columnas faltantes', async () => {
    // Simular exactamente el payload real que devuelve Supabase (null en columnas vacías y sin columnas de desglose)
    const internalData = (db as any).data;
    const prevSessions = [...internalData.cashSessions];
    const prevMovements = [...internalData.cashMovements];
    const prevSales = [...internalData.sales];

    try {
      internalData.cashSessions = [
        {
          id: 'sess-supabase-open',
          session_number: 'TUR-2026-0099',
          cashier_user_id: '34905f53-dedc-4a92-89c1-4c42b7dfea81',
          cashier_name: 'DILAN CORONADO',
          register_code: 'CAJA-01',
          opened_at: new Date().toISOString(),
          closed_at: null,
          opening_float: '50.00',
          expected_cash: '75.50',
          actual_counted_cash: null,
          cash_difference: null,
          difference: null,
          status: 'abierta',
          notes: null,
          created_at: new Date().toISOString(),
        },
        {
          id: 'sess-supabase-closed',
          session_number: 'TUR-2026-0098',
          cashier_user_id: '34905f53-dedc-4a92-89c1-4c42b7dfea81',
          cashier_name: 'Ing. Mateo Falconi',
          register_code: 'CAJA-01',
          opened_at: new Date().toISOString(),
          closed_at: new Date().toISOString(),
          opening_float: 40,
          expected_cash: 100,
          actual_counted_cash: '97.50',
          cash_difference: '-2.50',
          status: 'auditada',
          created_at: new Date().toISOString(),
        },
      ];

      internalData.cashMovements = [
        {
          id: 'mov-supabase-1',
          session_id: 'sess-supabase-open',
          type: 'egreso',
          amount: '4.50',
          reason: 'Compra de fundas',
          created_at: new Date().toISOString(),
        },
      ];

      internalData.sales = [
        {
          id: 'sale-supabase-1',
          sale_number: 'VTA-2026-00099',
          customer_name: 'Juanita Pérez',
          payment_method: 'efectivo',
          subtotal_iva_0: '10.00',
          subtotal_iva_15: '17.39',
          tax_amount: '2.61',
          total: '30.00',
          status: 'completada',
          created_at: new Date().toISOString(),
        },
      ];

      renderWithProviders(<CashRegister />);

      // 1. Verifica que la pantalla de Caja & Turnos cargó completamente sin crashear
      expect(screen.getByText(/Caja Registradora & Conciliación/i)).toBeTruthy();
      expect(screen.getByText(/Turno en Operación: TUR-2026-0099/i)).toBeTruthy();
      expect(screen.getByText('En curso')).toBeTruthy();
      expect(screen.getByText('-$2.50 (Faltante)')).toBeTruthy();
      expect(screen.getByText('Compra de fundas')).toBeTruthy();

      // 2. Cambiar a pestaña "Caja Cuadrada del Día" y verificar render limpio con ventas de esquema alternativo
      fireEvent.click(screen.getByRole('button', { name: /Caja Cuadrada del Día \(Efectivo/i }));
      expect(screen.getByText(/Arqueo de Cuadre de Gaveta/i)).toBeTruthy();
      expect(screen.getByText('VTA-2026-00099')).toBeTruthy();
      expect(screen.getAllByText('$30.00').length).toBeGreaterThanOrEqual(1);
    } finally {
      internalData.cashSessions = prevSessions;
      internalData.cashMovements = prevMovements;
      internalData.sales = prevSales;
    }
  });

  it('Multi-Organización y Nueva Tienda: aísla totalmente otra tienda en 0 y el botón Nueva Tienda borra todos los datos de la tienda actual', async () => {
    db.setActiveStore(DEFAULT_STORE_ID);
    db.seedTestData();

    // Asegurar que la tienda matriz tiene datos (producto + venta + turno)
    const matrizBefore = db.getSnapshot();
    expect(matrizBefore.products.length).toBeGreaterThan(0);
    expect(matrizBefore.suppliers.length).toBeGreaterThan(0);

    // 1. Crear una nueva organización aislada en 0 con su propio usuario administrador
    const { store: tiendaNorte, adminUser: adminNorte } = await db.createStore(
      {
        name: 'Market Sucursal Norte',
        ruc: '1790098765001',
        address: 'Av. Norte 123',
      },
      'd0000000-0000-0000-0000-000000000001',
      'Administrador Principal',
      {
        switchToNew: false,
        initialAdmin: {
          full_name: 'Carlos Norte',
          email: `admin.norte.${Date.now()}@market.ec`,
          password: 'password123',
        },
      }
    );

    expect(tiendaNorte.id).toBeTruthy();
    expect(adminNorte).toBeTruthy();
    expect(adminNorte?.store_id).toBe(tiendaNorte.id);
    expect(isMasterAdmin(adminNorte)).toBe(false);

    // 2. Cambiar a "Market Sucursal Norte" y confirmar que está 100% EN 0 y NO ve nada de la tienda Matriz
    db.setActiveStore(tiendaNorte.id);
    const norteZeroSnap = db.getSnapshot();
    expect(norteZeroSnap.products.length).toBe(0);
    expect(norteZeroSnap.sales.length).toBe(0);
    expect(norteZeroSnap.suppliers.length).toBe(0);
    expect(norteZeroSnap.visits.length).toBe(0);
    expect(norteZeroSnap.cashSessions.length).toBe(0);
    expect(norteZeroSnap.movements.length).toBe(0);
    expect(norteZeroSnap.customers.length).toBe(1);
    expect(norteZeroSnap.customers[0].identification_type).toBe('consumidor_final');

    // 3. Crear un producto y abrir turno dentro de "Market Sucursal Norte"
    await db.createProduct(
      {
        internal_code: 'NRT-001',
        name: 'Agua Mineral Norte 500ml',
        unit_of_measure: 'unidad',
        unit_purchase: 'unidad',
        unit_conversion_ratio: 1,
        cost_price: 0.3,
        avg_cost: 0.3,
        sale_price: 0.6,
        iva_rate: 0,
        min_stock: 5,
        max_stock: 100,
        is_active: true,
      },
      15,
      adminNorte!.id,
      adminNorte!.full_name
    );
    db.openCashSession('CAJA-01', 30, 'Apertura Norte', adminNorte!.id, adminNorte!.full_name);

    const norteWithData = db.getSnapshot();
    expect(norteWithData.products.length).toBe(1);
    expect(norteWithData.cashSessions.length).toBe(1);

    // 4. Volver a Tienda Matriz y confirmar que NO ve el producto ni el turno de Sucursal Norte
    db.setActiveStore(DEFAULT_STORE_ID);
    const matrizAfterNorte = db.getSnapshot();
    expect(matrizAfterNorte.products.some((p) => p.name === 'Agua Mineral Norte 500ml')).toBe(false);
    expect(matrizAfterNorte.products.length).toBeGreaterThan(0);

    // 5. Probar el botón "Nueva Tienda" en la UI de Configuración sobre "Market Sucursal Norte" para reiniciar a 0
    const masterAdmin = db.getSnapshot().profiles.find((p) => p.role === 'administrador' && isMasterAdmin(p))!;
    localStorage.setItem('erp_pos_ecuador_session', JSON.stringify(masterAdmin));
    try {
      db.setActiveStore(tiendaNorte.id);
      const { unmount } = renderWithProviders(<SystemSettings />);

      // El botón "Nueva Tienda" está visible en Configuración para el administrador
      const nuevaTiendaButtons = await screen.findAllByRole('button', { name: /Nueva Tienda/i });
      expect(nuevaTiendaButtons.length).toBeGreaterThanOrEqual(1);
      fireEvent.click(nuevaTiendaButtons[0]);

      // Confirmar el reinicio en 0 escribiendo NUEVA TIENDA
      const confirmInput = await screen.findByPlaceholderText('NUEVA TIENDA');
      fireEvent.change(confirmInput, { target: { value: 'NUEVA TIENDA' } });
      const resetConfirmBtn = screen.getByRole('button', { name: /Borrar Todo y Dejar en 0/i });
      fireEvent.click(resetConfirmBtn);

      await waitFor(() => {
        const snapAfterReset = db.getSnapshot();
        expect(snapAfterReset.products.length).toBe(0);
        expect(snapAfterReset.cashSessions.length).toBe(0);
        expect(snapAfterReset.sales.length).toBe(0);
        expect(snapAfterReset.movements.length).toBe(0);
        expect(snapAfterReset.customers.length).toBe(1);
      });
      unmount();

      // 6. Confirmar que al reiniciar Sucursal Norte a 0, Tienda Matriz NO perdió sus datos!
      db.setActiveStore(DEFAULT_STORE_ID);
      const matrizIntact = db.getSnapshot();
      expect(matrizIntact.products.length).toBeGreaterThan(0);
      expect(matrizIntact.suppliers.length).toBeGreaterThan(0);

      // 7. Verificar que UsersManagement (como Master Admin) muestra columna Organización / Tienda y opción de crear nueva organización inline
      const { unmount: unmountMasterUsers } = renderWithProviders(<UsersManagement />);
      expect(await screen.findByText(/Usuarios, Roles & Organizaciones/i)).toBeTruthy();
      expect(screen.getByText('Organización / Tienda')).toBeTruthy();
      expect(screen.getByText('Carlos Norte')).toBeTruthy();
      unmountMasterUsers();

      // 8. Verificar aislamiento estricto cuando inicia sesión el Admin de "Market Sucursal Norte":
      //    - En Usuarios: SOLO ve usuarios de Sucursal Norte y NO ve usuarios de Tienda Matriz
      //    - En Configuración: NO ve "Nueva Tienda", NO ve "Crear Otra Organización", ni lista de organizaciones!
      localStorage.setItem('erp_pos_ecuador_session', JSON.stringify(adminNorte));
      const { unmount: unmountNorteUsers } = renderWithProviders(<UsersManagement />);
      expect(await screen.findByText('Carlos Norte')).toBeTruthy();
      await waitFor(() => {
        expect(screen.queryByText('Administrador Principal')).toBeNull();
      });
      unmountNorteUsers();

      const { unmount: unmountNorteSettings } = renderWithProviders(<SystemSettings />);
      expect(await screen.findByText(/Configuración General de la Tienda/i)).toBeTruthy();
      await waitFor(() => {
        expect(screen.queryByRole('button', { name: /Nueva Tienda/i })).toBeNull();
        expect(screen.queryByRole('button', { name: /Crear Otra Organización/i })).toBeNull();
        expect(screen.queryByText(/Organizaciones \/ Tiendas Activas/i)).toBeNull();
      });
      unmountNorteSettings();

      // 9. Volver como Administrador Maestro de MATRIZ-001 y eliminar "Market Sucursal Norte" desde Configuración
      db.clearTenantLock();
      localStorage.setItem('erp_pos_ecuador_session', JSON.stringify(masterAdmin));
      db.setActiveStore(DEFAULT_STORE_ID);
      const { unmount: unmountDeleteOrg } = renderWithProviders(<SystemSettings />);
      expect(await screen.findByText('Market Sucursal Norte')).toBeTruthy();

      const deleteOrgBtn = screen.getByTitle(/Eliminar organización "Market Sucursal Norte"/i);
      fireEvent.click(deleteOrgBtn);

      const confirmDeleteOrgBtn = await screen.findByRole('button', { name: /Sí, Eliminar Organización/i });
      fireEvent.click(confirmDeleteOrgBtn);

      await waitFor(() => {
        const snapAfterDelete = db.getSnapshot();
        expect(snapAfterDelete.stores.some((s) => s.id === tiendaNorte.id)).toBe(false);
        expect(snapAfterDelete.profiles.some((p) => p.id === adminNorte!.id)).toBe(false);
        expect(snapAfterDelete.stores.some((s) => s.id === DEFAULT_STORE_ID)).toBe(true);
      });
      unmountDeleteOrg();

      // 10. Verificar que la organización principal MATRIZ-001 está protegida contra eliminación
      await expect(db.deleteStore(DEFAULT_STORE_ID)).rejects.toThrow(/Matriz/i);

      // 11. Verificar deduplicación automática de MATRIZ-001 (antiguo UUID aleatorio) vs MATRIZ-PRI (DEFAULT_STORE_ID)
      const consolidated = (db as any).consolidateMatrizStores(
        [
          {
            id: '99999999-9999-4999-8999-999999999999',
            code: 'MATRIZ-001',
            name: 'ERP / POS Ecuador',
            trade_name: 'ERP / POS ECUADOR',
            ruc: '1790012345001',
            address: 'Quito',
            phone: '099',
            email: 'admin@erpposecuador.com',
            establishment_code: '001',
            emission_point_code: '001',
            is_active: true,
            created_at: new Date().toISOString(),
          },
          {
            id: DEFAULT_STORE_ID,
            code: 'MATRIZ-PRI',
            name: 'ERP / POS Ecuador',
            trade_name: 'ERP / POS ECUADOR',
            ruc: '1790012345001',
            address: 'Quito',
            phone: '099',
            email: 'admin@erpposecuador.com',
            establishment_code: '001',
            emission_point_code: '001',
            is_active: true,
            created_at: new Date().toISOString(),
          },
        ],
        false
      );
      expect(consolidated.length).toBe(1);
      expect(consolidated[0].id).toBe(DEFAULT_STORE_ID);
      expect(consolidated[0].code).toBe('MATRIZ-001');
    } finally {
      localStorage.removeItem('erp_pos_ecuador_session');
      db.setActiveStore(DEFAULT_STORE_ID);
    }
  });

  it('Anuncios (15 días de prueba), desactivación manual y desactivación programada en otras organizaciones', async () => {
    const masterAdmin = db.getSnapshot().profiles.find((p) => p.role === 'administrador' && isMasterAdmin(p))!;
    localStorage.setItem('erp_pos_ecuador_session', JSON.stringify(masterAdmin));

    const { store: tiendaPrueba, adminUser: adminPrueba } = await db.createStore(
      {
        name: 'Market Prueba 15D',
        ruc: '1790055544001',
        address: 'Guayaquil',
      },
      masterAdmin.id,
      masterAdmin.full_name,
      {
        switchToNew: false,
        initialAdmin: {
          full_name: 'Laura Prueba',
          email: `laura.prueba.${Date.now()}@market.ec`,
          password: 'password123',
        },
      }
    );

    try {
      // 1. Matriz publica anuncio de 15 días de prueba y programa corte en 15 días en todas las demás tiendas
      const affected = await db.broadcastAnnouncementToOtherStores(
        {
          enabled: true,
          text: 'Tienes 15 días de prueba gratuita. Comunícate para activar tu mensualidad.',
          type: 'warning',
          scheduleDays: 15,
        },
        masterAdmin.id,
        masterAdmin.full_name
      );
      expect(affected).toBeGreaterThanOrEqual(1);

      const updatedTrialStore = db.getStoreById(tiendaPrueba.id)!;
      expect(updatedTrialStore.announcement_enabled).toBe(true);
      expect(updatedTrialStore.announcement_text).toContain('15 días de prueba');
      expect(getDaysRemaining(updatedTrialStore.auto_deactivate_at)).toBe(15);
      expect(isStoreEffectivelySuspended(updatedTrialStore).suspended).toBe(false);

      // 2. Verificar que el banner de anuncio aparece en AppShell para el usuario de esa organización
      localStorage.setItem('erp_pos_ecuador_session', JSON.stringify(adminPrueba));
      db.setActiveStore(tiendaPrueba.id);
      const { unmount: unmountBanner } = renderWithProviders(
        <AppShell currentRoute="dashboard" onNavigate={() => {}}>
          <div>Contenido Tienda Prueba</div>
        </AppShell>
      );
      expect(await screen.findByText(/Tienes 15 días de prueba gratuita/i)).toBeTruthy();
      expect(screen.getByText(/Quedan 15 días/i)).toBeTruthy();
      unmountBanner();

      // 3. Desactivación manual por falta de pago -> queda suspendida inmediatamente
      await db.updateStoreControl(
        tiendaPrueba.id,
        { is_active: false, suspension_reason: 'Mensualidad vencida' },
        masterAdmin.id,
        masterAdmin.full_name
      );
      const manualSusp = isStoreEffectivelySuspended(db.getStoreById(tiendaPrueba.id));
      expect(manualSusp.suspended).toBe(true);
      expect(manualSusp.expiredBySchedule).toBe(false);
      expect(manualSusp.reason).toBe('Mensualidad vencida');

      // 4. Reactivar y programar fecha en el pasado -> queda suspendida automáticamente por vencimiento
      const pastIso = new Date(Date.now() - 60 * 1000).toISOString();
      await db.updateStoreControl(
        tiendaPrueba.id,
        { is_active: true, auto_deactivate_at: pastIso },
        masterAdmin.id,
        masterAdmin.full_name
      );
      const autoSusp = isStoreEffectivelySuspended(db.getStoreById(tiendaPrueba.id));
      expect(autoSusp.suspended).toBe(true);
      expect(autoSusp.expiredBySchedule).toBe(true);

      // 5. En Configuración como Matriz se ven los controles de Anuncio / Plan y Anuncios Masivos
      db.clearTenantLock();
      localStorage.setItem('erp_pos_ecuador_session', JSON.stringify(masterAdmin));
      db.setActiveStore(DEFAULT_STORE_ID);
      const { unmount: unmountSettings } = renderWithProviders(<SystemSettings />);
      expect(await screen.findByText(/Anuncios para las Demás Organizaciones/i)).toBeTruthy();
      expect(screen.getByTitle(/Configurar anuncio, prueba o corte programado de "Market Prueba 15D"/i)).toBeTruthy();
      unmountSettings();

      // 6. Verificar bloqueo estricto de tenant (lockTenantStore):
      //    Una organización cliente bloqueada JAMÁS puede cambiar a la Matriz ni ver filas con store_id vacío/Matriz
      db.setActiveStore(DEFAULT_STORE_ID);
      db.seedTestData();
      expect(db.getSnapshot().products.length).toBeGreaterThan(0);

      db.lockTenantStore(tiendaPrueba.id);
      db.setActiveStore(DEFAULT_STORE_ID); // Intento forzado de saltar a Matriz debe ser ignorado
      expect(db.getActiveStoreId()).toBe(tiendaPrueba.id);
      const lockedSnap = db.getSnapshot();
      expect(lockedSnap.activeStoreId).toBe(tiendaPrueba.id);
      expect(lockedSnap.stores.map((s) => s.id)).toEqual([tiendaPrueba.id]);
      expect(lockedSnap.profiles.every((p) => p.store_id === tiendaPrueba.id)).toBe(true);
      expect(lockedSnap.products.length).toBe(0);
      expect(lockedSnap.sales.length).toBe(0);
      expect(lockedSnap.suppliers.length).toBe(0);
      expect(lockedSnap.visits.length).toBe(0);
      expect(lockedSnap.cashSessions.length).toBe(0);

      // 7. Crear operaciones dentro de la organización cliente y verificar sellado estricto de store_id
      const clientAdmin = adminPrueba!;
      const prodCliente = await db.createProduct(
        {
          internal_code: 'CLI-001',
          barcode: '7869990001112',
          name: 'Producto Exclusivo Cliente B',
          category_id: lockedSnap.categories[0].id,
          unit_of_measure: 'unidad',
          unit_purchase: 'unidad',
          unit_conversion_ratio: 1,
          cost_price: 1.5,
          avg_cost: 1.5,
          sale_price: 2.5,
          iva_rate: 15,
          min_stock: 2,
          max_stock: 50,
          is_active: true,
        },
        10,
        clientAdmin.id,
        clientAdmin.full_name
      );
      expect(prodCliente.store_id).toBe(tiendaPrueba.id);

      const suppCliente = await db.createSupplier({
        ruc: '1799998887001',
        business_name: 'Proveedor Exclusivo Cliente B',
        trade_name: 'Prov Cliente B',
        city: 'Quito',
        address: 'Av. Prueba',
        payment_terms_days: 15,
        lead_time_days: 2,
        is_active: true,
      });
      expect(suppCliente.store_id).toBe(tiendaPrueba.id);

      const kardexCliente = await db.executeKardexMovement({
        productId: prodCliente.id,
        movementType: 'ajuste_positivo',
        quantityIn: 5,
        quantityOut: 0,
        unitCost: 1.5,
        userId: clientAdmin.id,
        userName: clientAdmin.full_name,
        reason: 'Stock inicial tienda cliente',
      });
      expect(kardexCliente.store_id).toBe(tiendaPrueba.id);

      const sessionCliente = db.openCashSession('CAJA-B', 100, 'Apertura Cliente B', clientAdmin.id, clientAdmin.full_name);
      expect(sessionCliente.store_id).toBe(tiendaPrueba.id);

      const saleCliente = await db.processSale(
        {
          customerId: db.getSnapshot().customers[0].id,
          items: [{ productId: prodCliente.id, quantity: 1 }],
          paymentMethod: 'efectivo',
          amountPaid: 5,
          sessionId: sessionCliente.id,
        },
        clientAdmin.id,
        clientAdmin.full_name
      );
      expect(saleCliente.store_id).toBe(tiendaPrueba.id);
      const afterOpsSnap = db.getSnapshot();
      expect(afterOpsSnap.internalDocs.length).toBe(1);
      expect(afterOpsSnap.internalDocs[0].store_id).toBe(tiendaPrueba.id);

      // 8. Cerrar sesión debe limpiar toda la caché operativa en RAM (0 mezcla al cambiar de cuenta en el mismo navegador)
      db.clearOperationalCacheOnLogout();
      const postLogoutSnap = db.getSnapshot();
      expect(postLogoutSnap.products.length).toBe(0);
      expect(postLogoutSnap.sales.length).toBe(0);
      expect(postLogoutSnap.suppliers.length).toBe(0);
      expect(postLogoutSnap.cashSessions.length).toBe(0);
      expect(postLogoutSnap.internalDocs.length).toBe(0);
    } finally {
      db.clearTenantLock();
      await db.deleteStore(tiendaPrueba.id, { deleteAssignedUsers: true }, masterAdmin.id, masterAdmin.full_name);
      localStorage.removeItem('erp_pos_ecuador_session');
      db.setActiveStore(DEFAULT_STORE_ID);
    }
  });
});
