# Revisión de consistencia de UI móvil — 17 diciembre 2026

Alcance: código móvil, accesos de navegación actuales y controles compartidos.
No equivale a una revisión visual en un teléfono. WEB queda fuera del alcance.

## Actualizado en esta revisión

- `src/screens/shelf/ThresholdsScreen.js`: sustituido el marco anterior por
  `ThresholdsUI.js`, usando los tokens de Inicio y las acciones y avisos de
  Ocupación por cámara. Tarjetas por zona, ayudas, campos numéricos, estado de
  foco, navegación suave con Tienda activa y regreso a Ocupación por cámara.
- Se mantienen permisos, validación y contrato de guardado. Se retiró el aviso
  confuso sobre aplicación a la cámara; solo se confirma «Umbrales guardados».
- `src/screens/devices/DeleteDeviceScreen.js`: la ruta real
  **Equipos → Ver todos → Control de aforo → Eliminar equipo** llegaba a la
  rama genérica antigua. Ahora usa el marco actual, botones de peligro suaves,
  tarjetas y navegación con Tienda activa. Cancelar regresa a `aforo-detail`.
  El sensor ambiental usa la misma rama. No se cambiaron las ramas específicas
  de cámara y guía, que ya tenían su diseño nuevo.
- `src/screens/devices/DeviceUI.js`: modernizado su marco visual y los avisos
  de error/carga, conservando hooks, operaciones y exports. Sus consumidores
  existentes heredan el diseño sin duplicar componentes ni cambiar contratos.
- `src/components/layout.js` y `src/theme/controls.js`: modernizados `Primary`,
  `Info`, `FieldCard`, `TextField`, `NavRow` y `SectionLabel`. Esto cubre controles
  interiores de Estantes, Mapas de personal/cliente y fichas de estantes.
  Se mantienen las firmas usadas por esas pantallas; los botones permiten texto
  ampliado, los campos tienen estado de foco y los avisos distinguen errores.
- `src/screens/devices/ShelvesScreen.js`: unificados colores, tipografía,
  tarjetas, estados y vista rápida de cámara con los tokens actuales.
- `src/components/maps/`: unificados visor, símbolos, selección, paleta,
  selector de estantes y ficha de productos/guía LED. No se cambió la lógica
  de gestos, asociaciones, solicitudes de guía, guardado ni publicación.
- `src/screens/auth/RecoveryScreen.js`: usa el mismo tema que Login/Registro.
  Mantiene la explicación real: no existe envío de enlaces de recuperación.
- `src/components/TemperatureIndicator.js`: el panel abierto desde Inicio
  deja el diálogo oscuro antiguo y usa una hoja clara con acciones actuales.
- `src/components/BatteryState.js`: misma paleta y escala visual del resto de
  la ficha de aforo, conservando porcentajes, estados, reconsulta y avisos.

## Cómo se decidió el alcance

La presencia de un archivo o una ruta registrada **no demuestra que la pantalla
se use**. Se distinguieron los accesos de las pantallas actuales y los controles
compartidos que estas renderizan.

Importar `BottomNav` de `layout` con `appearance="soft"` no es por sí solo un
pendiente. Tampoco lo es importar únicamente hooks de `DeviceUI`: cámaras,
calibración y guía usan esos hooks con componentes visuales nuevos.

## Rutas residuales o archivos sin acceso actual identificado

- `customer/CustomerPurchasesScreen.js`: existe la ruta `purchases`, pero no se
  encontró un botón o enlace en la UI actual que la abra. No se rediseñó esa
  pantalla ni se agregó un acceso nuevo.
- `devices/DiagnosticsScreen.js`: existe `device-diagnostics` en el navegador,
  pero no se encontró un acceso desde las pantallas actuales. No se rediseñó
  su contenido técnico ni se agregó un acceso.
- Registro/búsqueda anterior: siguen registrados varios pasos independientes.
  `AddDeviceScreen` usa ahora `deviceRegistrationFlow` y una composición nueva.
  No se modificaron los archivos de esos pasos para forzar su activación.
  Los que todavía consumen `DeviceUI` heredan el nuevo marco compartido.

- `alerts/AlertsScreen.js` y `alerts/AlertsUI.js`: UI anterior. La ruta activa
  `alerts` importa `LiveAlertsScreen`, no esta pantalla.
- `devices/SelectShelfScreen.js`: conserva `DeviceUI`, pero no tiene una entrada
  directa en el mapa de rutas de `AppNavigator.js`.

No se eliminaron archivos, rutas o funciones residuales: retirarlos es una tarea
distinta y requiere verificar su uso antes.

## Verificación manual pendiente

Comprobar en Android/iOS:

- Equipos → Ver todos → Control de aforo → Eliminar equipo: conservar, borrar,
  error de conexión y retiro forzado con confirmación separada.
- La misma ruta para sensor ambiental; eliminación de cámara y guía sin cambios
  en sus flujos.
- Umbrales: teclado, desplazamiento, texto ampliado, permisos y guardado.
- Formularios y paneles de Estantes; selección, zoom y asociaciones de Mapas.
- Login → Recuperar acceso e Inicio → Temperatura.

Las pruebas de render e interacción simulada no sustituyen esta revisión nativa.
Esta tarea no genera ni despliega un APK.
