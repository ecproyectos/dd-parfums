# D&D Parfums · Caja e Inventario

App web para la tienda de perfumes **D&D Parfums**: ventas, inventario e inversión, con precios en USD convertidos a CUP con la tasa del día.

- **Vender**: fragancias a granel por presentación (50, 100, 125, 150 y 200 ml) y perfumes premium en frasco sellado. Cobro en CUP, USD o transferencia, con vuelto.
- **Inventario**: granel en ml (costo por litro, costo promedio en cada compra), premium en unidades, mermas y conteos, alertas de reposición.
- **Ventas del día**: cuadre de caja, ventas por presentación, ml servidos, ganancia bruta y neta, gastos, tickets.
- **Inversión**: aportes por inversionista (CUP o USD), gastos de inversión y recuperación.
- **Ajustes**: lista de precios por tamaño en USD (y costo del frasco), tasa, usuarios (administrador / vendedor), respaldo.

Funciona sin internet y sincroniza con Supabase al volver la conexión.

## Estructura
- `index.html` — la app (un solo archivo). Conexión a Supabase en la constante `SB` al inicio del script.
- `marca.html` — guía de identidad visual.
- `supabase/schema.sql` — tablas, funciones y políticas de seguridad.
- `supabase/functions/usuarios` — función para crear el administrador inicial y gestionar usuarios (requiere el secreto `SETUP_CODE`).
- `.github/workflows/static.yml` — publica en GitHub Pages en cada cambio a `main`.
