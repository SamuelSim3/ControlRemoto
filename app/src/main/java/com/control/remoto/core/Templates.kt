package com.control.remoto.core

/** Equipos preconfigurados. Todo lo que generan se puede editar en la app. */
object Templates {
    private class Template(val title: String, val port: Int, val build: () -> List<Command>)

    private fun list(kind: Kind, vararg items: Pair<String, String>) = items.map { Command(it.first, kind, it.second) }

    private val power = Command("Encender (red)", Kind.WOL, "")

    private fun sony(kind: Kind, first: Pair<String, String>) = list(
        kind, first, "Fuente" to "1,37", "Silencio" to "1,20",
        "Vol +" to "1,18", "Arriba" to "1,116", "Canal +" to "1,16",
        "Izquierda" to "1,52", "OK" to "1,101", "Derecha" to "1,51",
        "Vol -" to "1,19", "Abajo" to "1,117", "Canal -" to "1,17",
        "Regresar" to "151,35", "Inicio" to "1,96", "HDMI 1" to "26,90", "HDMI 2" to "26,91"
    )

    private val all = listOf(
        Template("Samsung TV (red)", 8002) {
            listOf(power) + list(
                Kind.SAMSUNG_TV, "Apagar" to "KEY_POWER", "Fuente" to "KEY_SOURCE",
                "Vol +" to "KEY_VOLUP", "Arriba" to "KEY_UP", "Canal +" to "KEY_CHUP",
                "Izquierda" to "KEY_LEFT", "OK" to "KEY_ENTER", "Derecha" to "KEY_RIGHT",
                "Vol -" to "KEY_VOLDOWN", "Abajo" to "KEY_DOWN", "Canal -" to "KEY_CHDOWN",
                "Regresar" to "KEY_RETURN", "Inicio" to "KEY_HOME", "Menú" to "KEY_MENU", "Silencio" to "KEY_MUTE"
            )
        },
        Template("Samsung TV (IR)", 0) {
            list(
                Kind.IR_SAMSUNG, "Apagar/Encender" to "07,02", "Fuente" to "07,01", "Silencio" to "07,0F",
                "Vol +" to "07,07", "Arriba" to "07,60", "Canal +" to "07,12", "Izquierda" to "07,65",
                "OK" to "07,68", "Derecha" to "07,62", "Vol -" to "07,0B", "Abajo" to "07,61",
                "Canal -" to "07,10", "Regresar" to "07,58", "Inicio" to "07,79", "Menú" to "07,1A"
            )
        },
        Template("Samsung pantalla comercial (MDC)", 1515) {
            list(
                Kind.SAMSUNG_MDC, "Encender" to "11 01", "Apagar" to "11 00", "Silencio" to "13 01",
                "Vol +" to "B0 07", "Arriba" to "B0 60", "HDMI 1" to "14 21",
                "Izquierda" to "B0 65", "OK" to "B0 68", "Derecha" to "B0 62",
                "Vol -" to "B0 0B", "Abajo" to "B0 61", "HDMI 2" to "14 23",
                "Menú" to "B0 1A", "Sonido" to "13 00"
            )
        },
        Template("LG TV webOS (red)", 3001) {
            listOf(power) + list(
                Kind.LG_WEBOS, "Apagar" to "ssap://system/turnOff", "Silencio" to "button:MUTE",
                "Vol +" to "ssap://audio/volumeUp", "Arriba" to "button:UP",
                "HDMI 1" to """ssap://tv/switchInput {"inputId":"HDMI_1"}""",
                "Izquierda" to "button:LEFT", "OK" to "button:ENTER", "Derecha" to "button:RIGHT",
                "Vol -" to "ssap://audio/volumeDown", "Abajo" to "button:DOWN",
                "HDMI 2" to """ssap://tv/switchInput {"inputId":"HDMI_2"}""",
                "Regresar" to "button:BACK", "Inicio" to "button:HOME", "Menú" to "button:MENU"
            )
        },
        Template("LG TV (IR)", 0) {
            list(
                Kind.IR_NEC, "Apagar/Encender" to "04,08", "Fuente" to "04,0B", "Silencio" to "04,09",
                "Vol +" to "04,02", "Arriba" to "04,40", "Canal +" to "04,00", "Izquierda" to "04,07",
                "OK" to "04,44", "Derecha" to "04,06", "Vol -" to "04,03", "Abajo" to "04,41",
                "Canal -" to "04,01", "Regresar" to "04,28", "Inicio" to "04,7C", "Menú" to "04,43"
            )
        },
        Template("LG pantalla comercial (red)", 9761) {
            list(
                Kind.TCP_TEXT, "Encender" to "ka 01 01\\r", "Apagar" to "ka 01 00\\r", "Silencio" to "ke 01 00\\r",
                "Vol +" to "mc 01 02\\r", "Arriba" to "mc 01 40\\r", "HDMI 1" to "xb 01 90\\r",
                "Izquierda" to "mc 01 07\\r", "OK" to "mc 01 44\\r", "Derecha" to "mc 01 06\\r",
                "Vol -" to "mc 01 03\\r", "Abajo" to "mc 01 41\\r", "HDMI 2" to "xb 01 91\\r",
                "Menú" to "mc 01 43\\r", "Sonido" to "ke 01 01\\r"
            )
        },
        Template("MAXHUB (red, API HTTP)", 10090) {
            list(
                Kind.MAXHUB, "Encender" to "ON", "Apagar" to "OFF", "Pantalla sí" to "SCREEN_ON",
                "Pantalla no" to "SCREEN_OFF", "Vol +" to "VOL+", "Vol -" to "VOL-",
                "HDMI 1" to "INPUT:2", "HDMI 2" to "INPUT:3", "Inicio" to "INPUT:0"
            )
        },
        Template("MAXHUB (RS-232 con convertidor IP)", 4999) {
            list(
                Kind.TCP_HEX, "Encender" to "AA BB CC 01 00 00 01 DD EE FF",
                "Apagar" to "AA BB CC 01 01 00 02 DD EE FF", "Silencio" to "AA BB CC 03 01 00 04 DD EE FF",
                "Sonido" to "AA BB CC 03 01 01 05 DD EE FF", "HDMI 1" to "AA BB CC 02 06 00 08 DD EE FF",
                "HDMI 2" to "AA BB CC 02 07 00 09 DD EE FF", "PC" to "AA BB CC 02 08 00 0A DD EE FF",
                "Android" to "AA BB CC 02 0A 00 0C DD EE FF"
            )
        },
        // Tramas del protocolo publicado para IFP V6; la serie CMA usa el mismo puerto (4664).
        Template("MAXHUB serie CMA (por confirmar)", 4664) {
            fun frame(cmd: Char, value: String) =
                ":01S$cmd$value\r".map { "%02X".format(it.code) }.joinToString(" ")
            list(
                Kind.TCP_HEX, "Encender" to frame('0', "003"), "Apagar" to frame('0', "002"),
                "Silencio" to frame('9', "001"), "Pantalla sí" to frame('0', "001"),
                "Pantalla no" to frame('0', "000"), "Sonido" to frame('9', "000"),
                "Vol 20" to frame('8', "020"), "Vol 40" to frame('8', "040"), "Vol 60" to frame('8', "060"),
                "HDMI 1" to frame(':', "001")
            )
        },
        Template("Sony Bravia (red)", 80) { listOf(power) + sony(Kind.SONY_IRCC, "Apagar" to "1,47") },
        Template("Sony Bravia (IR)", 0) { sony(Kind.IR_SONY, "Apagar/Encender" to "1,21") },
        Template("Proyector PJLink", 4352) {
            list(
                Kind.PJLINK, "Encender" to "POWR 1", "Apagar" to "POWR 0", "Entrada digital 1" to "INPT 31",
                "Entrada digital 2" to "INPT 32", "Ocultar imagen" to "AVMT 31", "Mostrar imagen" to "AVMT 30"
            )
        },
        Template("Otro equipo (vacío)", 0) { emptyList() }
    )

    val titles: List<String> get() = all.map { it.title }

    fun create(index: Int): Device = all[index].let {
        Device(name = it.title, port = it.port, commands = it.build().map { c -> c.copy() }.toMutableList())
    }
}
