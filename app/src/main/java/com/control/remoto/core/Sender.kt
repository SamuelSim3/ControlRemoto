package com.control.remoto.core

import java.io.IOException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URL

/**
 * Envía los comandos de red. Usar siempre desde un mismo hilo de fondo.
 * [changed] avisa que hay que guardar el equipo (token o certificado nuevos).
 */
class Sender(private val changed: () -> Unit) {
    private var samsung: Pair<String, SamsungTv>? = null
    private var lg: Pair<String, LgWebOs>? = null
    private var lastUse = 0L

    /** Respuesta del último comando TCP (texto o hex), vacía si el equipo no contestó. */
    @Volatile var lastReply = ""

    fun send(device: Device, command: Command) {
        if (command.kind != Kind.WOL) require(device.host.isNotBlank()) { "Falta la IP del equipo" }
        // Tras un rato sin uso la TV puede haber cortado la conexión: se abre otra.
        if (System.currentTimeMillis() - lastUse > 30_000) close()
        lastUse = System.currentTimeMillis()
        lastReply = ""
        val data = command.data
        when (command.kind) {
            Kind.TCP_TEXT -> tcp(device, Codec.unescape(data))
            Kind.TCP_HEX -> tcp(device, Codec.hex(data))
            Kind.SAMSUNG_MDC -> tcp(device, Codec.mdc(data, device.setId))
            Kind.UDP_TEXT -> udp(device.host, device.port, Codec.unescape(data))
            Kind.UDP_HEX -> udp(device.host, device.port, Codec.hex(data))
            Kind.WOL -> wake(device)
            Kind.HTTP -> {
                val lines = data.trim().split("\n", limit = 2)
                val first = lines[0].trim().split(" ", limit = 2)
                require(first.size == 2) { "Línea 1: MÉTODO /ruta" }
                val target = if (first[1].startsWith("http")) first[1]
                else "http://${device.host}:${device.port}${first[1]}"
                http(first[0], target, lines.getOrNull(1))
            }
            Kind.PJLINK -> pjlink(device, data)
            Kind.MAXHUB -> maxhub(device, data.trim())
            Kind.SAMSUNG_TV -> retry {
                val key = "${device.host}:${device.port}"
                val tv = samsung?.takeIf { it.first == key }?.second
                    ?: SamsungTv(device, changed).also { samsung?.second?.close(); samsung = key to it }
                tv.key(data.trim())
            }
            Kind.LG_WEBOS -> retry {
                val key = "${device.host}:${device.port}"
                val tv = lg?.takeIf { it.first == key }?.second
                    ?: LgWebOs(device, changed).also { lg?.second?.close(); lg = key to it }
                tv.command(data)
            }
            Kind.SONY_IRCC -> sony(device, data.trim())
            Kind.IR_NEC, Kind.IR_SAMSUNG, Kind.IR_SONY, Kind.IR_PRONTO -> error("Los comandos IR salen por el emisor del teléfono")
        }
    }

    /** Reintenta una vez solo si había una conexión guardada (pudo estar muerta). */
    private fun retry(action: () -> Unit) {
        val reused = samsung != null || lg != null
        try {
            action()
        } catch (e: IOException) {
            close()
            if (!reused) throw e
            action()
        }
    }

    fun close() {
        samsung?.second?.close(); samsung = null
        lg?.second?.close(); lg = null
    }

    private fun connect(device: Device): Socket = Socket().apply {
        connect(InetSocketAddress(device.host, device.port), 4000)
        soTimeout = 4000
    }

    private fun tcp(device: Device, bytes: ByteArray) = connect(device).use {
        it.getOutputStream().write(bytes)
        it.getOutputStream().flush()
        // Muchos equipos descartan el comando si se cierra antes de que respondan.
        it.soTimeout = 1000
        val buffer = ByteArray(64)
        val count = runCatching { it.getInputStream().read(buffer) }.getOrDefault(-1)
        lastReply = if (count > 0) show(buffer, count) else ""
        // MAXHUB contesta "401-" cuando rechaza un comando.
        if (count > 0 && String(buffer, 0, count) == "401-\r") throw IOException("La pantalla rechazó el comando")
    }

    private fun show(buffer: ByteArray, count: Int): String {
        val bytes = buffer.copyOf(count)
        return if (bytes.all { val v = it.toInt() and 0xFF; v in 32..126 || v == 13 || v == 10 })
            String(bytes).replace("\r", "\\r").replace("\n", "\\n")
        else bytes.joinToString(" ") { "%02X".format(it) }
    }

    private fun udp(host: String, port: Int, bytes: ByteArray) = DatagramSocket().use {
        it.broadcast = true
        it.send(DatagramPacket(bytes, bytes.size, InetAddress.getByName(host), port))
    }

