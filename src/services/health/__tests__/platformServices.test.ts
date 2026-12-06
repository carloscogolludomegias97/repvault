/* eslint-disable import/first */
// jest.setup.js mockea `platformService` y, con defaultPlatform 'ios', el mock recae sobre el .ios.ts.
jest.unmock('../platformService.ios');
jest.mock('@kingstinct/react-native-healthkit', () => ({
  AuthorizationStatus: { notDetermined: 0, sharingDenied: 1, sharingAuthorized: 2 },
  WorkoutActivityType: { traditionalStrengthTraining: 50 },
  isHealthDataAvailableAsync: jest.fn(),
  authorizationStatusFor: jest.fn(),
  requestAuthorization: jest.fn(),
  saveWorkoutSample: jest.fn(),
  getMostRecentQuantitySample: jest.fn(),
}));
jest.mock('react-native-health-connect', () => ({
  SdkAvailabilityStatus: { SDK_AVAILABLE: 3 },
  ExerciseType: { STRENGTH_TRAINING: 70 },
  getSdkStatus: jest.fn(),
  initialize: jest.fn(),
  getGrantedPermissions: jest.fn(),
  requestPermission: jest.fn(),
  insertRecords: jest.fn(),
  readRecords: jest.fn(),
}));

import { platformHealthService as android } from '../platformService.android';
import { platformHealthService as ios } from '../platformService.ios';

describe('platformService por plataforma', () => {
  it('iOS exporta HealthKit y Android exporta Health Connect', () => {
    expect(ios.getPlatform()).toBe('apple_health');
    expect(android.getPlatform()).toBe('health_connect');
  });
});
