import { encode } from 'uqr';

export function buildQrMatrix(text: string): boolean[][] {
  return encode(text, { ecc: 'M', border: 0 }).data;
}
