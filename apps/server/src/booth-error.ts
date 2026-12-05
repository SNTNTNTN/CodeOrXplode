export type BoothErrorCode =
  | 'INVALID_INPUT'
  | 'NOT_FOUND'
  | 'UNAUTHORIZED'
  | 'CONFLICT'
  | 'DUPLICATE_CLAIM'
  | 'NOT_ELIGIBLE'
  | 'REWARD_UNAVAILABLE';

export const STATUS_BY_BOOTH_ERROR: Record<BoothErrorCode, number> = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  CONFLICT: 409,
  DUPLICATE_CLAIM: 409,
  NOT_ELIGIBLE: 403,
  REWARD_UNAVAILABLE: 409,
};

export class BoothError extends Error {
  constructor(
    readonly code: BoothErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'BoothError';
  }
}
