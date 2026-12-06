import type { DraftEventSettings, RewardPolicyUpdate } from './booth-contract';

export const MIN_DURATION_MS = 30_000;
export const MAX_DURATION_MS = 600_000;
export const MIN_MODULE_COUNT = 1;
export const MAX_MODULE_COUNT = 6;
export const MIN_MAX_STRIKES = 1;
export const MAX_MAX_STRIKES = 10;
export const MAX_STRIKE_PENALTY_MS = 120_000;
export const MIN_EVENT_DURATION_HOURS = 1;
export const MAX_EVENT_DURATION_HOURS = 168;
export const MIN_REWARD_WINDOWS = 1;
export const MAX_REWARD_WINDOWS = 48;

export type ValidationErrors = Readonly<Record<string, string>>;

export function validateNewEventName(
  eventName: string,
  existingEventNames: readonly string[],
): string | null {
  const trimmed = eventName.trim();
  if (!trimmed) {
    return 'Event name is required';
  }
  const normalized = trimmed.toLowerCase();
  const duplicate = existingEventNames.some((existing) => existing.trim().toLowerCase() === normalized);
  if (duplicate) {
    return 'An event with this name already exists';
  }
  return null;
}

export function validateEventSettings(
  settings: Omit<DraftEventSettings, 'eventId'>,
  otherEventNames: readonly string[] = [],
): ValidationErrors {
  const errors: Record<string, string> = {};

  const nameError = validateNewEventName(settings.eventName, otherEventNames);
  if (nameError) {
    errors.eventName = nameError;
  }

  if (
    !Number.isFinite(settings.durationMs) ||
    settings.durationMs < MIN_DURATION_MS ||
    settings.durationMs > MAX_DURATION_MS
  ) {
    errors.durationMs = `Duration must be between ${MIN_DURATION_MS / 1000}s and ${MAX_DURATION_MS / 1000}s`;
  }

  if (
    !Number.isInteger(settings.moduleCount) ||
    settings.moduleCount < MIN_MODULE_COUNT ||
    settings.moduleCount > MAX_MODULE_COUNT
  ) {
    errors.moduleCount = `Module count must be an integer between ${MIN_MODULE_COUNT} and ${MAX_MODULE_COUNT}`;
  }

  if (settings.activeModuleTypes.length === 0) {
    errors.activeModuleTypes = 'Select at least one active module';
  } else if (
    Number.isInteger(settings.moduleCount) &&
    settings.moduleCount >= MIN_MODULE_COUNT &&
    settings.activeModuleTypes.length < settings.moduleCount
  ) {
    errors.activeModuleTypes = `Enable at least ${settings.moduleCount} active modules to match Modules per Round`;
  }

  if (
    !Number.isInteger(settings.maxStrikes) ||
    settings.maxStrikes < MIN_MAX_STRIKES ||
    settings.maxStrikes > MAX_MAX_STRIKES
  ) {
    errors.maxStrikes = `Max strikes must be an integer between ${MIN_MAX_STRIKES} and ${MAX_MAX_STRIKES}`;
  }

  if (
    !Number.isFinite(settings.strikePenaltyMs) ||
    settings.strikePenaltyMs < 0 ||
    settings.strikePenaltyMs > MAX_STRIKE_PENALTY_MS
  ) {
    errors.strikePenaltyMs = `Strike penalty must be between 0s and ${MAX_STRIKE_PENALTY_MS / 1000}s`;
  }

  return errors;
}

export function validateRewardPolicyUpdate(update: RewardPolicyUpdate): ValidationErrors {
  const errors: Record<string, string> = {};
  const durationHours = update.eventDurationMs / (60 * 60 * 1000);

  if (
    !Number.isFinite(durationHours) ||
    durationHours < MIN_EVENT_DURATION_HOURS ||
    durationHours > MAX_EVENT_DURATION_HOURS
  ) {
    errors.eventDurationMs = `Event duration must be between ${MIN_EVENT_DURATION_HOURS}h and ${MAX_EVENT_DURATION_HOURS}h`;
  }

  if (
    !Number.isInteger(update.totalWindows) ||
    update.totalWindows < MIN_REWARD_WINDOWS ||
    update.totalWindows > MAX_REWARD_WINDOWS
  ) {
    errors.totalWindows = `Window count must be an integer between ${MIN_REWARD_WINDOWS} and ${MAX_REWARD_WINDOWS}`;
  }

  for (const item of update.items) {
    if (!Number.isInteger(item.initialStock) || item.initialStock < 0) {
      errors[`stock:${item.rewardId}`] = 'Initial stock must be a non-negative integer';
    }
    if (!item.thresholdDescription.trim()) {
      errors[`threshold:${item.rewardId}`] = 'Threshold rule description is required';
    }
  }

  return errors;
}
