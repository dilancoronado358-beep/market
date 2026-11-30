import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AuthProvider } from '../context/AuthContext';
import { StoreProvider } from '../context/StoreContext';
import { PointOfSale } from '../pages/pos/PointOfSale';
import { VisitsList } from '../pages/visits/VisitsList';
import { db } from '../lib/databaseState';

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
});
