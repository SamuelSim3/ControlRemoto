import net from 'node:net';
import dgram from 'node:dgram';
import http from 'node:http';
import https from 'node:https';
import { Command, Device, Kind } from '../core/model';
import { hex, unescape, md5, mdc, magicPacket } from '../core/codec';
import { sonyCode } from '../core/ir';
import { MinimalWebSocket } from './wsClient';

function extractField(json: string, name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`"${escaped}"\\s*:\\s*"?([^",}]+)`);
  const match = re.exec(json);
  return match ? match[1].replace(/\\\//g, '/') : null;
}

class SamsungTvSession {
  private socket: MinimalWebSocket;

  private constructor(socket: MinimalWebSocket) {
    this.socket = socket;
  }

  static async connect(device: Device, onChanged: () => void): Promise<SamsungTvSession> {
    const scheme = device.port === 8001 ? 'ws' : 'wss';
    const encodedName = Buffer.from('Control Remoto', 'utf8').toString('base64');
    let url = `${scheme}://${device.host}:${device.port}/api/v2/channels/samsung.remote.control?name=${encodeURIComponent(encodedName)}`;
    if (device.token) {
      url += `&token=${encodeURIComponent(device.token)}`;
    }
    const socket = await MinimalWebSocket.connect(url, device.cert, (cert) => {
      device.cert = cert;
      onChanged();
    });
    const hello = await socket.receive(30_000);
    if (!hello.includes('ms.channel.connect')) {
      socket.close();
      throw new Error('La TV no autorizó la conexión. Acéptala en la pantalla.');
    }
    const newToken = extractField(hello, 'token');
    if (newToken) {
      device.token = newToken;
      onChanged();
    }
    return new SamsungTvSession(socket);
  }

  key(key: string): void {
    if (!/^KEY_[A-Z0-9_]+$/.test(key)) {
      throw new Error(`Tecla no válida: ${key}`);
    }
    this.socket.send(
      JSON.stringify({
        method: 'ms.remote.control',
        params: {
          Cmd: 'Click',
          DataOfCmd: key,
          Option: 'false',
          TypeOfRemote: 'SendRemoteKey',
        },
      })
    );
  }

  close(): void {
    this.socket.close();
  }
}

class LgWebOsSession {
  private socket: MinimalWebSocket;
  private pointer: MinimalWebSocket | null = null;
  private counter = 0;

  private constructor(socket: MinimalWebSocket) {
    this.socket = socket;
  }

  static async connect(device: Device, onChanged: () => void): Promise<LgWebOsSession> {
    const scheme = device.port === 3000 ? 'ws' : 'wss';
    const socket = await MinimalWebSocket.connect(`${scheme}://${device.host}:${device.port}/`, device.cert, (cert) => {
      device.cert = cert;
      onChanged();
    });

    const permissions = [
      'CONTROL_POWER',
      'CONTROL_AUDIO',
      'CONTROL_INPUT_TV',
      'CONTROL_INPUT_TEXT',
      'CONTROL_MOUSE_AND_KEYBOARD',
      'CONTROL_INPUT_MEDIA_PLAYBACK',
      'CONTROL_DISPLAY',
      'LAUNCH',
      'READ_TV_CHANNEL_LIST',
      'READ_INPUT_DEVICE_LIST',
    ];
    const payload: Record<string, unknown> = {
      forcePairing: false,
      pairingType: 'PROMPT',
      manifest: {
        manifestVersion: 1,
        appVersion: '1.0',
        permissions,
      },
    };
    if (device.token) {
      payload['client-key'] = device.token;
    }

    socket.send(JSON.stringify({ type: 'register', id: 'reg', payload }));

    while (true) {
      const reply = await socket.receive(30_000);
      if (reply.includes('"registered"')) {
        const clientKey = extractField(reply, 'client-key');
        if (clientKey) {
          device.token = clientKey;
          onChanged();
        }
        break;
      }
      if (extractField(reply, 'type') === 'error') {
        socket.close();
        throw new Error(`La TV rechazó el emparejamiento: ${extractField(reply, 'error') ?? ''}`);
      }
    }

    return new LgWebOsSession(socket);
  }

  private async request(uri: string, payloadJson = '{}'): Promise<string> {
    const id = `req${++this.counter}`;
    this.socket.send(`{"type":"request","id":"${id}","uri":"${uri}","payload":${payloadJson}}`);
    while (true) {
      const reply = await this.socket.receive(8000);
      if (extractField(reply, 'id') !== id) continue;
      if (extractField(reply, 'type') === 'error') {
        throw new Error(`LG: ${extractField(reply, 'error') ?? ''}`);
      }
      return reply;
    }
  }

