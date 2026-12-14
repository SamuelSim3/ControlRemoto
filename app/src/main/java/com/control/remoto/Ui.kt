package com.control.remoto

import android.app.Activity
import android.app.AlertDialog
import android.text.InputType
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.control.remoto.core.Device

fun Activity.dp(value: Int) = (value * resources.displayMetrics.density).toInt()

fun Activity.column() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

/** Pantalla con scroll. */
fun Activity.screen(content: View) {
    val scroll = ScrollView(this)
    val pad = dp(16)
    content.setPadding(pad, pad, pad, pad)
    scroll.addView(content)
    setContentView(scroll)
}

fun Activity.button(text: String, onClick: () -> Unit) = Button(this).apply {
    this.text = text
    isAllCaps = false
    setOnClickListener { onClick() }
}

fun Activity.field(parent: LinearLayout, label: String, value: String, type: Int = InputType.TYPE_CLASS_TEXT): EditText {
    parent.addView(TextView(this).apply { text = label })
    return EditText(this).also {
        it.inputType = type or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
        it.setText(value)
        parent.addView(it)
    }
}

/** Datos de conexión de un equipo. */
fun Activity.editDevice(device: Device, onSave: () -> Unit) {
    val form = column().apply { setPadding(dp(20), dp(8), dp(20), 0) }
    val name = field(form, "Nombre", device.name)
    val host = field(form, "Dirección IP (no necesaria para IR)", device.host)
    val port = field(form, "Puerto", if (device.port == 0) "" else device.port.toString(), InputType.TYPE_CLASS_NUMBER)
    val mac = field(form, "MAC (para encender por red)", device.mac)
    val setId = field(form, "ID de pantalla (Samsung MDC)", device.setId.toString(), InputType.TYPE_CLASS_NUMBER)
    val serial = field(form, "Número de serie (MAXHUB API)", device.serial)
    val secret = field(
        form, "Magic code (MAXHUB), contraseña (PJLink) o PSK (Sony)", device.secret,
        InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
    )
    AlertDialog.Builder(this)
        .setTitle("Equipo")
        .setView(ScrollView(this).apply { addView(form) })
        .setPositiveButton("Guardar") { _, _ ->
            val newHost = host.text.toString().trim()
            // Si cambia la IP, el emparejamiento anterior ya no vale.
            if (newHost != device.host) { device.token = ""; device.cert = "" }
            device.name = name.text.toString().trim().ifEmpty { "Equipo" }
            device.host = newHost
            device.port = port.text.toString().toIntOrNull()?.coerceIn(0, 65535) ?: 0
            device.mac = mac.text.toString().trim()
            device.setId = setId.text.toString().toIntOrNull()?.coerceIn(0, 254) ?: 1
            device.serial = serial.text.toString().trim()
            device.secret = secret.text.toString()
            onSave()
        }
        .setNeutralButton("Olvidar emparejamiento") { _, _ ->
            device.token = ""
            device.cert = ""
            onSave()
        }
        .setNegativeButton("Cancelar", null)
        .show()
}
