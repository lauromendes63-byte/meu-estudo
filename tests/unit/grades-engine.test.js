import { describe, expect, it } from 'vitest';
import {
  buildPresetAssessments,
  computeAbsenceStatus,
  computeModuleGrades,
  computeSemesterSummary,
  formatGrade,
  parseDecimalInput
} from '../../src/domain/grades-engine.js';

describe('grades-engine', () => {
  it('parses decimal inputs with comma or dot cleanly', () => {
    expect(parseDecimalInput('8,5')).toBe(8.5);
    expect(parseDecimalInput('9.25')).toBe(9.25);
    expect(parseDecimalInput('  ')).toBeNull();
    expect(parseDecimalInput(null)).toBeNull();
    expect(formatGrade(8.46)).toBe('8,5');
    expect(formatGrade(null)).toBe('—');
  });

  it('computes soma até 10 projections accurately (P1 + P2 + OSCE)', () => {
    const grading = {
      gradeMode: 'soma',
      absences: 2,
      maxAbsences: 6,
      assessments: [
        { id: 'p1', name: 'Prova 1', score: 3.4, maxPoints: 4.0 },
        { id: 'p2', name: 'Prova 2', score: 3.6, maxPoints: 4.0 },
        { id: 'osce', name: 'OSCE', score: null, maxPoints: 2.0 }
      ]
    };

    const st = computeModuleGrades(grading);
    expect(st.displayScore).toBeCloseTo(7.0, 2);
    expect(st.concept.key).toBe('bom');
    expect(st.targets[0].status).toBe('need');
    expect(st.targets[0].main).toBe('2,0 / 2,0');
    expect(st.targets[1].status).toBe('done');
    expect(st.targets[2].status).toBe('done');

    // Live simulation override
    const sim = computeModuleGrades(grading, { id: 'osce', score: 2.0 });
    expect(sim.displayScore).toBeCloseTo(9.0, 2);
    expect(sim.concept.key).toBe('exc');
  });

  it('computes weighted average (média ponderada) projections accurately', () => {
    const grading = {
      gradeMode: 'ponderada',
      assessments: [
        { id: 'p1', name: 'Prova 1', score: 8.5, weight: 40 },
        { id: 'p2', name: 'Prova 2', score: null, weight: 40 },
        { id: 'sem', name: 'Seminário', score: 9.5, weight: 20 }
      ]
    };

    const st = computeModuleGrades(grading);
    // Weighted done = (8.5*40 + 9.5*20) / 60 = 530 / 60 = 8.833...
    expect(st.displayScore).toBeCloseTo(8.83, 2);
    // Need for 9.0 across weight 100: (900 - 530) / 40 = 9.25 -> "9,3"
    expect(st.targets[0].status).toBe('need');
    expect(st.targets[0].main).toBe('9,3');
    // Need for 7.0: (700 - 530) / 40 = 4.25 -> "4,3"
    expect(st.targets[1].status).toBe('need');
    expect(st.targets[1].main).toBe('4,3');
  });

  it('computes simple average (média simples) and detects unattainable targets', () => {
    const grading = {
      gradeMode: 'simples',
      assessments: [
        { id: 'p1', name: 'Prova 1', score: 6.0 },
        { id: 'p2', name: 'Prova 2', score: null }
      ]
    };

    const st = computeModuleGrades(grading);
    expect(st.displayScore).toBeCloseTo(6.0, 2);
    expect(st.maxPossible).toBeCloseTo(8.0, 2);
    expect(st.targets[0].status).toBe('impossible');
    expect(st.targets[1].status).toBe('need');
    expect(st.targets[1].main).toBe('8,0');
  });

  it('formats free, ok, warning, and over-limit absences cleanly without duplicate words', () => {
    expect(computeAbsenceStatus({ absences: 1, maxAbsences: null })).toMatchObject({
      level: 'free',
      short: '1',
      full: '1 falta'
    });
    expect(computeAbsenceStatus({ absences: 0, maxAbsences: null })).toMatchObject({
      level: 'free',
      full: '0 faltas'
    });
    expect(computeAbsenceStatus({ absences: 2, maxAbsences: 6 })).toMatchObject({
      level: 'ok',
      short: '2/6',
      full: '2/6 faltas'
    });
    expect(computeAbsenceStatus({ absences: 4, maxAbsences: 5 })).toMatchObject({
      level: 'warn',
      short: '4/5',
      full: '4/5 faltas'
    });
    expect(computeAbsenceStatus({ absences: 5, maxAbsences: 5 })).toMatchObject({
      level: 'over',
      short: '5/5',
      full: '5/5 faltas'
    });
  });

  it('builds presets and computes semester summary across modules', () => {
    const preset = buildPresetAssessments('p1p2osce');
    expect(preset.gradeMode).toBe('soma');
    expect(preset.assessments).toHaveLength(3);

    const summary = computeSemesterSummary([
      {
        id: 'm1',
        name: 'Orto',
        grading: {
          gradeMode: 'simples',
          absences: 4,
          maxAbsences: 5,
          assessments: [{ id: 'a1', name: 'P1', score: 9.0 }]
        }
      },
      {
        id: 'm2',
        name: 'Neuro',
        grading: {
          gradeMode: 'simples',
          absences: 1,
          maxAbsences: null,
          assessments: [{ id: 'a2', name: 'P1', score: 7.0 }]
        }
      }
    ]);

    expect(summary.average).toBeCloseTo(8.0, 2);
    expect(summary.totalAbsences).toBe(5);
    expect(summary.alertCount).toBe(1);
  });
});
