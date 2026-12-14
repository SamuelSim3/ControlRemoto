package com.control.remoto.core

/** Forma en que un botón envía su comando. [hint] se muestra en el editor. */
enum class Kind(val title: String, val hint: String) {
    IR_NEC("IR NEC (LG y muchos otros)", "dirección,comando en hex. Ej: 04,08"),
    IR_SAMSUNG("IR Samsung", "dirección,comando en hex. Ej: 07,02"),
    IR_SONY("IR Sony", "dispositivo,comando en decimal. Ej: 1,18"),
    SONY_IRCC("Sony Bravia (red)", "dispositivo,comando en decimal (ej: 1,18) o código IRCC"),
    IR_PRONTO("IR Pronto Hex", "0000 006D 0022 0002 ..."),
    TCP_TEXT("TCP texto", "Ej: ka 01 01\\r"),
    TCP_HEX("TCP hexadecimal", "Ej: AA BB CC 01 00 00 01 DD EE FF"),
    UDP_TEXT("UDP texto", "Texto a enviar (admite \\r \\n)"),
    UDP_HEX("UDP hexadecimal", "Ej: 01 02 0A"),
    HTTP("HTTP", "Línea 1: POST /ruta   Líneas siguientes: cuerpo"),
    WOL("Encender por red (Wake-on-LAN)", "Usa la MAC del equipo; dejar vacío"),
    SAMSUNG_TV("Samsung Smart TV (red)", "Tecla. Ej: KEY_VOLUP"),
    SAMSUNG_MDC("Samsung pantalla comercial (MDC)", "comando y datos en hex. Ej: 11 01"),
    LG_WEBOS("LG Smart TV webOS (red)", "button:UP  o  ssap://audio/volumeUp"),
    PJLINK("Proyector PJLink", "Ej: POWR 1"),
    MAXHUB("MAXHUB (red)", "OFF, SCREEN_ON, SCREEN_OFF, VOL+, VOL-, INPUT:2")
}

data class Command(var label: String, var kind: Kind, var data: String)

data class Device(
    var name: String,
    var host: String = "",
    var port: Int = 0,
    var mac: String = "",
    var serial: String = "",   // MAXHUB: número de serie
    var secret: String = "",   // MAXHUB: magic code / PJLink: contraseña / Sony: clave PSK
    var setId: Int = 1,        // Samsung MDC: ID de pantalla
    var token: String = "",    // llave de emparejamiento (se llena sola)
    var cert: String = "",     // huella del certificado del equipo (se llena sola)
    val commands: MutableList<Command> = mutableListOf()
)
