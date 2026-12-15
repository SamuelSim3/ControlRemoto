# Control Remoto (React + Node.js, IP + IR)

Aplicación web React con servidor Express para controlar televisores, pantallas comerciales y proyectores en la red local mediante protocolos IP, además de validación y generación de señales IR (NEC, Samsung, Sony SIRC y Pronto Hex).

## Requisitos

- Node.js 22+
- Para enviar comandos IP reales (TCP, UDP, Wake-on-LAN, HTTP, PJLink, MAXHUB, Samsung Smart TV, LG webOS, Sony Bravia), el servidor debe ejecutarse en la misma red local que los equipos.
- Los comandos IR validan y construyen la señal (portadora y pulsos en microsegundos), pero los navegadores web estándar no cuentan con emisor infrarrojo físico.

## Desarrollo y compilación

```bash
npm install
npm run dev      # Inicia el servidor en http://0.0.0.0:3000
npm run build    # Compila el cliente React con Vite
npm run start    # Ejecuta el servidor en modo producción
npm run lint     # Verifica tipos con TypeScript
```

## Funcionalidades

- **Mis equipos**: lista persistente en `localStorage`, búsqueda automática en la subred `/24` (`Buscar en la red`) y creación desde 13 plantillas preconfiguradas (`Samsung TV`, `LG webOS`, `Sony Bravia`, `MAXHUB`, `PJLink`, `Otro equipo`).
- **Control remoto**: cuadrícula de botones de 3 columnas (clic para enviar, mantener presionado o clic derecho para editar), edición de datos del equipo, diagnóstico de puertos abiertos (`Probar conexión`), creación/edición/prueba de botones y eliminación de equipos.
- **Protocolos soportados**: `TCP_TEXT`, `TCP_HEX`, `UDP_TEXT`, `UDP_HEX`, `HTTP`, `WOL`, `SAMSUNG_TV` (WebSocket con huella TLS y token), `SAMSUNG_MDC`, `LG_WEBOS` (WebSocket con emparejamiento y canal pointer), `PJLINK` (autenticación MD5), `MAXHUB` (API HTTP con token MD5 y Wake-on-LAN), `SONY_IRCC` (SOAP/PSK) y constructores IR (`IR_NEC`, `IR_SAMSUNG`, `IR_SONY`, `IR_PRONTO`).
