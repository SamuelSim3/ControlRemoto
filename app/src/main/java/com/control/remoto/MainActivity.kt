package com.control.remoto

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.os.Bundle
import android.widget.TextView
import com.control.remoto.core.Device
import com.control.remoto.core.Found
import com.control.remoto.core.Scanner
import com.control.remoto.core.Templates
import kotlin.concurrent.thread

class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Store.load(this)
        title = "Mis equipos"
    }

    override fun onResume() {
        super.onResume()
        render()
    }

    private fun render() {
        val list = column()
        if (Store.devices.isEmpty()) list.addView(TextView(this).apply { text = "Agrega tu primer equipo." })
        Store.devices.forEachIndexed { index, device ->
            val detail = if (device.host.isEmpty()) "" else "\n${device.host}"
            list.addView(button(device.name + detail) {
                startActivity(Intent(this, ControlActivity::class.java).putExtra("index", index))
            })
        }
        list.addView(button("Buscar en la red") { search() })
        list.addView(button("+ Agregar equipo") { add() })
        screen(list)
    }

    private fun create(device: Device) = editDevice(device) {
        Store.devices += device
        Store.save()
        render()
    }

    private fun search() {
        val progress = AlertDialog.Builder(this).setMessage("Buscando equipos encendidos…").setCancelable(false).show()
        thread {
            val result = runCatching {
                val local = Scanner.localAddress() ?: error("Conecta el teléfono al Wi-Fi")
                Scanner.scan(local)
            }
            runOnUiThread {
                if (isDestroyed) return@runOnUiThread
                progress.dismiss()
                result.onSuccess { show(it) }.onFailure { message(it.message ?: "No se pudo buscar") }
            }
        }
    }

    private fun show(found: List<Found>) {
        if (found.isEmpty()) return message("No encontré equipos. Revisa que estén encendidos y en la misma red.")
        AlertDialog.Builder(this)
            .setTitle("Equipos encontrados")
            .setItems(found.map { "${it.ip}\n${it.template}" }.toTypedArray()) { _, which ->
                val item = found[which]
                val device = Templates.create(Templates.titles.indexOf(item.template))
                device.host = item.ip
                // En Sony el puerto detectado no es el de control (80).
                if (!item.template.startsWith("Sony")) device.port = item.port
                create(device)
            }
            .setNegativeButton("Cerrar", null)
            .show()
    }

    private fun message(text: String) {
        AlertDialog.Builder(this).setMessage(text).setPositiveButton("Aceptar", null).show()
    }

    private fun add() {
        AlertDialog.Builder(this)
            .setTitle("Tipo de equipo")
            .setItems(Templates.titles.toTypedArray()) { _, which -> create(Templates.create(which)) }
            .show()
    }
}
