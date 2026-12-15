import os from 'node:os';
import net from 'node:net';
import http from 'node:http';
import { FoundDevice, OpenPort } from '../core/model';

const SCAN_PORTS: Array<[number, string]> = [
  [8002, 'Samsung TV (red)'],
  [8001, 'Samsung TV (red)'],
  [1515, 'Samsung pantalla comercial (MDC)'],
  [3001, 'LG TV webOS (red)'],
  [3000, 'LG TV webOS (red)'],
  [9761, 'LG pantalla comercial (red)'],
  [4664, 'MAXHUB serie CMA (por confirmar)'],
  [10090, 'MAXHUB (red, API HTTP)'],
  [4352, 'Proyector PJLink'],
  [20060, 'Sony Bravia (red)'],
  [52323, 'Sony Bravia (red)'],
];

const KNOWN_PORTS: Array<[number, string]> = [
  [22, 'SSH'],
  [23, 'Telnet'],
  [80, 'HTTP (página web)'],
  [135, 'Windows (RPC)'],
  [443, 'HTTPS'],
  [445, 'Windows (archivos compartidos)'],
  [1515, 'Samsung MDC'],
  [3000, 'LG webOS'],
  [3001, 'LG webOS (seguro)'],
  [3389, 'Escritorio remoto de Windows'],
  [4352, 'PJLink'],
  [4664, 'MAXHUB serie CMA'],
  [5555, 'Android (ADB)'],
  [5900, 'VNC'],
  [8001, 'Samsung TV'],
  [8002, 'Samsung TV (seguro)'],
  [8080, 'HTTP alterno'],
  [9761, 'LG comercial'],
  [10090, 'MAXHUB API HTTP'],
  [20060, 'Sony Bravia'],
  [52323, 'Sony Bravia'],
];

function isSiteLocal(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(Number.isNaN)) return false;
  if (parts[0] === 10) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  return false;
}

export function localAddress(): string | null {
  const ifaces = os.networkInterfaces();
  const names = Object.keys(ifaces).sort((a, b) => {
    const score = (n: string) => (n.startsWith('wlan') || n.startsWith('eth') || n.startsWith('en') ? 1 : 0);
    return score(b) - score(a);
  });

  for (const name of names) {
    const entries = ifaces[name] ?? [];
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal && isSiteLocal(entry.address)) {
        return entry.address;
      }
    }
  }
  return null;
}

function isPortOpen(ip: string, port: number, timeout = 300): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeout);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, ip);
  });
}

function isSony(ip: string): Promise<boolean> {
  return new Promise((resolve) => {
    const payload = JSON.stringify({
      method: 'getInterfaceInformation',
      id: 1,
      params: [],
      version: '1.0',
    });
    const req = http.request(
      {
        hostname: ip,
        port: 80,
        path: '/sony/system',
        method: 'POST',
        timeout: 800,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve(data.toLowerCase().includes('bravia') || data.includes('productName'));
        });
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
    req.write(payload);
    req.end();
  });
}

async function runPool<T, R>(items: T[], concurrency: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  });
  await Promise.all(runners);
  return results;
}

async function checkHost(ip: string): Promise<FoundDevice | null> {
  for (const [port, template] of SCAN_PORTS) {
    if (await isPortOpen(ip, port, 300)) {
      return { ip, port, template };
    }
  }
  if ((await isPortOpen(ip, 80, 300)) && (await isSony(ip))) {
    return { ip, port: 80, template: 'Sony Bravia (red)' };
  }
  return null;
}

export async function scanNetwork(localIp: string): Promise<FoundDevice[]> {
  const prefix = localIp.slice(0, localIp.lastIndexOf('.'));
  const hosts: string[] = [];
  for (let i = 1; i <= 254; i++) {
    const candidate = `${prefix}.${i}`;
    if (candidate !== localIp) hosts.push(candidate);
  }
  const results = await runPool(hosts, 48, checkHost);
  return results.filter((item): item is FoundDevice => item !== null);
}

export async function openPorts(ip: string): Promise<OpenPort[]> {
  const results = await runPool(KNOWN_PORTS, 16, async ([port, name]) => {
    const ok = await isPortOpen(ip, port, 800);
    return ok ? { port, name } : null;
  });
  return results.filter((item): item is OpenPort => item !== null);
}
