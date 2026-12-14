package com.control.remoto.core

import java.io.DataInputStream
import java.io.IOException
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URI
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.X509TrustManager
import java.util.Base64

/**
 * Cliente WebSocket mínimo (mensajes de texto).
 * Las TV usan certificados propios: se guarda la huella en la primera conexión
 * y después solo se acepta ese mismo certificado.
 */
class WebSocket(url: String, pinned: String, onPin: (String) -> Unit) {
    private val socket: Socket
    private val input: DataInputStream
    private val output: OutputStream
    private val random = SecureRandom()

    init {
        val uri = URI(url)
        val plain = Socket()
        plain.connect(InetSocketAddress(uri.host, uri.port), 4000)
        plain.soTimeout = 8000
        socket = if (uri.scheme == "wss") secure(plain, uri, pinned, onPin) else plain
        input = DataInputStream(socket.getInputStream().buffered())
        output = socket.getOutputStream()

        val key = Base64.getEncoder().encodeToString(ByteArray(16).also(random::nextBytes))
        val path = (uri.rawPath.ifEmpty { "/" }) + (uri.rawQuery?.let { "?$it" } ?: "")
        output.write(
            ("GET $path HTTP/1.1\r\nHost: ${uri.host}:${uri.port}\r\nUpgrade: websocket\r\n" +
                "Connection: Upgrade\r\nSec-WebSocket-Key: $key\r\nSec-WebSocket-Version: 13\r\n\r\n").toByteArray()
        )
        output.flush()
        val status = line()
        if (!status.contains(" 101")) throw IOException("El equipo rechazó la conexión: $status")
        while (line().isNotEmpty()) Unit
    }

    private fun secure(plain: Socket, uri: URI, pinned: String, onPin: (String) -> Unit): SSLSocket {
        val trust = object : X509TrustManager {
            override fun checkClientTrusted(chain: Array<X509Certificate>, type: String) = Unit
            override fun getAcceptedIssuers(): Array<X509Certificate> = arrayOf()
            override fun checkServerTrusted(chain: Array<X509Certificate>, type: String) {
                val print = MessageDigest.getInstance("SHA-256").digest(chain[0].encoded)
                    .joinToString("") { "%02x".format(it) }
                if (pinned.isEmpty()) onPin(print)
                else if (pinned != print) throw CertificateException("El certificado del equipo cambió")
            }
        }
        val context = SSLContext.getInstance("TLS").apply { init(null, arrayOf(trust), random) }
        val tls = context.socketFactory.createSocket(plain, uri.host, uri.port, true) as SSLSocket
        tls.startHandshake()
        return tls
    }

    private fun line(): String {
        val text = StringBuilder()
        while (true) {
            val c = input.read()
            if (c < 0) throw IOException("Conexión cerrada")
            if (c == '\n'.code) return text.toString().trimEnd('\r')
            text.append(c.toChar())
        }
    }

    fun send(text: String) = frame(1, text.toByteArray())

    private fun frame(opcode: Int, payload: ByteArray) {
        val mask = ByteArray(4).also(random::nextBytes)
        val header = mutableListOf((0x80 or opcode).toByte())
        if (payload.size < 126) header += (0x80 or payload.size).toByte()
        else {
            require(payload.size <= 0xFFFF) { "Mensaje demasiado grande" }
            header += (0x80 or 126).toByte()
            header += (payload.size shr 8).toByte()
            header += payload.size.toByte()
        }
        val masked = ByteArray(payload.size) { (payload[it].toInt() xor mask[it % 4].toInt()).toByte() }
        output.write(header.toByteArray() + mask + masked)
        output.flush()
    }

    fun receive(timeoutMs: Int = 8000): String {
        socket.soTimeout = timeoutMs
        var message = ByteArray(0)
        while (true) {
            val first = input.readUnsignedByte()
            val second = input.readUnsignedByte()
            var length = (second and 0x7F).toLong()
            if (length == 126L) length = input.readUnsignedShort().toLong()
            else if (length == 127L) length = input.readLong()
            if (length < 0 || length + message.size > 1_000_000) throw IOException("Respuesta demasiado grande")
            val payload = ByteArray(length.toInt()).also { input.readFully(it) }
            when (first and 0x0F) {
                8 -> throw IOException("El equipo cerró la conexión")
                9 -> frame(10, payload)
                0, 1, 2 -> {
                    message += payload
                    if (first and 0x80 != 0) return String(message, Charsets.UTF_8)
                }
            }
        }
    }

    fun close() = runCatching { socket.close() }
}
