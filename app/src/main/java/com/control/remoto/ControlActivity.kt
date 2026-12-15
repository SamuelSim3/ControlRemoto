package com.control.remoto

import android.app.Activity
import android.app.AlertDialog
import android.os.Bundle
import android.text.InputType
import android.view.HapticFeedbackConstants
import android.view.View
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.GridLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import com.control.remoto.core.Command
import com.control.remoto.core.Device
import com.control.remoto.core.Kind
import com.control.remoto.core.Scanner
import kotlin.concurrent.thread

/** El control de un equipo: toque envía, toque largo edita. */
class ControlActivity : Activity() {
    private lateinit var device: Device

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Store.load(this)
        device = Store.devices.getOrNull(intent.getIntExtra("index", -1)) ?: return finish()
        render()
    }

    private fun render() {
        title = device.name
        val root = column()
        val grid = GridLayout(this).apply { columnCount = 3 }
        device.commands.forEach { command ->
            val key = button(command.label) {}
            key.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                Store.send(device, command)
            }
            key.setOnLongClickListener { edit(command); true }
            grid.addView(key, GridLayout.LayoutParams().apply {
                width = 0
                height = dp(64)
                columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f)
            })
        }
        root.addView(grid, LinearLayout.LayoutParams(-1, -2))
        root.addView(TextView(this).apply { text = "Mantén presionado un botón para editarlo." })
        root.addView(button("+ Agregar botón") { edit(null) })
        root.addView(button("Datos del equipo") { editDevice(device) { Store.save(); render() } })
        root.addView(button("Probar conexión") { diagnose() })
        root.addView(button("Eliminar equipo") { confirmDelete() })
        screen(root)
    }

    /** Muestra qué puertos responden en la IP del equipo. */
    private fun diagnose() {
        if (device.host.isBlank()) {
            Toast.makeText(this, "Falta la IP del equipo", Toast.LENGTH_LONG).show()
            return
        }
        val progress = AlertDialog.Builder(this).setMessage("Probando ${device.host}…").setCancelable(false).show()
        thread {
            val open = Scanner.openPorts(device.host)
            runOnUiThread {
                if (isDestroyed) return@runOnUiThread
                progress.dismiss()
                val text = if (open.isEmpty())
                    "No respondió ningún puerto común en ${device.host}. Revisa que el equipo esté encendido, " +
                        "que la IP sea la correcta y que el teléfono esté en la misma red Wi-Fi."
                else "Puertos abiertos en ${device.host}:\n\n" + open.joinToString("\n") { "${it.first}  ${it.second}" } +
                    (if (device.port > 0 && open.none { it.first == device.port })
                        "\n\nEl puerto configurado (${device.port}) NO responde. Edita el equipo o crea uno nuevo con el puerto que corresponda a tu pantalla."
                    else if (device.port > 0) "\n\nEl puerto configurado (${device.port}) sí responde." else "")
                AlertDialog.Builder(this).setTitle("Resultado").setMessage(text).setPositiveButton("Aceptar", null).show()
            }
        }
    }

    private fun confirmDelete() {
        AlertDialog.Builder(this)
            .setMessage("¿Eliminar ${device.name} y sus botones?")
            .setPositiveButton("Eliminar") { _, _ ->
                Store.devices.remove(device)
                Store.save()
                finish()
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun edit(existing: Command?) {
        val form = column().apply { setPadding(dp(20), dp(8), dp(20), 0) }
        val label = field(form, "Texto del botón", existing?.label ?: "")
        val kinds = Kind.values()
        form.addView(TextView(this).apply { text = "Tipo de comando" })
        val spinner = Spinner(this)
        spinner.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, kinds.map { it.title })
        form.addView(spinner)
        val data = field(
            form, "Comando", existing?.data ?: "",
            InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
        )
        spinner.setSelection((existing?.kind ?: device.commands.lastOrNull()?.kind ?: Kind.IR_NEC).ordinal)
        spinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                data.hint = kinds[position].hint
            }

            override fun onNothingSelected(parent: AdapterView<*>?) = Unit
        }

        fun current() = Command(
            label.text.toString().trim().ifEmpty { "Botón" },
            kinds[spinner.selectedItemPosition],
            data.text.toString()
        )

        val builder = AlertDialog.Builder(this)
            .setTitle(if (existing == null) "Nuevo botón" else "Editar botón")
            .setView(ScrollView(this).apply { addView(form) })
            .setPositiveButton("Guardar") { _, _ ->
                val command = current()
                if (existing == null) device.commands += command
                else {
                    existing.label = command.label
                    existing.kind = command.kind
                    existing.data = command.data
                }
                Store.save()
                render()
            }
            .setNeutralButton("Probar", null)
        if (existing == null) builder.setNegativeButton("Cancelar", null)
        else builder.setNegativeButton("Borrar") { _, _ ->
            device.commands.removeAll { it === existing }
            Store.save()
            render()
        }
        val dialog = builder.show()
        // "Probar" envía sin cerrar el editor.
        dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener { Store.send(device, current()) }
    }
}
