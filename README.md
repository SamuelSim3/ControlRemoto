# Control Remoto (Android, IP + IR)

Android 8 o superior. El IR requiere un teléfono con emisor infrarrojo.

## Generar el APK
**Android Studio:** File > Open > carpeta `ControlRemoto`, espera la sincronización y usa Run con tu celular conectado
(depuración USB activada).

**Sin instalar nada:** sube el contenido de la carpeta (incluida `.github`) a un repositorio de GitHub.
En la pestaña Actions, abre la ejecución "APK" y descarga `control-remoto-apk`.

## Uso
Agregar equipo > elige la plantilla > captura IP y puerto. Toque: envía. Toque largo: edita.
El teléfono y los equipos deben estar en la misma red. Conviene fijar la IP de cada equipo en el router.

| Plantilla | Qué activar o capturar |
|---|---|
| Samsung TV (red) | Permitir el control por red y aceptar el aviso en la TV la primera vez. MAC para encender. |
| Samsung pantalla comercial | Control por red (MDC) activo. ID de pantalla (normalmente 1). |
| LG TV webOS | Aceptar el aviso en la TV. Para encender: opción de encendido desde móvil + MAC. |
| LG pantalla comercial | Control por red activo. Los comandos usan Set ID 01. |
| MAXHUB serie CMA (ND43CMA a ND98CMA) | Cable de red, puerto 4664. **Por confirmar** (ver abajo). |
| MAXHUB API HTTP | Número de serie, **magic code** (lo define MAXHUB o tu integrador) y MAC. Depende del modelo/firmware. |
| MAXHUB RS-232 | Convertidor serial a IP (9600, 8N1) en modo TCP; captura su puerto. |
| Sony Bravia (red) | Activar "Remote device / Renderer" y "Remote start" en el menú de red. PSK solo si la TV la pide. |
| Proyector PJLink | PJLink activo en el proyector; contraseña si la pide. |
| Samsung / LG IR | Solo apuntar el teléfono. |

## MAXHUB serie CMA: cómo confirmar
Prueba en este orden: Silencio/Sonido, Vol 20/40, HDMI 1, Pantalla no/sí y al final Apagar/Encender.
Las tramas vienen del protocolo de IFP V6, que indica que encender y apagar solo funcionan por RS-232.
Si por red no responden, usa "Pantalla no/sí", o un convertidor RS-232 a IP (9600, 8N1) y cambia IP y puerto.
Los botones TCP muestran en pantalla la respuesta del equipo (o "no respondió"), útil para confirmar el protocolo.
El volumen es por nivel fijo; edita el botón para otros valores.

## Probar conexión
Dentro de un equipo, "Probar conexión" revisa unos 20 puertos comunes de su IP y dice cuáles responden.
Sirve para saber si la IP es la del panel o la de una computadora (OPS) y qué puerto usar.

## Buscar en la red
"Buscar en la red" revisa las direcciones de la misma subred (máscara /24) y sugiere el tipo por el puerto abierto.
Los equipos deben estar encendidos. La MAC no se detecta: captúrala si quieres encender por red.
El tipo sugerido es una pista; confírmalo.

## Sony Bravia antigua
Probablemente funcione sin clave en modelos 2010-2013. Algunos 2011-2012 piden registrar el control en la TV,
y eso todavía no está implementado.

## Agregar otras marcas
Usa "Otro equipo (vacío)" y crea botones: TCP, UDP, HTTP (texto o hex), IR NEC o Pronto Hex.

## Estado de las pruebas
- Probado contra equipos simulados: TCP, UDP, HTTP, PJLink, MAXHUB API, Samsung TV y LG webOS.
- **No probado:** pantallas de la app (no se compiló el APK) ni equipos reales.
- Los códigos IR Samsung/LG y los comandos de LG comercial y Samsung MDC son los de uso común;
  no se cotejaron con el manual de tu modelo.
- No encontré códigos IR publicados de MAXHUB, por eso no hay plantilla IR para esa marca.
  Si consigues el código (Pronto o NEC), se captura en un botón.
- El token, el magic code y las contraseñas se guardan sin cifrar dentro de la app.

## Fuentes
- Bravia 2010-2013: https://github.com/FabioRueda/sony-bravia-ircc-control
- Bravia 2011-2012 (registro): https://github.com/cheanrod/ha-sony-bravia-legacy
- Puerto y parámetros serie de CMA: https://aveosystems.com/wp-content/uploads/product_pdfs/Maxhub_Mira_Connect.pdf
- Tramas (IFP V6): https://sgp-cstore-pub.maxhub.com/maxhub_global_public/software/v6/IFP%20V6%20RS-232%20&%20LAN%20Protocol%20%20Specification%20-0725.pdf
- API HTTP MAXHUB: https://20624153.fs1.hubspotusercontent-na1.net/hubfs/20624153/TIME%20T%C3%89CNICO/MAXHUB%20IFP%20HTTP%20Commands.pdf
- Tramas RS-232 (Shirui; verificar que tu modelo las use): https://147545.fs1.hubspotusercontent-na1.net/hubfs/147545/Support/Interactive%20Displays/Extras/RS-232_Codes_for_Series-2_Interactive_Flat_Panel_Displays.pdf
- Emparejamiento LG sin firma: https://github.com/home-assistant/core/issues/172703
