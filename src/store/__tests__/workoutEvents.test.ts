import { clearWorkoutSavedListenersForTesting, emitWorkoutSaved, onWorkoutSaved } from '@/store/workoutEvents';

afterEach(() => clearWorkoutSavedListenersForTesting());

describe('workoutEvents', () => {
  it('notifica a los listeners y permite desuscribirse', () => {
    const a = jest.fn();
    const off = onWorkoutSaved(a);
    emitWorkoutSaved('s1');
    off();
    emitWorkoutSaved('s2');
    expect(a).toHaveBeenCalledTimes(1);
    expect(a).toHaveBeenCalledWith('s1');
  });

  it('un listener que lanza no impide a los demás ni propaga el error', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const b = jest.fn();
    onWorkoutSaved(() => {
      throw new Error('boom');
    });
    onWorkoutSaved(b);
    expect(() => emitWorkoutSaved('s1')).not.toThrow();
    expect(b).toHaveBeenCalledWith('s1');
    warn.mockRestore();
  });
});
