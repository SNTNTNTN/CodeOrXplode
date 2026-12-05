import { describe, expect, it } from 'vitest';
import {
  validateEventSettings,
  validateNewEventName,
  validateRewardPolicyUpdate,
} from './settings-validation';

describe('settings-validation', () => {
  it('validates unique non-empty event names', () => {
    expect(validateNewEventName('', ['Demo'])).toBe('Event name is required');
    expect(validateNewEventName('  demo ', ['Demo'])).toBe('An event with this name already exists');
    expect(validateNewEventName('Day 2 Finals', ['Demo'])).toBeNull();
  });

  it('validates event settings fields and bounds', () => {
    const valid = validateEventSettings(
      {
        eventName: 'BoothBait Day 1',
        durationMs: 180_000,
        difficulty: 'normal',
        activeModuleTypes: ['function-shooter'],
        moduleCount: 4,
        maxStrikes: 3,
        strikePenaltyMs: 15_000,
        acceptingSessions: true,
      },
      ['Other Event'],
    );
    expect(valid).toEqual({});

    const invalid = validateEventSettings(
      {
        eventName: 'Other Event',
        durationMs: 5_000,
        difficulty: 'normal',
        activeModuleTypes: [],
        moduleCount: 0,
        maxStrikes: 20,
        strikePenaltyMs: -1000,
        acceptingSessions: true,
      },
      ['Other Event'],
    );
    expect(invalid.eventName).toBeDefined();
    expect(invalid.durationMs).toBeDefined();
    expect(invalid.activeModuleTypes).toBeDefined();
    expect(invalid.moduleCount).toBeDefined();
    expect(invalid.maxStrikes).toBeDefined();
    expect(invalid.strikePenaltyMs).toBeDefined();
  });

  it('validates reward policy configuration updates', () => {
    const valid = validateRewardPolicyUpdate({
      eventDurationMs: 24 * 60 * 60 * 1000,
      totalWindows: 6,
      items: [
        {
          rewardId: 'rew-kodee',
          initialStock: 12,
          thresholdDescription: 'Top score in window',
          enabled: true,
        },
      ],
    });
    expect(valid).toEqual({});

    const invalid = validateRewardPolicyUpdate({
      eventDurationMs: 0,
      totalWindows: 0,
      items: [
        {
          rewardId: 'rew-kodee',
          initialStock: -3,
          thresholdDescription: '   ',
          enabled: true,
        },
      ],
    });
    expect(invalid.eventDurationMs).toBeDefined();
    expect(invalid.totalWindows).toBeDefined();
    expect(invalid['stock:rew-kodee']).toBeDefined();
    expect(invalid['threshold:rew-kodee']).toBeDefined();
  });
});
