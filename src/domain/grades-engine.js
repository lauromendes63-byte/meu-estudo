export const GRADE_MODES = ['simples', 'ponderada', 'soma'];

export const GRADE_MODE_LABELS = {
  simples: 'Média simples',
  ponderada: 'Média ponderada',
  soma: 'Soma até 10'
};

export const CONCEPT_TARGETS = [
  { key: 'exc', label: 'Excelente', min: 9.0 },
  { key: 'bom', label: 'Bom', min: 7.0 },
  { key: 'reg', label: 'Regular', min: 5.0 }
];

export const GRADE_PRESETS = [
  {
    id: 'single',
    label: '1 Prova',
    gradeMode: 'simples',
    assessments: [{ name: 'Prova única', maxPoints: 10, weight: 100 }]
  },
  {
    id: 'two',
    label: '2 Provas',
    gradeMode: 'simples',
    assessments: [
      { name: 'Prova 1', maxPoints: 5, weight: 50 },
      { name: 'Prova 2', maxPoints: 5, weight: 50 }
    ]
  },
  {
    id: 'p1p2osce',
    label: 'P1 + P2 + OSCE',
    gradeMode: 'soma',
    assessments: [
      { name: 'Prova 1', maxPoints: 4, weight: 40 },
      { name: 'Prova 2', maxPoints: 4, weight: 40 },
      { name: 'OSCE', maxPoints: 2, weight: 20 }
    ]
  },
  {
    id: 'three',
    label: '3 Provas',
    gradeMode: 'simples',
    assessments: [
      { name: 'Prova 1', maxPoints: 3.3, weight: 33.3 },
      { name: 'Prova 2', maxPoints: 3.3, weight: 33.3 },
      { name: 'Prova 3', maxPoints: 3.4, weight: 33.4 }
    ]
  }
];

