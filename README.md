# Frontend SelfIQ — Aplicación móvil

Aplicación móvil del sistema **SelfIQ**, desarrollada con **Expo SDK 58** y **React Native 0.88** en **JavaScript**

Este repositorio contiene exclusivamente el cliente móvil: la interfaz que consume la API del backend para consultar y operar el sistema IoT.

---

## 📌 Contexto en el sistema

SelfIQ usa una arquitectura híbrida local/nube. Los ESP32 capturan datos y se comunican por MQTT con una Raspberry Pi (gateway de sucursal), que sincroniza con el backend en la nube. La app móvil solo habla con el backend.

```text
Sensores / ESP32
      │
      ▼
Raspberry Pi (gateway)
      │
      ▼
Backend en la nube (FastAPI)
      │
      ▼
   API REST / WSS
      │
      ▼
┌─────────────────────┐
│  App móvil (Expo)   │
└─────────────────────┘
```

---

## 🧰 Stack

| Componente         | Versión                                       |
| ------------------ | --------------------------------------------- |
| Expo               | `~58.0.19`                                    |
| React Native       | `0.88.0`                                      |
| React              | `19.3.0`                                      |
| React Native Web   | `^0.21.4` (solo para ejecución web de prueba) |
| Gestor de paquetes | **pnpm**                                      |

Librerías destacadas: `expo-secure-store` (sesión), `expo-clipboard`, `react-native-svg`, `react-native-safe-area-context`.

---

## 📁 Estructura del proyecto

```text
.
├── App.js                    # Raíz: providers, área segura y navegación
├── index.js                  # Registro del componente raíz de Expo
├── api.js                    # Compatibilidad temporal de imports (usa src/services)
├── app.json                  # Configuración de Expo
├── eas.json                  # Perfiles de build/submit de EAS (local, ignorado por git)
├── src/
│   ├── app/
│   │   └── AppNavigator.js    # Máquina de estados de rutas (useState)
│   ├── screens/              # Pantallas por área: auth, home, devices, customer,
│   │                         #   maps, promotions, admin, branches, gateways, shelf...
│   ├── components/           # Componentes reutilizables (UI, íconos, batería...)
│   ├── services/             # Cliente HTTP y servicios por dominio (auth, devices, POS...)
│   ├── context/              # AuthContext, DeviceContext, CustomerInboxContext
│   ├── utils/                # Hooks y lógica pura (ocupación, mapas, validaciones...)
│   ├── config/               # env.js, appInfo.js, temperature.js, timezones.js
│   └── theme/                # Colores, tokens y estilos por pantalla
├── assets/                   # Íconos e imágenes
├── design/                   # Notas de diseño (flujos y tokens)
└── tests/                    # Pruebas en Node (archivos .mjs)
```

La navegación es una **máquina de estados simple** en `src/app/AppNavigator.js`: un mapa de nombres de ruta a pantallas. No se usa Expo Router.

---

## 🛠 Requisitos

- **Node.js** compatible con Expo SDK 58.
- **pnpm** instalado.
- Opcional para dispositivo físico: **Expo Go** o un development build.
- El backend corriendo (o su URL pública) para que la app funcione.

---

## ⚙️ Variables de entorno

Crea un archivo `.env` en la raíz (está ignorado por git):

```bash
EXPO_PUBLIC_API_URL="https://tu-backend.up.railway.app"
```

- `EXPO_PUBLIC_API_URL` es la URL pública del backend.
- Se toleran valores sin esquema (se asume `https://`) y se recortan las barras finales.
- Se valida en `src/config/env.js`: debe ser HTTP/HTTPS, sin credenciales, parámetros ni fragmentos. En producción debe ser HTTPS.
- **Reinicia Expo** después de cambiarla.
- Nunca pongas secretos del backend o de InfluxDB en variables `EXPO_PUBLIC_*`: quedan embebidos en el bundle del cliente.

---

## 🚀 Instalación y ejecución

```bash
# 1. Instalar dependencias
pnpm install

# 2. Iniciar el servidor de desarrollo de Expo
pnpm start

# Atajos
pnpm android    # abrir en Android
pnpm ios        # abrir en iOS
pnpm web        # ejecutar en navegador (solo prueba)
```

### URLs del backend según el entorno

| Entorno | `EXPO_PUBLIC_API_URL` |
|---|---|
| Web / iOS (simulador) | `http://localhost:8000` |
| Emulador Android | `http://10.0.2.2:8000` |
| Teléfono físico | `http://<IP-LAN-del-equipo>:8000` |

Para un dispositivo físico puedes lanzar directamente:

```bash
EXPO_PUBLIC_API_URL=http://192.168.1.20:8000 pnpm start
```

El registro de personal requiere un token de sucursal y deja la cuenta pendiente de aprobación, tal como valida el backend.

---

## 🧪 Pruebas

Las pruebas usan el runner de Node sobre archivos `.mjs`:

```bash
# Ejecutar todas (la forma de directorio falla: usa el glob)
node --test tests/*.mjs

# Un archivo específico
node --test tests/temperature.test.mjs
```

La carpeta `tests/` cubre pantallas, servicios, hooks y utilidades (por ejemplo `tests/battery.test.mjs`, `tests/device-detail.test.mjs`, `tests/customer-home.test.mjs`).

Antes de dar una tarea por terminada, ejecuta `pnpm lint` y las pruebas. No hay paso de typecheck.

---

## 📦 Build y distribución (EAS)

Los builds y las actualizaciones se hacen con **EAS**:

```bash
pnpm dlx eas-cli build      # compilar
pnpm dlx eas-cli submit     # enviar a la tienda
pnpm dlx eas-cli update     # actualización OTA
```

Perfiles disponibles en `eas.json`: `development`, `preview` (APK) y `production`.

> Si `ios/` y `android/` no existen, se generan automáticamente (Continuous Native Generation). **No los edites a mano**: configura el comportamiento nativo en `app.json` y sus plugins.
>
> Expo Go solo incluye módulos nativos precompilados. Si agregas una librería con código nativo, usa un development build (`npx expo run:ios|android` o `eas build --profile development`).

---

## 🧭 Convenciones del proyecto

- **Solo JavaScript**: no hay `tsconfig.json` ni paso de tipos.
- Usa **pnpm**, no npm (existe un `package-lock.json` obsoleto; ignóralo).
- Navegación por rutas en `AppNavigator.js`; no agregues archivos de Expo Router (`src/app/*.tsx`, `_layout.tsx`) ni la dependencia `expo-router` salvo una migración deliberada.
- Los nuevos imports de API van por `src/services/`; `api.js` solo existe por compatibilidad.
- Prefiere módulos de Expo antes que librerías de terceros.
- La app web (`Frontend-SelfIQ-26-2_WEB`) es independiente y no se sincroniza desde este repositorio.

---

## 📖 Documentación relacionada

- Expo SDK 58: https://docs.expo.dev/versions/v58.0.0/
- Backend: `backend-proyecto-2026_2/README.md` (API, variables y despliegue).
- Telemetría y aforo: `backend-proyecto-2026_2/TELEMETRIA.md` y `TELEMETRIA_AFORO.md`.
- Diseño de la app: `design/README.md`, `design/flows.md`, `design/tokens.md`.
