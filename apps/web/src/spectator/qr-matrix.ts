const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let value = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = value;
    GF_LOG[value] = i;
    value <<= 1;
    if (value & 0x100) {
      value ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255]!;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) {
    return 0;
  }
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function buildRsGenerator(ecCount: number): Uint8Array {
  let poly: Uint8Array = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i]!;
    for (let j = 0; j < poly.length; j += 1) {
      next[j] = (next[j] ?? 0) ^ poly[j]!;
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(poly[j]!, factor);
    }
    poly = next;
  }
  return poly;
}

function computeRsRemainder(data: readonly number[], ecCount: number): number[] {
  const generator = buildRsGenerator(ecCount);
  const buffer = new Uint8Array(data.length + ecCount);
  buffer.set(data);
  for (let i = 0; i < data.length; i += 1) {
    const factor = buffer[i]!;
    if (factor === 0) {
      continue;
    }
    for (let j = 0; j < generator.length; j += 1) {
      buffer[i + j] = (buffer[i + j] ?? 0) ^ gfMul(generator[j]!, factor);
    }
  }
  return Array.from(buffer.slice(data.length));
}

interface VersionSpec {
  readonly version: number;
  readonly size: number;
  readonly dataCodewords: number;
  readonly ecCodewords: number;
  readonly alignments: readonly number[];
}

const VERSION_SPECS: readonly VersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 16, ecCodewords: 10, alignments: [] },
  { version: 2, size: 25, dataCodewords: 28, ecCodewords: 16, alignments: [6, 18] },
  { version: 3, size: 29, dataCodewords: 44, ecCodewords: 26, alignments: [6, 22] },
  { version: 4, size: 33, dataCodewords: 64, ecCodewords: 36, alignments: [6, 26] },
];

const FORMAT_INFO_MASK_0_M = 0x5412 ^ 0x5412;

function selectSpec(byteLength: number): VersionSpec {
  for (const spec of VERSION_SPECS) {
    if (byteLength + 2 <= spec.dataCodewords) {
      return spec;
    }
  }
  return VERSION_SPECS[VERSION_SPECS.length - 1]!;
}

function encodeBytePayload(bytes: Uint8Array, dataCodewords: number): number[] {
  const bits: number[] = [];
  const pushBits = (value: number, length: number) => {
    for (let bit = length - 1; bit >= 0; bit -= 1) {
      bits.push((value >>> bit) & 1);
    }
  };

  pushBits(0b0100, 4);
  const usableLength = Math.min(bytes.length, Math.max(0, dataCodewords - 2));
  pushBits(usableLength, 8);
  for (let i = 0; i < usableLength; i += 1) {
    pushBits(bytes[i]!, 8);
  }

  const maxBits = dataCodewords * 8;
  const terminator = Math.min(4, maxBits - bits.length);
  pushBits(0, terminator);
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) {
      byte = (byte << 1) | (bits[i + j] ?? 0);
    }
    codewords.push(byte);
  }

  const padBytes = [0xec, 0x11];
  let padIndex = 0;
  while (codewords.length < dataCodewords) {
    codewords.push(padBytes[padIndex % 2]!);
    padIndex += 1;
  }

  return codewords;
}

function placeFinder(grid: number[][], reserved: boolean[][], startRow: number, startCol: number): void {
  const size = grid.length;
  for (let r = -1; r <= 7; r += 1) {
    for (let c = -1; c <= 7; c += 1) {
      const row = startRow + r;
      const col = startCol + c;
      if (row < 0 || row >= size || col < 0 || col >= size) {
        continue;
      }
      const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
      const inRing = r === 0 || r === 6 || c === 0 || c === 6;
      const inCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      grid[row]![col] = inOuter && (inRing || inCenter) ? 1 : 0;
      reserved[row]![col] = true;
    }
  }
}

function placeAlignment(grid: number[][], reserved: boolean[][], centerRow: number, centerCol: number): void {
  for (let r = -2; r <= 2; r += 1) {
    for (let c = -2; c <= 2; c += 1) {
      const dark = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
      grid[centerRow + r]![centerCol + c] = dark ? 1 : 0;
      reserved[centerRow + r]![centerCol + c] = true;
    }
  }
}

function encodeFormatInfo(maskId: number): number {
  const ecLevelM = 0b00;
  const raw = (ecLevelM << 3) | maskId;
  let value = raw << 10;
  const generator = 0b10100110111;
  for (let bit = 14; bit >= 10; bit -= 1) {
    if ((value >>> bit) & 1) {
      value ^= generator << (bit - 10);
    }
  }
  return ((raw << 10) | value) ^ 0b101010000010010;
}

