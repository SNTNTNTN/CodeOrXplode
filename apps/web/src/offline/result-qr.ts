import { encode } from 'uqr';
import { MAX_QR_PAYLOAD_BYTES, payloadBytes } from './result-payload.js';

export const RESULT_QR_BORDER = 2;

export function buildResultQrMatrix(payload: string): boolean[][] {
  if (payloadBytes(payload) > MAX_QR_PAYLOAD_BYTES) {
    throw new RangeError(`QR payload is larger than ${MAX_QR_PAYLOAD_BYTES} bytes`);
  }
  return encode(payload, { ecc: 'L', border: RESULT_QR_BORDER }).data;
}

export function qrMatrixToPath(matrix: readonly (readonly boolean[])[]): string {
  return matrix
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
    .join('');
}
