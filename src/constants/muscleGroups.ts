import { MUSCLE_GROUPS, type MuscleGroup } from '@/db/schema';

export { MUSCLE_GROUPS };

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: 'Pecho',
  back: 'Espalda',
  legs: 'Piernas',
  shoulders: 'Hombros',
  arms: 'Brazos',
  core: 'Core',
  full_body: 'Cuerpo completo',
  cardio: 'Cardio',
};

export function getMuscleGroupLabel(group: string): string {
  return (MUSCLE_GROUP_LABELS as Record<string, string>)[group] ?? group;
}
