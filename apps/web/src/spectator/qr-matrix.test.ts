import { describe, expect, it } from 'vitest';
import { buildQrMatrix } from './qr-matrix';

function hasFinderAt(matrix: readonly (readonly boolean[])[], startRow: number, startCol: number): boolean {
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 7; col += 1) {
      const isBorder = row === 0 || row === 6 || col === 0 || col === 6;
      const isCenter = row >= 2 && row <= 4 && col >= 2 && col <= 4;
      const expected = isBorder || isCenter;
      if (matrix[startRow + row]?.[startCol + col] !== expected) {
        return false;
      }
    }
  }
  return true;
}

describe('qr-matrix', () => {
  it('generates a deterministic square matrix with all three finder patterns', () => {
    const url = 'http://localhost:5173/play';
    const matrixA = buildQrMatrix(url);
    const matrixB = buildQrMatrix(url);

    expect(matrixA).toEqual(matrixB);
    expect(matrixA.length).toBeGreaterThanOrEqual(25);
    expect((matrixA.length - 17) % 4).toBe(0);
    for (const row of matrixA) {
      expect(row.length).toBe(matrixA.length);
    }

    const size = matrixA.length;
    expect(hasFinderAt(matrixA, 0, 0)).toBe(true);
    expect(hasFinderAt(matrixA, 0, size - 7)).toBe(true);
    expect(hasFinderAt(matrixA, size - 7, 0)).toBe(true);
  });

  it('scales cleanly for short paths and longer booth URLs', () => {
    const shortMatrix = buildQrMatrix('/play');
    const longMatrix = buildQrMatrix('https://booth.jetbrains.example/play?event=hackathon-2026');

    expect(shortMatrix.length).toBe(21);
    expect(longMatrix.length).toBeGreaterThanOrEqual(29);
  });
});