  async command(data: string, device: Device): Promise<void> {
    if (data.startsWith('button:')) {
      const name = data.slice('button:'.length).trim();
      if (!/^[A-Z0-9_]+$/.test(name)) {
        throw new Error(`Botón no válido: ${name}`);
      }
      if (!this.pointer) {
        const reply = await this.request('ssap://com.webos.service.networkinput/getPointerInputSocket');
        const path = extractField(reply, 'socketPath');
        if (!path) throw new Error('La TV no entregó el canal de botones');
        this.pointer = await MinimalWebSocket.connect(path, device.cert, () => {});
      }
      this.pointer.send(`type:button\nname:${name}\n\n`);
    } else {
      const trimmed = data.trim();
      const spaceIdx = trimmed.indexOf(' ');
      const uri = spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx);
      const payload = spaceIdx === -1 ? '{}' : trimmed.slice(spaceIdx + 1);
      if (!uri.startsWith('ssap://')) {
        throw new Error('Usa button:NOMBRE o ssap://...');
      }
      await this.request(uri, payload);
    }
  }

  close(): void {
    this.pointer?.close();
    this.socket.close();
  }
}

export interface SendResult {
  reply: string;
  token?: string;
  cert?: string;
  updatedPairing: boolean;
}

class NetworkSender {
  private samsung: { key: string; session: SamsungTvSession } | null = null;
  private lg: { key: string; session: LgWebOsSession } | null = null;
  private lastUse = 0;

  close(): void {
    this.samsung?.session.close();
    this.samsung = null;
    this.lg?.session.close();
    this.lg = null;
  }

  private async retry(action: () => Promise<void>): Promise<void> {
    const reused = this.samsung !== null || this.lg !== null;
    try {
      await action();
    } catch (err) {
      this.close();
      if (!reused) throw err;
      await action();
    }
  }

