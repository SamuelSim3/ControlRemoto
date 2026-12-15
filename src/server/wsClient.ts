import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';

/**
 * Cliente WebSocket mínimo (mensajes de texto) equivalente a WebSocket.kt.
 * Las TV usan certificados propios: se guarda la huella SHA-256 en la primera conexión
 * y después solo se acepta ese mismo certificado.
 */
export class MinimalWebSocket {
  private socket: net.Socket | tls.TLSSocket;
  private buffer: Buffer = Buffer.alloc(0);
  private closed = false;
  private waiters: Array<{
    resolve: () => void;
    reject: (err: Error) => void;
  }> = [];

  private constructor(socket: net.Socket | tls.TLSSocket, initialBuffer: Buffer) {
    this.socket = socket;
    this.buffer = initialBuffer;

    this.socket.on('data', (chunk: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      this.flushWaiters();
    });
    this.socket.on('error', (err) => {
      this.closed = true;
      this.rejectAll(err instanceof Error ? err : new Error(String(err)));
    });
    this.socket.on('close', () => {
      this.closed = true;
      this.rejectAll(new Error('Conexión cerrada'));
    });
  }

  private flushWaiters() {
    while (this.waiters.length > 0) {
      const w = this.waiters.shift();
      w?.resolve();
    }
  }

  private rejectAll(err: Error) {
    while (this.waiters.length > 0) {
      const w = this.waiters.shift();
      w?.reject(err);
    }
  }

