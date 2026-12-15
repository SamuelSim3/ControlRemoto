import { Kind } from './model';

/** Señal lista para el emisor: portadora en Hz y tiempos encendido/apagado en microsegundos. */
export interface IrSignal {
  frequency: number;
  pattern: number[];
}

export function buildIrSignal(kind: Kind, data: string): IrSignal {
  switch (kind) {
    case Kind.IR_NEC:
      return pulses(data, 9000, 4500, false);
    case Kind.IR_SAMSUNG:
      return pulses(data, 4500, 4500, true);
    case Kind.IR_PRONTO:
      return pronto(data);
    case Kind.IR_SONY:
      return sony(data);
    default:
      throw new Error('No es un comando IR');
  }
}

function parseHexStrict(part: string): number {
  if (!/^[0-9a-fA-F]+$/.test(part)) {
    throw new Error('Formato: dirección,comando (hex)');
  }
  return parseInt(part, 16);
}

function pulses(data: string, mark: number, space: number, samsung: boolean): IrSignal {
  const parts = data.split(',').map((s) => s.trim().replace(/^0x/i, ''));
  if (parts.length !== 2) {
    throw new Error('Formato: dirección,comando (hex)');
  }
  const address = parseHexStrict(parts[0]);
  const command = parseHexStrict(parts[1]);
  if (address < 0 || address > 0xffff || command < 0 || command > 0xff) {
    throw new Error('Código fuera de rango');
  }
  const second =
    address > 0xff
      ? address >> 8 // NEC extendido
      : samsung
        ? address
        : (~address) & 0xff;
  const bytes = [address & 0xff, second, command, (~command) & 0xff];
  const out: number[] = [mark, space];
  for (const b of bytes) {
    for (let bit = 0; bit <= 7; bit++) {
      out.push(560);
      out.push(((b >> bit) & 1) === 1 ? 1690 : 560);
    }
  }
  out.push(560);
  return { frequency: 38000, pattern: out };
}

export function sonyCode(data: string): [number, number] {
  const rawParts = data.split(',').map((s) => s.trim());
  if (rawParts.length !== 2 || !/^\d+$/.test(rawParts[0]) || !/^\d+$/.test(rawParts[1])) {
    throw new Error('Formato: dispositivo,comando (decimal)');
  }
  const dev = parseInt(rawParts[0], 10);
  const cmd = parseInt(rawParts[1], 10);
  if (dev < 0 || dev > 255 || cmd < 0 || cmd > 127) {
    throw new Error('Formato: dispositivo,comando (decimal)');
  }
  return [dev, cmd];
}

/** SIRC de 12 bits (dispositivo 1) o 15 bits, repetido 3 veces cada 45 ms. */
function sony(data: string): IrSignal {
  const [device, command] = sonyCode(data);
  const bits: number[] = [];
  for (let i = 0; i < 7; i++) {
    bits.push((command >> i) & 1);
  }
  const devBits = device === 1 ? 5 : 8;
  for (let i = 0; i < devBits; i++) {
    bits.push((device >> i) & 1);
  }
  const frame: number[] = [2400, 600];
  for (const bit of bits) {
    frame.push(bit === 1 ? 1200 : 600);
    frame.push(600);
  }
  const sum = frame.reduce((a, b) => a + b, 0);
  frame[frame.length - 1] += 45000 - sum;
  const combined = [...frame, ...frame, ...frame];
  combined.pop();
  return { frequency: 40000, pattern: combined };
}

function pronto(data: string): IrSignal {
  const tokens = data.trim().split(/\s+/).filter(Boolean);
  if (tokens.some((t) => !/^[0-9a-fA-F]+$/.test(t))) {
    throw new Error('Código Pronto no válido (debe empezar con 0000)');
  }
  const w = tokens.map((t) => parseInt(t, 16));
  if (w.length < 6 || w[0] !== 0 || w[1] <= 0) {
    throw new Error('Código Pronto no válido (debe empezar con 0000)');
  }
  const frequency = Math.floor(1_000_000 / (w[1] * 0.241246));
  const once = w[2] * 2;
  const repeat = w[3] * 2;
  if (w.length < 4 + once + repeat || once + repeat <= 0) {
    throw new Error('Código Pronto incompleto');
  }
  const words = once > 0 ? w.slice(4, 4 + once) : w.slice(4, 4 + repeat);
  return {
    frequency,
    pattern: words.map((item) => Math.floor((item * 1_000_000) / frequency)),
  };
}