  private connectTcp(host: string, port: number): Promise<net.Socket> {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host, port });
      socket.setTimeout(4000);
      socket.once('connect', () => resolve(socket));
      socket.once('timeout', () => {
        socket.destroy();
        const err = new Error('TIMEOUT');
        (err as Error & { code?: string }).code = 'ETIMEDOUT';
        reject(err);
      });
      socket.once('error', (err) => reject(err));
    });
  }

  private formatReply(buf: Buffer): string {
    const isAscii = buf.every((v) => (v >= 32 && v <= 126) || v === 13 || v === 10);
    if (isAscii) {
      return buf.toString('utf8').replace(/\r/g, '\\r').replace(/\n/g, '\\n');
    }
    return Array.from(buf)
      .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
      .join(' ');
  }

  private async tcp(device: Device, bytes: Uint8Array): Promise<string> {
    const socket = await this.connectTcp(device.host, device.port);
    try {
      await new Promise<void>((resolve, reject) => {
        socket.write(Buffer.from(bytes), (err) => (err ? reject(err) : resolve()));
      });
      const replyBuf = await new Promise<Buffer>((resolve) => {
        let done = false;
        const finish = (b: Buffer) => {
          if (done) return;
          done = true;
          resolve(b);
        };
        socket.setTimeout(1000);
        socket.once('data', (chunk: Buffer) => finish(chunk.subarray(0, 64)));
        socket.once('timeout', () => finish(Buffer.alloc(0)));
        socket.once('end', () => finish(Buffer.alloc(0)));
        socket.once('error', () => finish(Buffer.alloc(0)));
      });
      if (replyBuf.length > 0 && replyBuf.toString('utf8') === '401-\r') {
        throw new Error('La pantalla rechazó el comando');
      }
      return replyBuf.length > 0 ? this.formatReply(replyBuf) : '';
    } finally {
      socket.destroy();
    }
  }

  private udp(host: string, port: number, bytes: Uint8Array): Promise<void> {
    return new Promise((resolve, reject) => {
      const sock = dgram.createSocket('udp4');
      sock.bind(() => {
        try {
          sock.setBroadcast(true);
          sock.send(Buffer.from(bytes), port, host, (err) => {
            sock.close();
            if (err) reject(err);
            else resolve();
          });
        } catch (err) {
          sock.close();
          reject(err);
        }
      });
      sock.once('error', (err) => {
        try {
          sock.close();
        } catch {
          // ignore
        }
        reject(err);
      });
    });
  }

  private async wake(device: Device): Promise<void> {
    const packet = magicPacket(device.mac);
    await this.udp('255.255.255.255', 9, packet);
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(device.host)) {
      const subnetBroadcast = `${device.host.slice(0, device.host.lastIndexOf('.'))}.255`;
      await this.udp(subnetBroadcast, 9, packet);
    }
  }

  private async pjlink(device: Device, data: string): Promise<void> {
    const socket = await this.connectTcp(device.host, device.port);
    try {
      let leftover = Buffer.alloc(0);
      const readLine = (): Promise<string> =>
        new Promise((resolve, reject) => {
          const tryExtract = (): boolean => {
            const idx = leftover.indexOf(0x0d);
            if (idx !== -1) {
              const line = leftover.subarray(0, idx).toString('utf8');
              leftover = leftover.subarray(idx + 1);
              cleanup();
              resolve(line);
              return true;
            }
            return false;
          };

          const onData = (chunk: Buffer) => {
            leftover = Buffer.concat([leftover, chunk]);
            tryExtract();
          };
          const onEnd = () => {
            cleanup();
            const line = leftover.toString('utf8');
            leftover = Buffer.alloc(0);
            resolve(line);
          };
          const onErr = (err: Error) => {
            cleanup();
            reject(err);
          };
          const onTimeout = () => {
            cleanup();
            const err = new Error('TIMEOUT');
            (err as Error & { code?: string }).code = 'ETIMEDOUT';
            reject(err);
          };
          const cleanup = () => {
            socket.off('data', onData);
            socket.off('end', onEnd);
            socket.off('error', onErr);
            socket.off('timeout', onTimeout);
          };

          if (tryExtract()) return;
          socket.setTimeout(4000);
          socket.on('data', onData);
          socket.once('end', onEnd);
          socket.once('error', onErr);
          socket.once('timeout', onTimeout);
        });

      const hello = (await readLine()).split(' ');
      if (hello.length < 2 || hello[0] !== 'PJLINK') {
        throw new Error('El equipo no responde como PJLink');
      }
      const prefix = hello[1] === '1' ? md5((hello[2] ?? '') + device.secret) : '';
      await new Promise<void>((resolve, reject) => {
        socket.write(`${prefix}%1${data.trim()}\r`, (err) => (err ? reject(err) : resolve()));
      });
      const reply = await readLine();
      if (reply.includes('ERRA')) throw new Error('Contraseña PJLink incorrecta');
      if (reply.includes('=ERR')) throw new Error(`El proyector respondió ${reply}`);
    } finally {
      socket.destroy();
    }
  }

  private httpRequest(
    method: string,
    rawUrl: string,
    body?: string,
    extraHeaders: Record<string, string> = {}
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const uri = new URL(rawUrl);
      const client = uri.protocol === 'https:' ? https : http;
      const headers: Record<string, string> = { ...extraHeaders };
      if (body !== undefined) {
        if (body.trimStart().startsWith('{')) {
          headers['Content-Type'] = headers['Content-Type'] ?? 'application/json';
        }
        headers['Content-Length'] = String(Buffer.byteLength(body));
      }
      const req = client.request(
        {
          hostname: uri.hostname,
          port: uri.port || (uri.protocol === 'https:' ? 443 : 80),
          path: uri.pathname + uri.search,
          method: method.toUpperCase(),
          timeout: 4000,
          headers,
        },
        (res) => {
          let data = '';
          res.on('data', (chunk) => {
            data += chunk;
          });
          res.on('end', () => {
            const code = res.statusCode ?? 0;
            if (code < 200 || code > 299) {
              reject(new Error(`El equipo respondió HTTP ${code}`));
            } else {
              resolve(data);
            }
          });
        }
      );
      req.on('timeout', () => {
        req.destroy();
        const err = new Error('TIMEOUT');
        (err as Error & { code?: string }).code = 'ETIMEDOUT';
        reject(err);
      });
      req.on('error', (err) => reject(err));
      if (body !== undefined) req.write(body);
      req.end();
    });
  }

  private async sony(device: Device, data: string): Promise<void> {
    let code = data;
    if (data.includes(',')) {
      const [dev, cmd] = sonyCode(data);
      const bytes = Buffer.from([0, 0, 0, dev === 1 ? 1 : 2, 0, 0, 0, dev & 0xff, 0, 0, 0, cmd & 0xff, 3]);
      code = bytes.toString('base64');
    }
    if (!/^[A-Za-z0-9+/=]+$/.test(code)) {
      throw new Error('Código IRCC no válido');
    }
    const body =
      `<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" ` +
      `s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body>` +
      `<u:X_SendIRCC xmlns:u="urn:schemas-sony-com:service:IRCC:1"><IRCCCode>${code}</IRCCCode>` +
      `</u:X_SendIRCC></s:Body></s:Envelope>`;
    const headers: Record<string, string> = {
      'Content-Type': 'text/xml; charset=UTF-8',
      SOAPAction: '"urn:schemas-sony-com:service:IRCC:1#X_SendIRCC"',
    };
    if (device.secret) headers['X-Auth-PSK'] = device.secret;
    await this.httpRequest('POST', `http://${device.host}:${device.port}/sony/IRCC`, body, headers);
  }

  private async maxhub(device: Device, data: string): Promise<void> {
    if (data === 'ON') {
      await this.wake(device);
      return;
    }
    if (!device.serial.trim() || !device.secret.trim()) {
      throw new Error('Faltan el número de serie y el magic code');
    }
    const call = (method: string, path: string, body?: string) => {
      const ts = String(Math.floor(Date.now() / 1000));
      const token = md5(device.serial + ts + device.secret);
      let url = `http://${device.host}:${device.port}${path}`;
      if (method === 'GET') url += `?token=${token}&ts=${ts}`;
      return this.httpRequest(method, url, body, { token, ts });
    };

    if (data === 'OFF') {
      await call('POST', '/shutdown');
    } else if (data === 'SCREEN_ON') {
      await call('POST', '/screen', '{"state":true}');
    } else if (data === 'SCREEN_OFF') {
      await call('POST', '/screen', '{"state":false}');
    } else if (data === 'VOL+' || data === 'VOL-') {
      const volText = await call('GET', '/volume');
      const match = /"volume"\s*:\s*([0-9.]+)/.exec(volText);
      if (!match) throw new Error('No se pudo leer el volumen');
      const now = parseFloat(match[1]);
      const next = Math.min(1.0, Math.max(0.0, now + (data === 'VOL+' ? 0.05 : -0.05)));
      await call('POST', '/volume', `{"volume":${next.toFixed(2)}}`);
    } else if (data.startsWith('INPUT:')) {
      const id = parseInt(data.slice('INPUT:'.length), 10);
      if (Number.isNaN(id)) throw new Error(`Comando MAXHUB desconocido: ${data}`);
      await call('POST', '/input', `{"input_id":${id}}`);
    } else {
      throw new Error(`Comando MAXHUB desconocido: ${data}`);
    }
  }

  async send(device: Device, command: Command): Promise<SendResult> {
    if (command.kind !== Kind.WOL && !device.host.trim()) {
      throw new Error('Falta la IP del equipo');
    }
    if (Date.now() - this.lastUse > 30_000) {
      this.close();
    }
    this.lastUse = Date.now();

    let reply = '';
    let updatedPairing = false;
    const onChanged = () => {
      updatedPairing = true;
    };
    const data = command.data;

    switch (command.kind) {
      case Kind.TCP_TEXT:
        reply = await this.tcp(device, unescape(data));
        break;
      case Kind.TCP_HEX:
        reply = await this.tcp(device, hex(data));
        break;
      case Kind.SAMSUNG_MDC:
        reply = await this.tcp(device, mdc(data, device.setId));
        break;
      case Kind.UDP_TEXT:
        await this.udp(device.host, device.port, unescape(data));
        break;
      case Kind.UDP_HEX:
        await this.udp(device.host, device.port, hex(data));
        break;
      case Kind.WOL:
        await this.wake(device);
        break;
      case Kind.HTTP: {
        const idx = data.trim().indexOf('\n');
        const line1 = (idx === -1 ? data.trim() : data.trim().slice(0, idx)).trim();
        const body = idx === -1 ? undefined : data.trim().slice(idx + 1);
        const spaceIdx = line1.indexOf(' ');
        if (spaceIdx === -1) throw new Error('Línea 1: MÉTODO /ruta');
        const method = line1.slice(0, spaceIdx).trim();
        const route = line1.slice(spaceIdx + 1).trim();
        if (!method || !route) throw new Error('Línea 1: MÉTODO /ruta');
        const target = route.startsWith('http') ? route : `http://${device.host}:${device.port}${route}`;
        await this.httpRequest(method, target, body);
        break;
      }
      case Kind.PJLINK:
        await this.pjlink(device, data);
        break;
      case Kind.MAXHUB:
        await this.maxhub(device, data.trim());
        break;
      case Kind.SAMSUNG_TV:
        await this.retry(async () => {
          const key = `${device.host}:${device.port}`;
          let tv = this.samsung?.key === key ? this.samsung.session : null;
          if (!tv) {
            this.samsung?.session.close();
            tv = await SamsungTvSession.connect(device, onChanged);
            this.samsung = { key, session: tv };
          }
          tv.key(data.trim());
        });
        break;
      case Kind.LG_WEBOS:
        await this.retry(async () => {
          const key = `${device.host}:${device.port}`;
          let tv = this.lg?.key === key ? this.lg.session : null;
          if (!tv) {
            this.lg?.session.close();
            tv = await LgWebOsSession.connect(device, onChanged);
            this.lg = { key, session: tv };
          }
          await tv.command(data, device);
        });
        break;
      case Kind.SONY_IRCC:
        await this.sony(device, data.trim());
        break;
      default:
        throw new Error('Los comandos IR requieren un emisor infrarrojo físico');
    }

    return {
      reply,
      token: device.token,
      cert: device.cert,
      updatedPairing,
    };
  }
}

export const networkSender = new NetworkSender();