  private waitForData(timeoutMs: number): Promise<void> {
    if (this.buffer.length > 0) return Promise.resolve();
    if (this.closed) return Promise.reject(new Error('Conexión cerrada'));
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.findIndex((w) => w.resolve === onData);
        if (idx >= 0) this.waiters.splice(idx, 1);
        const err = new Error('TIMEOUT');
        (err as Error & { code?: string }).code = 'ETIMEDOUT';
        reject(err);
      }, timeoutMs);

      const onData = () => {
        clearTimeout(timer);
        resolve();
      };
      const onErr = (err: Error) => {
        clearTimeout(timer);
        reject(err);
      };
      this.waiters.push({ resolve: onData, reject: onErr });
    });
  }

  private async readBytes(count: number, timeoutMs: number): Promise<Buffer> {
    while (this.buffer.length < count) {
      await this.waitForData(timeoutMs);
    }
    const slice = this.buffer.subarray(0, count);
    this.buffer = this.buffer.subarray(count);
    return slice;
  }

  static async connect(
    rawUrl: string,
    pinned: string,
    onPin: (fingerprint: string) => void
  ): Promise<MinimalWebSocket> {
    const uri = new URL(rawUrl);
    const port = Number(uri.port) || (uri.protocol === 'wss:' ? 443 : 80);
    const host = uri.hostname;

    const plain = await new Promise<net.Socket>((resolve, reject) => {
      const sock = net.createConnection({ host, port });
      sock.setTimeout(4000);
      sock.once('connect', () => {
        sock.setTimeout(0);
        resolve(sock);
      });
      sock.once('timeout', () => {
        sock.destroy();
        const err = new Error('TIMEOUT');
        (err as Error & { code?: string }).code = 'ETIMEDOUT';
        reject(err);
      });
      sock.once('error', (err) => reject(err));
    });

    let activeSocket: net.Socket | tls.TLSSocket = plain;
    if (uri.protocol === 'wss:') {
      activeSocket = await new Promise<tls.TLSSocket>((resolve, reject) => {
        const tlsSock = tls.connect(
          {
            socket: plain,
            servername: net.isIP(host) ? undefined : host,
            rejectUnauthorized: false,
          },
          () => {
            const peer = tlsSock.getPeerCertificate();
            if (!peer || !peer.raw) {
              tlsSock.destroy();
              reject(new Error('No se pudo verificar el certificado del equipo'));
              return;
            }
            const fingerprint = crypto.createHash('sha256').update(peer.raw).digest('hex');
            if (!pinned) {
              onPin(fingerprint);
            } else if (pinned !== fingerprint) {
              tlsSock.destroy();
              reject(new Error('El certificado del equipo cambió'));
              return;
            }
            resolve(tlsSock);
          }
        );
        tlsSock.setTimeout(4000);
        tlsSock.once('timeout', () => {
          tlsSock.destroy();
          const err = new Error('TIMEOUT');
          (err as Error & { code?: string }).code = 'ETIMEDOUT';
          reject(err);
        });
        tlsSock.once('error', (err) => reject(err));
      });
    }

    const key = crypto.randomBytes(16).toString('base64');
    const path = (uri.pathname || '/') + (uri.search || '');
    const req =
      `GET ${path} HTTP/1.1\r\n` +
      `Host: ${host}:${port}\r\n` +
      `Upgrade: websocket\r\n` +
      `Connection: Upgrade\r\n` +
      `Sec-WebSocket-Key: ${key}\r\n` +
      `Sec-WebSocket-Version: 13\r\n\r\n`;

    const leftover = await new Promise<Buffer>((resolve, reject) => {
      let acc = Buffer.alloc(0);
      const timer = setTimeout(() => {
        cleanup();
        activeSocket.destroy();
        const err = new Error('TIMEOUT');
        (err as Error & { code?: string }).code = 'ETIMEDOUT';
        reject(err);
      }, 8000);

      const onData = (chunk: Buffer) => {
        acc = Buffer.concat([acc, chunk]);
        const endIdx = acc.indexOf('\r\n\r\n');
        if (endIdx !== -1) {
          cleanup();
          const head = acc.subarray(0, endIdx).toString('utf8');
          const statusLine = head.split('\r\n')[0] || '';
          if (!statusLine.includes(' 101')) {
            activeSocket.destroy();
            reject(new Error(`El equipo rechazó la conexión: ${statusLine}`));
            return;
          }
          resolve(acc.subarray(endIdx + 4));
        }
      };

      const onErr = (err: Error) => {
        cleanup();
        reject(err);
      };

      const onClose = () => {
        cleanup();
        reject(new Error('Conexión cerrada'));
      };

      const cleanup = () => {
        clearTimeout(timer);
        activeSocket.off('data', onData);
        activeSocket.off('error', onErr);
        activeSocket.off('close', onClose);
      };

      activeSocket.on('data', onData);
      activeSocket.once('error', onErr);
      activeSocket.once('close', onClose);
      activeSocket.write(req);
    });

    return new MinimalWebSocket(activeSocket, leftover);
  }

  send(text: string): void {
    this.sendFrame(1, Buffer.from(text, 'utf8'));
  }

  private sendFrame(opcode: number, payload: Buffer): void {
    const mask = crypto.randomBytes(4);
    const header: number[] = [0x80 | opcode];
    if (payload.length < 126) {
      header.push(0x80 | payload.length);
    } else {
      if (payload.length > 0xffff) throw new Error('Mensaje demasiado grande');
      header.push(0x80 | 126, (payload.length >> 8) & 0xff, payload.length & 0xff);
    }
    const masked = Buffer.alloc(payload.length);
    for (let i = 0; i < payload.length; i++) {
      masked[i] = payload[i] ^ mask[i % 4];
    }
    this.socket.write(Buffer.concat([Buffer.from(header), mask, masked]));
  }

  async receive(timeoutMs = 8000): Promise<string> {
    const chunks: Buffer[] = [];
    while (true) {
      const header = await this.readBytes(2, timeoutMs);
      const first = header[0];
      const second = header[1];
      let length = second & 0x7f;
      if (length === 126) {
        const ext = await this.readBytes(2, timeoutMs);
        length = ext.readUInt16BE(0);
      } else if (length === 127) {
        const ext = await this.readBytes(8, timeoutMs);
        const big = ext.readBigUInt64BE(0);
        if (big > 1_000_000n) throw new Error('Respuesta demasiado grande');
        length = Number(big);
      }
      const totalSoFar = chunks.reduce((acc, c) => acc + c.length, 0);
      if (length < 0 || totalSoFar + length > 1_000_000) {
        throw new Error('Respuesta demasiado grande');
      }
      const payload = length > 0 ? await this.readBytes(length, timeoutMs) : Buffer.alloc(0);
      const opcode = first & 0x0f;
      if (opcode === 8) {
        throw new Error('El equipo cerró la conexión');
      } else if (opcode === 9) {
        this.sendFrame(10, payload);
      } else if (opcode === 0 || opcode === 1 || opcode === 2) {
        chunks.push(payload);
        if ((first & 0x80) !== 0) {
          return Buffer.concat(chunks).toString('utf8');
        }
      }
    }
  }

  close(): void {
    this.closed = true;
    try {
      this.socket.destroy();
    } catch {
      // ignore
    }
  }
}
