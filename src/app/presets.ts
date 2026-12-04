import { Cycle } from './types';

// Fichas de treino pré-configuradas baseadas no PDF original
export const PRESET_TEMPLATES: Omit<Cycle, 'user_id' | 'created_at'>[] = [
  {
    id: 'preset-cutting',
    name: 'Hipertrofia (Cutting)',
    description: 'Foco em manter massa muscular e maximizar a definição.',
    weeks: 8,
    days: [
      {
        id: 'cut-ua',
        name: 'Upper A',
        exercises: [
          { id: 'cut-ua-1', name: 'Supino reto barra', sets: 4, repsTarget: '6-8' },
          { id: 'cut-ua-2', name: 'Barra fixa com peso', sets: 4, repsTarget: '6-10' },
          { id: 'cut-ua-3', name: 'Supino inclinado halteres', sets: 3, repsTarget: '8-12' },
          { id: 'cut-ua-4', name: 'Remada apoiada', sets: 3, repsTarget: '8-12' },
          { id: 'cut-ua-5', name: 'Elevação lateral', sets: 4, repsTarget: '10-20' },
          { id: 'cut-ua-6', name: 'Tríceps', sets: 3, repsTarget: '8-15' },
          { id: 'cut-ua-7', name: 'Rosca direta', sets: 3, repsTarget: '8-15' },
        ],
      },
      {
        id: 'cut-la',
        name: 'Lower A',
        exercises: [
          { id: 'cut-la-1', name: 'Agachamento livre', sets: 4, repsTarget: '5-8' },
          { id: 'cut-la-2', name: 'Stiff / RDL', sets: 4, repsTarget: '6-10' },
          { id: 'cut-la-3', name: 'Leg Press', sets: 3, repsTarget: '10-15' },
          { id: 'cut-la-4', name: 'Mesa flexora', sets: 3, repsTarget: '10-15' },
          { id: 'cut-la-5', name: 'Panturrilha em pé', sets: 5, repsTarget: '8-15' },
          { id: 'cut-la-6', name: 'Abdômen', sets: 4, repsTarget: '15-20' },
        ],
      },
      {
        id: 'cut-ub',
        name: 'Upper B',
        exercises: [
          { id: 'cut-ub-1', name: 'Supino inclinado barra', sets: 4, repsTarget: '6-10' },
          { id: 'cut-ub-2', name: 'Remada curvada', sets: 4, repsTarget: '6-10' },
          { id: 'cut-ub-3', name: 'Desenvolvimento', sets: 3, repsTarget: '8-12' },
          { id: 'cut-ub-4', name: 'Puxada alta', sets: 3, repsTarget: '8-12' },
          { id: 'cut-ub-5', name: 'Crucifixo máquina/cabo', sets: 3, repsTarget: '10-15' },
          { id: 'cut-ub-6', name: 'Elevação lateral', sets: 4, repsTarget: '10-20' },
          { id: 'cut-ub-7', name: 'Tríceps', sets: 3, repsTarget: '8-15' },
          { id: 'cut-ub-8', name: 'Rosca inclinada', sets: 3, repsTarget: '8-15' },
        ],
      },
      {
        id: 'cut-lb',
        name: 'Lower B',
        exercises: [
          { id: 'cut-lb-1', name: 'Hack Squat ou Front Squat', sets: 4, repsTarget: '6-10' },
          { id: 'cut-lb-2', name: 'Terra romeno', sets: 3, repsTarget: '6-10' },
          { id: 'cut-lb-3', name: 'Afundo Búlgaro', sets: 3, repsTarget: '8-12' },
          { id: 'cut-lb-4', name: 'Flexora', sets: 3, repsTarget: '10-15' },
          { id: 'cut-lb-5', name: 'Panturrilha sentado', sets: 5, repsTarget: '10-20' },
          { id: 'cut-lb-6', name: 'Abdômen', sets: 4, repsTarget: '15-20' },
        ],
      },
    ],
  },
  {
    id: 'preset-powerbuilding',
    name: 'Powerbuilding (Bulking)',
    description: 'Foco híbrido: Força nos compostos e hipertrofia estética nos isoladores.',
    weeks: 10,
    days: [
      {
        id: 'pb-ua',
        name: 'Upper A (Força)',
        exercises: [
          { id: 'pb-ua-1', name: 'Supino reto', sets: 5, repsTarget: '3-5' },
          { id: 'pb-ua-2', name: 'Barra fixa com peso', sets: 5, repsTarget: '3-5' },
          { id: 'pb-ua-3', name: 'Supino inclinado', sets: 3, repsTarget: '6-8' },
          { id: 'pb-ua-4', name: 'Remada', sets: 3, repsTarget: '6-8' },
          { id: 'pb-ua-5', name: 'Elevação lateral', sets: 3, repsTarget: '12-15' },
        ],
      },
      {
        id: 'pb-la',
        name: 'Lower A (Força)',
        exercises: [
          { id: 'pb-la-1', name: 'Agachamento', sets: 5, repsTarget: '3-5' },
          { id: 'pb-la-2', name: 'Terra romeno', sets: 4, repsTarget: '5-8' },
          { id: 'pb-la-3', name: 'Leg Press', sets: 3, repsTarget: '8-10' },
          { id: 'pb-la-4', name: 'Panturrilha', sets: 4, repsTarget: '10-15' },
        ],
      },
      {
        id: 'pb-ub',
        name: 'Upper B (Hipertrofia)',
        exercises: [
          { id: 'pb-ub-1', name: 'Supino inclinado', sets: 4, repsTarget: '8-12' },
          { id: 'pb-ub-2', name: 'Puxada alta', sets: 4, repsTarget: '8-12' },
          { id: 'pb-ub-3', name: 'Desenvolvimento', sets: 3, repsTarget: '8-12' },
          { id: 'pb-ub-4', name: 'Remada', sets: 3, repsTarget: '8-12' },
          { id: 'pb-ub-5', name: 'Bíceps', sets: 4, repsTarget: '10-15' },
          { id: 'pb-ub-6', name: 'Tríceps', sets: 4, repsTarget: '10-15' },
        ],
      },
      {
        id: 'pb-lb',
        name: 'Lower B (Hipertrofia)',
        exercises: [
          { id: 'pb-lb-1', name: 'Hack squat', sets: 4, repsTarget: '8-12' },
          { id: 'pb-lb-2', name: 'Stiff', sets: 4, repsTarget: '8-12' },
          { id: 'pb-lb-3', name: 'Afundo búlgaro', sets: 3, repsTarget: '10-12' },
          { id: 'pb-lb-4', name: 'Flexora', sets: 3, repsTarget: '10-15' },
          { id: 'pb-lb-5', name: 'Panturrilha', sets: 5, repsTarget: '10-20' },
        ],
      },
    ],
  },
];
