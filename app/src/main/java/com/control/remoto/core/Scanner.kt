package com.control.remoto.core

import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.Socket
import java.net.URL
import java.util.concurrent.Callable
import java.util.concurrent.Executors

/** Equipo encontrado; [template] es el título de la plantilla sugerida. */
data class Found(val ip: String, val port: Int, val template: String)

/** Recorre la red local (/24) probando los puertos de cada tipo de equipo. */
object Scanner {
    // El orden importa: el primer puerto abierto decide el tipo.
    private val ports = listOf(
        8002 to "Samsung TV (red)", 8001 to "Samsung TV (red)",
        1515 to "Samsung pantalla comercial (MDC)",
        3001 to "LG TV webOS (red)", 3000 to "LG TV webOS (red)",
        9761 to "LG pantalla comercial (red)",
        4664 to "MAXHUB serie CMA (por confirmar)", 10090 to "MAXHUB (red, API HTTP)",
        4352 to "Proyector PJLink",
        20060 to "Sony Bravia (red)", 52323 to "Sony Bravia (red)"
    )

    /** IP del teléfono en la red local, o null si no está conectado. */
    fun localAddress(): String? = NetworkInterface.getNetworkInterfaces().toList()
        .filter { it.isUp && !it.isLoopback }
        .sortedByDescending { it.name.startsWith("wlan") || it.name.startsWith("eth") }
        .flatMap { it.inetAddresses.toList() }
        .firstOrNull { it is Inet4Address && it.isSiteLocalAddress }
        ?.hostAddress

    /** Tarda unos segundos; llamar desde un hilo de fondo. */
    fun scan(local: String): List<Found> {
        val prefix = local.substringBeforeLast('.')
        return probe((1..254).map { "$prefix.$it" }.filter { it != local })
    }

    fun probe(hosts: List<String>): List<Found> {
        val pool = Executors.newFixedThreadPool(48)
        try {
            return pool.invokeAll(hosts.map { ip -> Callable { check(ip) } }).mapNotNull { it.get() }
        } finally {
            pool.shutdown()
        }
    }

    private fun check(ip: String): Found? {
        for ((port, template) in ports) if (open(ip, port)) return Found(ip, port, template)
        // Algunas Sony solo muestran el puerto 80.
        if (open(ip, 80) && isSony(ip)) return Found(ip, 80, "Sony Bravia (red)")
        return null
    }

    private val known = listOf(
        22 to "SSH", 23 to "Telnet", 80 to "HTTP (página web)", 135 to "Windows (RPC)", 443 to "HTTPS",
        445 to "Windows (archivos compartidos)", 1515 to "Samsung MDC", 3000 to "LG webOS",
        3001 to "LG webOS (seguro)", 3389 to "Escritorio remoto de Windows", 4352 to "PJLink",
        4664 to "MAXHUB serie CMA", 5555 to "Android (ADB)", 5900 to "VNC", 8001 to "Samsung TV",
        8002 to "Samsung TV (seguro)", 8080 to "HTTP alterno", 9761 to "LG comercial",
        10090 to "MAXHUB API HTTP", 20060 to "Sony Bravia", 52323 to "Sony Bravia"
    )

    /** Puertos abiertos de un equipo, con su significado más probable. */
    fun openPorts(ip: String): List<Pair<Int, String>> {
        val pool = Executors.newFixedThreadPool(16)
        try {
            return pool.invokeAll(known.map { (port, name) ->
                Callable { if (open(ip, port, 800)) port to name else null }
            }).mapNotNull { it.get() }
        } finally {
            pool.shutdown()
        }
    }

    private fun open(ip: String, port: Int, timeout: Int = 300) = runCatching {
        Socket().use { it.connect(InetSocketAddress(ip, port), timeout) }
    }.isSuccess

    private fun isSony(ip: String) = runCatching {
        val connection = URL("http://$ip/sony/system").openConnection() as HttpURLConnection
        connection.connectTimeout = 800
        connection.readTimeout = 800
        connection.doOutput = true
        connection.outputStream.use {
            it.write("""{"method":"getInterfaceInformation","id":1,"params":[],"version":"1.0"}""".toByteArray())
        }
        val reply = connection.inputStream.bufferedReader().readText()
        reply.contains("BRAVIA", true) || reply.contains("productName")
    }.getOrDefault(false)
}
