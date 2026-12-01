# Archivo del frontend hotelero — 1 de diciembre de 2026

## Leer primero

El traspaso vigente y el punto de partida para continuar están en [HANDOFF.md del laboratorio de Pin&Go](https://github.com/freddiefernandezmaysonet-netizen/pin-go-backend/blob/lab/multiroom-from-production-fbdd6f6/HANDOFF.md).

Esta rama conserva el trabajo anterior del chat para poder consultarlo y recuperarlo. **Es un archivo histórico; no está aprobado para fusionarse completo ni desplegarse.** La decisión más reciente del usuario es adaptar Pin&Go a alojamientos con múltiples habitaciones, manteniendo sus automatizaciones y reutilizando sus flujos actuales. El nuevo trabajo parte de la copia del backend productivo identificada en el traspaso principal.

## Qué conserva esta rama

El código de aplicación corresponde al último estado local del frontend: commit original `667555aa28e24711d3f97dbf011db07176e02489`, árbol `8c4610f0e1e6a69ecf760ff818d9682a2c0eb2f8`.

Las únicas adiciones respecto a ese árbol son:

- Los archivos de respaldo y traspaso de `docs/handoff/`.
- La entrada `git.deploymentEnabled["archive/hotel-work-2026-12-01"] = false` en `vercel.json`, para que este archivo no origine un despliegue de Vercel.

El commit de publicación tiene otro identificador porque se creó mediante la API de GitHub. El bundle incluido conserva los identificadores y relaciones originales entre commits.

| Rama original | Commit original | Situación al preparar el respaldo |
|---|---|---|
| `feat/managed-hotel-setup-foundation` | `717a682358afe86f0518af5aee49fb90762fd3d2` | Publicada previamente. |
| `feat/hotel-commercial-offers` | `d9f76375013a13c673030b3ff7ff612d2565c09a` | Publicada previamente. |
| `feat/hotel-guest-register` | `2d77d25d72a1dc9fcf55b9cb326386363cc9ec95` | Contenido idéntico al commit remoto `94485cf2475a00e2da72883ce5bda917fa9a189e`. |
| `feat/hotel-stay-proposals` | `0022e6cb29b2ea9d156229ec6a49f83641d934e8` | Prototipo histórico de solicitudes y cotizaciones manuales. |
| `fix/hotel-automation-direction` | `667555aa28e24711d3f97dbf011db07176e02489` | Corrección que retira el prototipo manual del flujo habitual. |

## Decisiones que no deben perderse

El usuario descartó convertir la operación normal de hoteles en un flujo de solicitudes, cotizaciones y aprobaciones rutinarias del anfitrión. Por eso el último estado desmonta `HotelStayProposalsPanel` de `HotelsPage`. Los archivos del prototipo y sus pruebas se conservan para trazabilidad; su presencia no es una instrucción para volver a montarlo.

El archivo todavía contiene la separación histórica de pantallas hoteleras, incluido el manejo de `HOTEL_ONLY`, y la asociación documental que requería intervención. Esos componentes no representan la experiencia final aprobada. La dirección acordada es usar el mismo onboarding y Add Properties, diferenciando alojamientos que se reservan completos de alojamientos cuyas habitaciones se reservan de forma independiente. La administración debe seguir siendo similar a Pin&Go y exigir poca o ninguna intervención habitual.

La facturación comercial del hotel a Pin&Go y el precio de la estadía del huésped son conceptos diferentes. Los descuentos, el check-in validado, comunicaciones, pagos, acceso y limpieza existentes deben aprovecharse según el diseño descrito en el traspaso principal.

## Restaurar los commits originales

Archivo: [`pin-go-dashboard-hotel-work-2026-12-01.bundle`](pin-go-dashboard-hotel-work-2026-12-01.bundle).

Tamaño: `159566` bytes.

SHA-256: `c6b6677e55f9acd0ee7c75c86d37f5a3601784714560f5336e83f5b4ef46846a`.

El bundle contiene cinco referencias e historial hotelero a partir del commit publicado `8ff7262f6a6887e962af66d5d0c76fe7630a8ee3`, que es su único requisito previo. No contiene bases de datos, variables de entorno, credenciales ni dependencias instaladas.

Desde un clon nuevo del repositorio:

```bash
git clone https://github.com/freddiefernandezmaysonet-netizen/pin-go-dashboard.git pin-go-dashboard-recovery
cd pin-go-dashboard-recovery
git switch --detach origin/archive/hotel-work-2026-12-01
git bundle verify docs/handoff/pin-go-dashboard-hotel-work-2026-12-01.bundle
git fetch docs/handoff/pin-go-dashboard-hotel-work-2026-12-01.bundle 'refs/heads/*:refs/remotes/chat-handoff/*'
git show refs/remotes/chat-handoff/fix/hotel-automation-direction
```

Estas referencias de recuperación permiten consultar y seleccionar cambios sin sustituir las ramas que ya existan en GitHub. No es necesario restaurar todo el prototipo para continuar el producto.

## Verificación del respaldo

Se partió de un repositorio bare vacío. Se obtuvo desde GitHub únicamente el commit previo publicado, se confirmó que el último commit local no existía todavía, se verificó e importó el bundle y se comprobaron las cinco referencias y el árbol final original. `git fsck --full` terminó correctamente. El inventario y las huellas están en [`frontend-backup-manifest.json`](frontend-backup-manifest.json); el resultado de restauración está en [`frontend-restore-verification.json`](frontend-restore-verification.json).

Esta verificación comprueba la integridad y recuperación del respaldo. Las pruebas funcionales históricas y sus limitaciones se documentan en el traspaso principal; no se ejecutaron nuevas pruebas funcionales ni se modificó producción para preparar este archivo.