function placeFormatBits(grid: number[][], reserved: boolean[][], formatBits: number): void {
  const size = grid.length;
  for (let i = 0; i <= 5; i += 1) {
    const bit = (formatBits >>> i) & 1;
    grid[8]![i] = bit;
    reserved[8]![i] = true;
    grid[size - 1 - i]![8] = bit;
    reserved[size - 1 - i]![8] = true;
  }

  const bit6 = (formatBits >>> 6) & 1;
  grid[8]![7] = bit6;
  reserved[8]![7] = true;
  grid[size - 7]![8] = bit6;
  reserved[size - 7]![8] = true;

  const bit7 = (formatBits >>> 7) & 1;
  grid[8]![8] = bit7;
  reserved[8]![8] = true;
  grid[8]![size - 8] = bit7;
  reserved[8]![size - 8] = true;

  const bit8 = (formatBits >>> 8) & 1;
  grid[7]![8] = bit8;
  reserved[7]![8] = true;
  grid[8]![size - 7] = bit8;
  reserved[8]![size - 7] = true;

  for (let i = 9; i < 15; i += 1) {
    const bit = (formatBits >>> i) & 1;
    grid[14 - i]![8] = bit;
    reserved[14 - i]![8] = true;
    grid[8]![size - 15 + i] = bit;
    reserved[8]![size - 15 + i] = true;
  }

  grid[size - 8]![8] = 1;
  reserved[size - 8]![8] = true;
}

function maskBit(maskId: number, row: number, col: number): boolean {
  switch (maskId) {
    case 0: return (row + col) % 2 === 0;
    case 1: return row % 2 === 0;
    case 2: return col % 3 === 0;
    case 3: return (row + col) % 3 === 0;
    case 4: return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    default: return ((row * col) % 2) + ((row * col) % 3) === 0;
  }
}

function computePenalty(grid: readonly (readonly number[])[]): number {
  const size = grid.length;
  let penalty = 0;

  for (let r = 0; r < size; r += 1) {
    let run = 1;
    for (let c = 1; c < size; c += 1) {
      if (grid[r]![c] === grid[r]![c - 1]) {
        run += 1;
      } else {
        if (run >= 5) {
          penalty += 3 + (run - 5);
        }
        run = 1;
      }
    }
    if (run >= 5) {
      penalty += 3 + (run - 5);
    }
  }

  for (let c = 0; c < size; c += 1) {
    let run = 1;
    for (let r = 1; r < size; r += 1) {
      if (grid[r]![c] === grid[r - 1]![c]) {
        run += 1;
      } else {
        if (run >= 5) {
          penalty += 3 + (run - 5);
        }
        run = 1;
      }
    }
    if (run >= 5) {
      penalty += 3 + (run - 5);
    }
  }

  return penalty;
}

export function buildQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec = selectSpec(bytes.length);
  const data = encodeBytePayload(bytes, spec.dataCodewords);
  const ec = computeRsRemainder(data, spec.ecCodewords);
  const allBytes = [...data, ...ec];
  const size = spec.size;

  const baseGrid = Array.from({ length: size }, () => Array<number>(size).fill(0));
  const reserved = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  placeFinder(baseGrid, reserved, 0, 0);
  placeFinder(baseGrid, reserved, 0, size - 7);
  placeFinder(baseGrid, reserved, size - 7, 0);

  for (let i = 8; i < size - 8; i += 1) {
    const bit = i % 2 === 0 ? 1 : 0;
    baseGrid[6]![i] = bit;
    reserved[6]![i] = true;
    baseGrid[i]![6] = bit;
    reserved[i]![6] = true;
  }

  for (const row of spec.alignments) {
    for (const col of spec.alignments) {
      if (reserved[row]![col]) {
        continue;
      }
      placeAlignment(baseGrid, reserved, row, col);
    }
  }

  placeFormatBits(baseGrid, reserved, FORMAT_INFO_MASK_0_M);

  const bitStream: number[] = [];
  for (const byte of allBytes) {
    for (let bit = 7; bit >= 0; bit -= 1) {
      bitStream.push((byte >>> bit) & 1);
    }
  }

  let bestGrid: number[][] | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let maskId = 0; maskId < 6; maskId += 1) {
    const candidate = baseGrid.map((row) => [...row]);
    placeFormatBits(candidate, reserved, encodeFormatInfo(maskId));

    let bitIndex = 0;
    let upward = true;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) {
        col -= 1;
      }
      for (let step = 0; step < size; step += 1) {
        const row = upward ? size - 1 - step : step;
        for (const offset of [0, -1]) {
          const targetCol = col + offset;
          if (reserved[row]![targetCol]) {
            continue;
          }
          const rawBit = bitStream[bitIndex] ?? 0;
          bitIndex += 1;
          candidate[row]![targetCol] = rawBit ^ (maskBit(maskId, row, targetCol) ? 1 : 0);
        }
      }
      upward = !upward;
    }

    const score = computePenalty(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestGrid = candidate;
    }
  }

  return (bestGrid ?? baseGrid).map((row) => row.map((cell) => cell === 1));
}
