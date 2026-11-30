# TORQ ERP

Sistema de gestión interno (ERP) en formato web desarrollado con **React + Vite + TypeScript + Tailwind CSS**, listo para desplegar en **Vercel** y conectar a **Supabase**.

## Módulos incluidos
- **Dashboard ERP**: KPIs (Ventas, Costo de Ventas, Egresos, Ganancia Neta, Total Ventas), filtros Diario/Semanal/Mensual, Modo Porcentajes y 4 gráficos interactivos (Barras, Líneas, Área, Dona y Círculo).
- **Punto de Venta (POS)**: Listas Minorista/Mayorista, búsqueda rápida con `Enter`, cálculo de vuelto en Efectivo, descuentos, confirmación detallada (sin impresión de tickets) y ventas del día.
- **Pedidos**: Búsqueda, detalle de ítems y anulación con restauración automática de stock e impacto en finanzas.
- **Inventario**: Precios de compra, minorista, mayorista, ganancia/margen, stock actual/mínimo, reposición rápida y ajuste masivo de precios (porcentaje o monto fijo, por categoría o productos específicos) con vista previa.
- **Historial de Stock**: Auditoría de entradas, salidas y ajustes.
- **Finanzas & Caja**: Ingresos, egresos, balance neto y carga manual de transacciones.
- **Reportes / Export**: Generación de archivos Excel (`.xlsx`) multi-hoja (Dashboard, Productos Vendidos, Ventas, Finanzas, Stock e Inventario).
- **Categorías**: Gestión de categorías e íconos con favoritos para el POS.
- **Modo Noche / Modo Día**: Interruptor persistente en la barra lateral.

## Conexión a Supabase
1. Creá un proyecto en [Supabase](https://supabase.com/).
2. En **SQL Editor**, ejecutá el script [`supabase/schema.sql`](./supabase/schema.sql).
3. Configurá las variables de entorno (ver `.env.example`):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

## Deploy en Vercel
1. Importá este repositorio en [Vercel](https://vercel.com/new).
2. Agregá `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en **Environment Variables**.
3. Hacé clic en **Deploy** (`vercel.json` ya configura Vite, `dist` y rewrites SPA).
