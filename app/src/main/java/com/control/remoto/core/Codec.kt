package com.control.remoto.core

import java.security.MessageDigest

object Codec {
    fun hex(text: String): ByteArray {
        val clean = text.replace("0x", "", true).replace(Regex("[\\s,:-]"), "")
        require(clean.isNotEmpty() && clean.length % 2 == 0 && clean.all { Character.digit(it, 16) >= 0 }) {
            "Hexadecimal no válido: $text"
        }
        return ByteArray(clean.length / 2) { clean.substring(it * 2, it * 2 + 2).toInt(16).toByte() }
    }

    fun unescape(text: String): ByteArray =
        text.replace("\\r", "\r").replace("\\n", "\n").toByteArray(Charsets.UTF_8)

    fun md5(text: String): String =
        MessageDigest.getInstance("MD5").digest(text.toByteArray()).joinToString("") { "%02x".format(it) }

    /** Trama MDC: AA cmd id largo datos checksum. */
    fun mdc(data: String, id: Int): ByteArray {
        val bytes = hex(data)
        val body = byteArrayOf(bytes[0], id.toByte(), (bytes.size - 1).toByte()) + bytes.copyOfRange(1, bytes.size)
        val sum = body.sumOf { it.toInt() and 0xFF }
        return byteArrayOf(0xAA.toByte()) + body + sum.toByte()
    }

    fun magicPacket(mac: String): ByteArray {
        val address = hex(mac)
        require(address.size == 6) { "La MAC debe tener 6 bytes" }
        var packet = ByteArray(6) { 0xFF.toByte() }
        repeat(16) { packet += address }
        return packet
    }
}