function makeAssessmentId(idx = 0) {
  return `a_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
}

export function parseDecimalInput(raw) {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function formatGrade(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const rounded = Math.round(Number(value) * 10) / 10;
  return rounded.toFixed(1).replace('.', ',');
}

export function normalizeAssessment(raw, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const scoreRaw = parseDecimalInput(raw.score);
  const maxPtsRaw = parseDecimalInput(raw.maxPoints);
  const weightRaw = parseDecimalInput(raw.weight);

  return {
    id: raw.id ? String(raw.id) : makeAssessmentId(idx),
    name: String(raw.name || `Avaliação ${idx + 1}`).trim() || `Avaliação ${idx + 1}`,
    score: scoreRaw !== null && scoreRaw >= 0 ? Math.round(scoreRaw * 100) / 100 : null,
    maxPoints: maxPtsRaw !== null && maxPtsRaw > 0 ? Math.round(maxPtsRaw * 100) / 100 : 5,
    weight: weightRaw !== null && weightRaw > 0 ? Math.round(weightRaw * 100) / 100 : 1
  };
}

export function normalizeModuleGrading(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const gradeMode = GRADE_MODES.includes(src.gradeMode) ? src.gradeMode : 'simples';
  const absencesRaw = parseInt(src.absences, 10);
  const absences = Number.isFinite(absencesRaw) && absencesRaw > 0 ? absencesRaw : 0;
  const maxAbsRaw = parseInt(src.maxAbsences, 10);
  const maxAbsences = Number.isFinite(maxAbsRaw) && maxAbsRaw > 0 ? maxAbsRaw : null;
  const assessments = Array.isArray(src.assessments)
    ? src.assessments.map((a, idx) => normalizeAssessment(a, idx)).filter(Boolean)
    : [];

  return {
    gradeMode,
    absences,
    maxAbsences,
    assessments
  };
}

export function buildPresetAssessments(presetId) {
  const preset = GRADE_PRESETS.find((p) => p.id === presetId) || GRADE_PRESETS[1];
  return {
    gradeMode: preset.gradeMode,
    assessments: preset.assessments.map((item, idx) => ({
      id: makeAssessmentId(idx),
      name: item.name,
      score: null,
      maxPoints: item.maxPoints,
      weight: item.weight
    }))
  };
}

export function getConceptForScore(score) {
  if (score === null || score === undefined || Number.isNaN(Number(score))) {
    return { key: 'none', label: 'Sem nota', pillClass: 'concept-pill--neutral', colorVar: 'var(--ink-muted)' };
  }
  const val = Number(score);
  if (val >= 9.0) {
    return { key: 'exc', label: 'Excelente', pillClass: 'concept-pill--exc', colorVar: 'var(--grade-exc)' };
  }
  if (val >= 7.0) {
    return { key: 'bom', label: 'Bom', pillClass: 'concept-pill--bom', colorVar: 'var(--grade-bom)' };
  }
  if (val >= 5.0) {
    return { key: 'reg', label: 'Regular', pillClass: 'concept-pill--reg', colorVar: 'var(--grade-reg)' };
  }
  return { key: 'ins', label: 'Insuficiente', pillClass: 'concept-pill--ins', colorVar: 'var(--danger)' };
}

export function computeAbsenceStatus(modOrGrading) {
  const g = modOrGrading?.grading ? modOrGrading.grading : normalizeModuleGrading(modOrGrading);
  const absences = Math.max(0, Number(g.absences) || 0);
  const maxAbsences = g.maxAbsences && g.maxAbsences > 0 ? Number(g.maxAbsences) : null;
  const unit = absences === 1 ? 'falta' : 'faltas';

  if (!maxAbsences) {
    return {
      absences,
      maxAbsences: null,
      level: 'free',
      short: String(absences),
      full: `${absences} ${unit}`,
      sub: 'Sem limite definido',
      ratio: 0
    };
  }

  const remaining = maxAbsences - absences;
  const ratio = Math.min(1, absences / maxAbsences);
  const short = `${absences}/${maxAbsences}`;
  const full = `${short} faltas`;

  if (absences >= maxAbsences) {
    const overMsg = absences > maxAbsences ? `Excedeu em ${absences - maxAbsences}` : 'No limite';
    return {
      absences,
      maxAbsences,
      level: 'over',
      short,
      full,
      sub: overMsg,
      ratio: 1
    };
  }

  if (remaining <= 1 || ratio >= 0.75) {
    return {
      absences,
      maxAbsences,
      level: 'warn',
      short,
      full,
      sub: remaining === 1 ? 'Só 1 restante' : `Só ${remaining} restantes`,
      ratio
    };
  }

  return {
    absences,
    maxAbsences,
    level: 'ok',
    short,
    full,
    sub: `${remaining} restantes`,
    ratio
  };
}

export function computeModuleGrades(modOrGrading, simOverride = null) {
  const g = modOrGrading?.grading ? normalizeModuleGrading(modOrGrading.grading) : normalizeModuleGrading(modOrGrading);
  const list = g.assessments;

  if (list.length === 0) {
    return {
      gradeMode: g.gradeMode,
      hasAssessments: false,
      hasGrades: false,
      isClosed: false,
      displayScore: null,
      maxPossible: 10,
      guaranteed: 0,
      doneCount: 0,
      totalCount: 0,
      pendingList: [],
      configuredTotal: 0,
      concept: getConceptForScore(null),
      targets: CONCEPT_TARGETS.map((t) => ({
        ...t,
        status: 'empty',
        main: '—',
        sub: 'Sem avaliações'
      })),
      shortHint: 'Toque para configurar provas'
    };
  }

  const effective = list.map((a) => ({ ...a }));
  if (simOverride && simOverride.id && simOverride.score !== null && simOverride.score !== undefined) {
    const hit = effective.find((a) => a.id === simOverride.id);
    if (hit) hit.score = Number(simOverride.score);
  }

  const done = effective.filter((a) => a.score !== null && a.score !== undefined && !Number.isNaN(Number(a.score)));
  const pending = effective.filter((a) => a.score === null || a.score === undefined || Number.isNaN(Number(a.score)));
  const isClosed = pending.length === 0 && done.length > 0;
  const hasGrades = done.length > 0;

  let displayScore = null;
  let maxPossible = 10;
  let guaranteed = 0;
  let configuredTotal = 0;
  let targets = [];

  if (g.gradeMode === 'soma') {
    const sumDone = done.reduce((acc, a) => acc + Number(a.score), 0);
    const pendingMax = pending.reduce((acc, a) => acc + (Number(a.maxPoints) || 0), 0);
    const totalMax = effective.reduce((acc, a) => acc + (Number(a.maxPoints) || 0), 0);
    configuredTotal = totalMax;

    displayScore = hasGrades ? sumDone : null;
    guaranteed = sumDone;
    maxPossible = sumDone + pendingMax;

    targets = CONCEPT_TARGETS.map((t) => {
      const need = t.min - sumDone;
      if (need <= 0.001) {
        return { ...t, status: 'done', main: 'Garantido', sub: 'Meta batida' };
      }
      if (pending.length === 0) {
        return { ...t, status: 'impossible', main: 'Fechado', sub: `Final ${formatGrade(sumDone)}` };
      }
      if (need > pendingMax + 0.001) {
        return { ...t, status: 'impossible', main: 'Inatingível', sub: `Máx. ${formatGrade(maxPossible)}` };
      }
      if (pending.length === 1) {
        const p = pending[0];
        return {
          ...t,
          status: 'need',
          main: `${formatGrade(need)} / ${formatGrade(p.maxPoints)}`,
          sub: `em ${p.name}`
        };
      }
      const pct = pendingMax > 0 ? Math.round((need / pendingMax) * 100) : 0;
      return {
        ...t,
        status: 'need',
        main: `+${formatGrade(need)} pts`,
        sub: `de ${formatGrade(pendingMax)} (${pct}%)`
      };
    });
  } else if (g.gradeMode === 'ponderada') {
    const wTotal = effective.reduce((acc, a) => acc + (Number(a.weight) || 1), 0) || 1;
    const wDone = done.reduce((acc, a) => acc + (Number(a.weight) || 1), 0);
    const wPending = pending.reduce((acc, a) => acc + (Number(a.weight) || 1), 0);
    const sumWeighted = done.reduce((acc, a) => acc + Number(a.score) * (Number(a.weight) || 1), 0);
    configuredTotal = wTotal;

    displayScore = hasGrades && wDone > 0 ? sumWeighted / wDone : null;
    guaranteed = sumWeighted / wTotal;
    maxPossible = (sumWeighted + 10 * wPending) / wTotal;

    targets = CONCEPT_TARGETS.map((t) => {
      const needWeighted = t.min * wTotal - sumWeighted;
      if (needWeighted <= 0.001) {
        return { ...t, status: 'done', main: 'Garantido', sub: 'Mesmo com 0' };
      }
      if (pending.length === 0 || wPending <= 0) {
        return { ...t, status: 'impossible', main: 'Fechado', sub: `Final ${formatGrade(displayScore || 0)}` };
      }
      const req = needWeighted / wPending;
      if (req > 10.001) {
        return { ...t, status: 'impossible', main: 'Inatingível', sub: `Máx. ${formatGrade(maxPossible)}` };
      }
      return {
        ...t,
        status: 'need',
        main: formatGrade(req),
        sub: pending.length === 1 ? `em ${pending[0].name}` : `média (${pending.length} rest.)`
      };
    });
  } else {
    // Média simples
    const nTotal = effective.length;
    const sumDone = done.reduce((acc, a) => acc + Number(a.score), 0);
    configuredTotal = nTotal;

    displayScore = hasGrades ? sumDone / done.length : null;
    guaranteed = sumDone / nTotal;
    maxPossible = (sumDone + 10 * pending.length) / nTotal;

    targets = CONCEPT_TARGETS.map((t) => {
      const needSum = t.min * nTotal - sumDone;
      if (needSum <= 0.001) {
        return { ...t, status: 'done', main: 'Garantido', sub: 'Meta batida' };
      }
      if (pending.length === 0) {
        return { ...t, status: 'impossible', main: 'Fechado', sub: `Final ${formatGrade(displayScore || 0)}` };
      }
      const req = needSum / pending.length;
      if (req > 10.001) {
        return { ...t, status: 'impossible', main: 'Inatingível', sub: `Máx. ${formatGrade(maxPossible)}` };
      }
      return {
        ...t,
        status: 'need',
        main: formatGrade(req),
        sub: pending.length === 1 ? `em ${pending[0].name}` : `cada (${pending.length} rest.)`
      };
    });
  }

  const concept = getConceptForScore(displayScore);
  let shortHint = `${list.length} ${list.length === 1 ? 'avaliação' : 'avaliações'} em aberto`;

  if (isClosed) {
    shortHint = `Fechado · ${concept.label}`;
  } else if (hasGrades) {
    const exc = targets[0];
    const bom = targets[1];
    const reg = targets[2];
    if (exc?.status === 'done') shortHint = 'Excelente já garantido';
    else if (exc?.status === 'need') shortHint = `Precisa ${exc.main} ${exc.sub} p/ Exc`;
    else if (bom?.status === 'done') shortHint = `Bom garantido · máx. ${formatGrade(maxPossible)}`;
    else if (bom?.status === 'need') shortHint = `Precisa ${bom.main} ${bom.sub} p/ Bom`;
    else if (reg?.status === 'need') shortHint = `Precisa ${reg.main} ${reg.sub} p/ Reg`;
    else shortHint = `Máx. possível ${formatGrade(maxPossible)}`;
  }

  return {
    gradeMode: g.gradeMode,
    hasAssessments: true,
    hasGrades,
    isClosed,
    displayScore,
    maxPossible,
    guaranteed,
    doneCount: done.length,
    totalCount: list.length,
    pendingList: pending,
    configuredTotal,
    concept,
    targets,
    shortHint
  };
}

export function computeSemesterSummary(modules = []) {
  const items = modules.map((mod) => ({
    mod,
    grades: computeModuleGrades(mod),
    absence: computeAbsenceStatus(mod)
  }));
  const graded = items.filter((it) => it.grades.displayScore !== null);
  const average = graded.length
    ? graded.reduce((acc, it) => acc + it.grades.displayScore, 0) / graded.length
    : null;
  const totalAbsences = items.reduce((acc, it) => acc + it.absence.absences, 0);
  const alertCount = items.filter((it) => it.absence.level === 'warn' || it.absence.level === 'over').length;

  return {
    average,
    gradedCount: graded.length,
    totalAbsences,
    alertCount,
    items
  };
}
