package com.control.remoto.core

/** Señal lista para el emisor: portadora en Hz y tiempos encendido/apagado en microsegundos. */
class IrSignal(val frequency: Int, val pattern: IntArray)

object Ir {
    fun build(kind: Kind, data: String): IrSignal = when (kind) {
        Kind.IR_NEC -> pulses(data, 9000, 4500, samsung = false)
        Kind.IR_SAMSUNG -> pulses(data, 4500, 4500, samsung = true)
        Kind.IR_PRONTO -> pronto(data)
        Kind.IR_SONY -> sony(data)
        else -> throw IllegalArgumentException("No es un comando IR")
    }

    private fun pulses(data: String, mark: Int, space: Int, samsung: Boolean): IrSignal {
        val parts = data.split(",").map { it.trim().removePrefix("0x") }
        require(parts.size == 2) { "Formato: dirección,comando (hex)" }
        val address = parts[0].toInt(16)
        val command = parts[1].toInt(16)
        require(address in 0..0xFFFF && command in 0..0xFF) { "Código fuera de rango" }
        val second = when {
            address > 0xFF -> address shr 8          // NEC extendido
            samsung -> address
            else -> address.inv() and 0xFF
        }
        val bytes = intArrayOf(address and 0xFF, second, command, command.inv() and 0xFF)
        val out = mutableListOf(mark, space)
        for (b in bytes) for (bit in 0..7) {         // bit menos significativo primero
            out += 560
            out += if ((b shr bit) and 1 == 1) 1690 else 560
        }
        out += 560
        return IrSignal(38000, out.toIntArray())
    }

    fun sonyCode(data: String): Pair<Int, Int> {
        val parts = data.split(",").map { it.trim().toInt() }
        require(parts.size == 2 && parts[0] in 0..255 && parts[1] in 0..127) { "Formato: dispositivo,comando (decimal)" }
        return parts[0] to parts[1]
    }

    /** SIRC de 12 bits (dispositivo 1) o 15 bits, repetido 3 veces cada 45 ms. */
    private fun sony(data: String): IrSignal {
        val (device, command) = sonyCode(data)
        val bits = (0 until 7).map { (command shr it) and 1 } +
            (0 until if (device == 1) 5 else 8).map { (device shr it) and 1 }
        val frame = mutableListOf(2400, 600)
        for (bit in bits) {
            frame += if (bit == 1) 1200 else 600
            frame += 600
        }
        frame[frame.lastIndex] += 45000 - frame.sum()
        return IrSignal(40000, (frame + frame + frame).dropLast(1).toIntArray())
    }

    private fun pronto(data: String): IrSignal {
        val w = data.trim().split(Regex("\\s+")).map { it.toInt(16) }
        require(w.size >= 6 && w[0] == 0 && w[1] > 0) { "Código Pronto no válido (debe empezar con 0000)" }
        val frequency = (1_000_000 / (w[1] * 0.241246)).toInt()
        val once = w[2] * 2
        val repeat = w[3] * 2
        require(w.size >= 4 + once + repeat && once + repeat > 0) { "Código Pronto incompleto" }
        val words = if (once > 0) w.subList(4, 4 + once) else w.subList(4, 4 + repeat)
        return IrSignal(frequency, words.map { (it * 1_000_000L / frequency).toInt() }.toIntArray())
    }
}
