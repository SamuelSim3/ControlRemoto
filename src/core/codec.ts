export function hex(text: string): Uint8Array {
  const clean = text.replace(/0x/gi, '').replace(/[\s,:-]/g, '');
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) {
    throw new Error(`Hexadecimal no válido: ${text}`);
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function unescape(text: string): Uint8Array {
  const normalized = text.replace(/\\r/g, '\r').replace(/\\n/g, '\n');
  return new TextEncoder().encode(normalized);
}

/** RFC 1321 MD5 implementation in pure TypeScript (works in both browser & Node). */
export function md5(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const bitLen = bytes.length * 8;
  const withPaddingLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(withPaddingLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;

  const view = new DataView(buf.buffer);
  view.setUint32(withPaddingLen - 8, bitLen >>> 0, true);
  view.setUint32(withPaddingLen - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) {
    K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
  }

  for (let offset = 0; offset < withPaddingLen; offset += 64) {
    const M = new Uint32Array(16);
    for (let j = 0; j < 16; j++) {
      M[j] = view.getUint32(offset + j * 4, true);
    }
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;

    for (let i = 0; i < 64; i++) {
      let F: number;
      let g: number;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      const rot = (F << s[i]) | (F >>> (32 - s[i]));
      B = (B + rot) >>> 0;
    }

    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const outView = new DataView(new ArrayBuffer(16));
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return Array.from(new Uint8Array(outView.buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Trama MDC: AA cmd id largo datos checksum. */
export function mdc(data: string, id: number): Uint8Array {
  const bytes = hex(data);
  const body = new Uint8Array(3 + (bytes.length - 1));
  body[0] = bytes[0];
  body[1] = id & 0xff;
  body[2] = (bytes.length - 1) & 0xff;
  for (let i = 1; i < bytes.length; i++) {
    body[2 + i] = bytes[i];
  }
  let sum = 0;
  for (const b of body) {
    sum += b & 0xff;
  }
  const result = new Uint8Array(1 + body.length + 1);
  result[0] = 0xaa;
  result.set(body, 1);
  result[result.length - 1] = sum & 0xff;
  return result;
}

export function magicPacket(mac: string): Uint8Array {
  const address = hex(mac);
  if (address.length !== 6) {
    throw new Error('La MAC debe tener 6 bytes');
  }
  const packet = new Uint8Array(6 + 16 * 6);
  packet.fill(0xff, 0, 6);
  for (let i = 0; i < 16; i++) {
    packet.set(address, 6 + i * 6);
  }
  return packet;
}