    private fun wake(device: Device) {
        val packet = Codec.magicPacket(device.mac)
        udp("255.255.255.255", 9, packet)
        // Difusión de la subred del equipo (supone máscara /24).
        if (device.host.matches(Regex("(\\d{1,3}\\.){3}\\d{1,3}")))
            udp(device.host.substringBeforeLast('.') + ".255", 9, packet)
    }

    private fun pjlink(device: Device, data: String) = connect(device).use { socket ->
        val reader = socket.getInputStream()
        fun line(): String {
            val text = StringBuilder()
            while (true) {
                val c = reader.read()
                if (c < 0 || c == '\r'.code) return text.toString()
                text.append(c.toChar())
            }
        }
        val hello = line().split(" ")
        require(hello.size >= 2 && hello[0] == "PJLINK") { "El equipo no responde como PJLink" }
        val prefix = if (hello[1] == "1") Codec.md5(hello[2] + device.secret) else ""
        socket.getOutputStream().write("$prefix%1${data.trim()}\r".toByteArray())
        val reply = line()
        if (reply.contains("ERRA")) throw IOException("Contraseña PJLink incorrecta")
        if (reply.contains("=ERR")) throw IOException("El proyector respondió $reply")
    }

    private fun http(method: String, url: String, body: String?, headers: Map<String, String> = emptyMap()): String {
        val connection = URL(url).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method.uppercase()
            connection.connectTimeout = 4000
            connection.readTimeout = 4000
            headers.forEach { (k, v) -> connection.setRequestProperty(k, v) }
            if (body != null) {
                connection.doOutput = true
                if (body.trimStart().startsWith("{")) connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(body.toByteArray()) }
            }
            val code = connection.responseCode
            if (code !in 200..299) throw IOException("El equipo respondió HTTP $code")
            return connection.inputStream.bufferedReader().readText()
        } finally {
            connection.disconnect()
        }
    }

    /** IRCC-IP. Las Bravia antiguas no suelen pedir clave; las nuevas usan PSK. */
    private fun sony(device: Device, data: String) {
        val code = if (',' !in data) data else {
            val (dev, command) = Ir.sonyCode(data)
            val bytes = byteArrayOf(0, 0, 0, if (dev == 1) 1 else 2, 0, 0, 0, dev.toByte(), 0, 0, 0, command.toByte(), 3)
            java.util.Base64.getEncoder().encodeToString(bytes)
        }
        require(code.matches(Regex("[A-Za-z0-9+/=]+"))) { "Código IRCC no válido" }
        val body = "<?xml version=\"1.0\"?><s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" " +
            "s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\"><s:Body>" +
            "<u:X_SendIRCC xmlns:u=\"urn:schemas-sony-com:service:IRCC:1\"><IRCCCode>$code</IRCCCode>" +
            "</u:X_SendIRCC></s:Body></s:Envelope>"
        val headers = mutableMapOf(
            "Content-Type" to "text/xml; charset=UTF-8",
            "SOAPAction" to "\"urn:schemas-sony-com:service:IRCC:1#X_SendIRCC\""
        )
        if (device.secret.isNotEmpty()) headers["X-Auth-PSK"] = device.secret
        http("POST", "http://${device.host}:${device.port}/sony/IRCC", body, headers)
    }

    /** API HTTP de pantallas MAXHUB (puerto 10090). Requiere serie y magic code. */
    private fun maxhub(device: Device, data: String) {
        if (data == "ON") return wake(device)
        require(device.serial.isNotBlank() && device.secret.isNotBlank()) { "Faltan el número de serie y el magic code" }
        fun call(method: String, path: String, body: String? = null): String {
            val ts = (System.currentTimeMillis() / 1000).toString()
            val token = Codec.md5(device.serial + ts + device.secret)
            var url = "http://${device.host}:${device.port}$path"
            if (method == "GET") url += "?token=$token&ts=$ts"
            return http(method, url, body, mapOf("token" to token, "ts" to ts))
        }
        when {
            data == "OFF" -> call("POST", "/shutdown")
            data == "SCREEN_ON" -> call("POST", "/screen", """{"state":true}""")
            data == "SCREEN_OFF" -> call("POST", "/screen", """{"state":false}""")
            data == "VOL+" || data == "VOL-" -> {
                val now = Regex("\"volume\"\\s*:\\s*([0-9.]+)").find(call("GET", "/volume"))
                    ?.groupValues?.get(1)?.toDouble() ?: throw IOException("No se pudo leer el volumen")
                val next = (now + if (data == "VOL+") 0.05 else -0.05).coerceIn(0.0, 1.0)
                call("POST", "/volume", """{"volume":${"%.2f".format(java.util.Locale.US, next)}}""")
            }
            data.startsWith("INPUT:") -> call("POST", "/input", """{"input_id":${data.substringAfter(':').toInt()}}""")
            else -> throw IllegalArgumentException("Comando MAXHUB desconocido: $data")
        }
    }
}
