import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { Command, Device, Kind } from './src/core/model';
import { networkSender } from './src/server/sender';
import { localAddress, openPorts, scanNetwork } from './src/server/scanner';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;

function formatNetworkError(err: unknown, device: Device): string {
  const e = err as Error & { code?: string };
  const code = e?.code ?? '';
  if (
    code === 'ETIMEDOUT' ||
    code === 'ECONNREFUSED' ||
    code === 'EHOSTUNREACH' ||
    code === 'ENETUNREACH' ||
    e?.message === 'TIMEOUT'
  ) {
    return (
      `Sin respuesta de ${device.host}:${device.port}. Revisa que esté encendido y la IP y el puerto ` +
      `(Probar conexión en la pantalla del equipo).`
    );
  }
  return e?.message || 'No se pudo enviar';
}

async function start() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/send', async (req, res) => {
    const { device, command } = req.body as { device?: Device; command?: Command };
    if (!device || !command) {
      res.status(400).json({ error: 'Solicitud incompleta' });
      return;
    }
    try {
      const result = await networkSender.send({ ...device }, command);
      const hasTcpReply =
        command.kind === Kind.TCP_TEXT ||
        command.kind === Kind.TCP_HEX ||
        command.kind === Kind.SAMSUNG_MDC;
      const message = hasTcpReply
        ? result.reply
          ? `Respuesta: ${result.reply}`
          : 'Enviado. El equipo no respondió.'
        : undefined;
      res.json({
        ok: true,
        reply: result.reply,
        message,
        token: result.token,
        cert: result.cert,
        updatedPairing: result.updatedPairing,
      });
    } catch (err) {
      res.status(502).json({ error: formatNetworkError(err, device) });
    }
  });

  app.post('/api/scan', async (_req, res) => {
    try {
      const local = localAddress();
      if (!local) {
        res.status(400).json({ error: 'Conecta el equipo a la red local o Wi-Fi' });
        return;
      }
      const found = await scanNetwork(local);
      res.json({ local, found });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo buscar';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/diagnose', async (req, res) => {
    const { host } = req.body as { host?: string };
    if (!host || !host.trim()) {
      res.status(400).json({ error: 'Falta la IP del equipo' });
      return;
    }
    try {
      const open = await openPorts(host.trim());
      res.json({ open });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo probar la conexión';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Control Remoto listening on http://0.0.0.0:${PORT}`);
  });
}

start();
