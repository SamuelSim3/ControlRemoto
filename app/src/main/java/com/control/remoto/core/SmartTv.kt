package com.control.remoto.core

import java.io.IOException
import java.net.URLEncoder
import java.util.Base64

private fun field(json: String, name: String): String? =
    Regex("\"" + Regex.escape(name) + "\"\\s*:\\s*\"?([^\",}]+)").find(json)?.groupValues?.get(1)
        ?.replace("\\/", "/")

/** Samsung Smart TV (Tizen): puerto 8002 (seguro) u 8001. */
class SamsungTv(private val device: Device, private val changed: () -> Unit) {
    private val socket: WebSocket

    init {
        val scheme = if (device.port == 8001) "ws" else "wss"
        val name = Base64.getEncoder().encodeToString("Control Remoto".toByteArray())
        var url = "$scheme://${device.host}:${device.port}/api/v2/channels/samsung.remote.control?name=" +
            URLEncoder.encode(name, "UTF-8")
        if (device.token.isNotEmpty()) url += "&token=" + URLEncoder.encode(device.token, "UTF-8")
        socket = WebSocket(url, device.cert) { device.cert = it; changed() }
        // La primera vez la TV pide permiso en pantalla: esperamos 30 s.
        val hello = socket.receive(30_000)
        if (!hello.contains("ms.channel.connect")) {
            socket.close()
            throw IOException("La TV no autorizó la conexión. Acéptala en la pantalla.")
        }
        field(hello, "token")?.let { device.token = it; changed() }
    }

    fun key(key: String) {
        require(key.matches(Regex("KEY_[A-Z0-9_]+"))) { "Tecla no válida: $key" }
        socket.send(
            """{"method":"ms.remote.control","params":{"Cmd":"Click","DataOfCmd":"$key","Option":"false","TypeOfRemote":"SendRemoteKey"}}"""
        )
    }

    fun close() = socket.close()
}

/** LG webOS: puerto 3001 (seguro) o 3000 en modelos antiguos. */
class LgWebOs(private val device: Device, private val changed: () -> Unit) {
    private val socket: WebSocket
    private var pointer: WebSocket? = null
    private var counter = 0

    init {
        val scheme = if (device.port == 3000) "ws" else "wss"
        socket = WebSocket("$scheme://${device.host}:${device.port}/", device.cert) { device.cert = it; changed() }
        // Manifiesto sin firma: el firmware reciente rechaza el firmado.
        val permissions = listOf(
            "CONTROL_POWER", "CONTROL_AUDIO", "CONTROL_INPUT_TV", "CONTROL_INPUT_TEXT",
            "CONTROL_MOUSE_AND_KEYBOARD", "CONTROL_INPUT_MEDIA_PLAYBACK", "CONTROL_DISPLAY",
            "LAUNCH", "READ_TV_CHANNEL_LIST", "READ_INPUT_DEVICE_LIST"
        ).joinToString(",") { "\"$it\"" }
        val key = if (device.token.isEmpty()) "" else "\"client-key\":\"${device.token}\","
        socket.send(
            """{"type":"register","id":"reg","payload":{$key"forcePairing":false,"pairingType":"PROMPT","manifest":{"manifestVersion":1,"appVersion":"1.0","permissions":[$permissions]}}}"""
        )
        while (true) {
            val reply = socket.receive(30_000)
            if (reply.contains("\"registered\"")) {
                field(reply, "client-key")?.let { device.token = it; changed() }
                break
            }
            if (field(reply, "type") == "error") {
                socket.close()
                throw IOException("La TV rechazó el emparejamiento: ${field(reply, "error")}")
            }
        }
    }

    private fun request(uri: String, payload: String = "{}"): String {
        val id = "req${++counter}"
        socket.send("""{"type":"request","id":"$id","uri":"$uri","payload":$payload}""")
        while (true) {
            val reply = socket.receive()
            if (field(reply, "id") != id) continue
            if (field(reply, "type") == "error") throw IOException("LG: ${field(reply, "error")}")
            return reply
        }
    }

    /** "button:UP" o "ssap://servicio/metodo {json opcional}". */
    fun command(data: String) {
        if (data.startsWith("button:")) {
            val name = data.removePrefix("button:").trim()
            require(name.matches(Regex("[A-Z0-9_]+"))) { "Botón no válido: $name" }
            val channel = pointer ?: run {
                val reply = request("ssap://com.webos.service.networkinput/getPointerInputSocket")
                val path = field(reply, "socketPath") ?: throw IOException("La TV no entregó el canal de botones")
                WebSocket(path, device.cert) {}.also { pointer = it }
            }
            channel.send("type:button\nname:$name\n\n")
        } else {
            val parts = data.trim().split(" ", limit = 2)
            require(parts[0].startsWith("ssap://")) { "Usa button:NOMBRE o ssap://..." }
            request(parts[0], parts.getOrElse(1) { "{}" })
        }
    }

    fun close() { pointer?.close(); socket.close() }
}
