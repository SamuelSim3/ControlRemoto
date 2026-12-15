package com.control.remoto

import android.content.Context
import android.hardware.ConsumerIrManager
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import com.control.remoto.core.*
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

/** Equipos guardados en el teléfono y envío de comandos. */
object Store {
    val devices = mutableListOf<Device>()
    private lateinit var app: Context
    private val main = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor()
    private val sender = Sender { main.post { save() } }

    private fun prefs() = app.getSharedPreferences("equipos", Context.MODE_PRIVATE)

    fun load(context: Context) {
        if (::app.isInitialized) return
        app = context.applicationContext
        val array = JSONArray(prefs().getString("devices", "[]"))
        for (i in 0 until array.length()) {
            val o = array.getJSONObject(i)
            val device = Device(
                o.getString("name"), o.optString("host"), o.optInt("port"), o.optString("mac"),
                o.optString("serial"), o.optString("secret"), o.optInt("setId", 1),
                o.optString("token"), o.optString("cert")
            )
            val commands = o.getJSONArray("commands")
            for (j in 0 until commands.length()) {
                val c = commands.getJSONObject(j)
                val kind = Kind.values().firstOrNull { it.name == c.getString("kind") } ?: continue
                device.commands += Command(c.getString("label"), kind, c.getString("data"))
            }
            devices += device
        }
    }

    fun save() {
        val array = JSONArray()
        for (d in devices) {
            val commands = JSONArray()
            for (c in d.commands) commands.put(
                JSONObject().put("label", c.label).put("kind", c.kind.name).put("data", c.data)
            )
            array.put(
                JSONObject().put("name", d.name).put("host", d.host).put("port", d.port).put("mac", d.mac)
                    .put("serial", d.serial).put("secret", d.secret).put("setId", d.setId)
                    .put("token", d.token).put("cert", d.cert).put("commands", commands)
            )
        }
        prefs().edit().putString("devices", array.toString()).apply()
    }

    fun send(device: Device, command: Command) {
        val isIr = command.kind.name.startsWith("IR_")
        worker.execute {
            try {
                if (isIr) {
                    val ir = app.getSystemService(Context.CONSUMER_IR_SERVICE) as? ConsumerIrManager
                    check(ir != null && ir.hasIrEmitter()) { "Este teléfono no tiene emisor IR" }
                    val signal = Ir.build(command.kind, command.data)
                    ir.transmit(signal.frequency, signal.pattern)
                } else {
                    sender.send(device, command)
                    if (command.kind in listOf(Kind.TCP_TEXT, Kind.TCP_HEX, Kind.SAMSUNG_MDC)) {
                        val reply = sender.lastReply
                        val text = if (reply.isEmpty()) "Enviado. El equipo no respondió." else "Respuesta: $reply"
                        main.post { Toast.makeText(app, text, Toast.LENGTH_LONG).show() }
                    }
                }
            } catch (e: Exception) {
                val text = when (e) {
                    is java.net.SocketTimeoutException, is java.net.ConnectException, is java.net.NoRouteToHostException ->
                        "Sin respuesta de ${device.host}:${device.port}. Revisa que esté encendido y la IP y el puerto " +
                            "(Probar conexión en la pantalla del equipo)."
                    else -> e.message ?: "No se pudo enviar"
                }
                main.post { Toast.makeText(app, text, Toast.LENGTH_LONG).show() }
            }
        }
    }
}
