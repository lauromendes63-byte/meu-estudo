import { clearChildren, createProgressRingNode, createSquircleNode, el } from '../dom.js';
import {
  buildPresetAssessments,
  computeAbsenceStatus,
  computeModuleGrades,
  formatGrade,
  GRADE_MODES,
  GRADE_MODE_LABELS,
  GRADE_PRESETS,
  normalizeModuleGrading,
  parseDecimalInput
} from '../../domain/grades-engine.js';
import { getMedicalIconSvg, UI_ICONS } from '../../icons/medical-icons.js';
import { getColorConfig } from '../../icons/palette.js';
import { wireDialogBackdropDismiss } from '../overlays.js';
import { attachSheetDrag } from '../gestures.js';
import { showToast, vibrate } from '../feedback.js';

const ABSENCE_LIMIT_CHIPS = [
  { value: null, label: 'Livre' },
  { value: 4, label: '4' },
  { value: 5, label: '5' },
  { value: 6, label: '6' },
  { value: 8, label: '8' }
];

export function createGradeSheet({ engine, router }) {
  const dlg = document.getElementById('modal-module-grades');
  const dragSurface = dlg?.querySelector('.dialog-card');
  const dragHandle = dlg?.querySelector('[data-dialog-drag]');
  const btnClose = document.getElementById('btn-close-grade-sheet');

  const squircleHost = document.getElementById('gs-module-squircle');
  const titleEl = document.getElementById('gs-module-title');
  const subtitleEl = document.getElementById('gs-module-subtitle');

  const ringHost = document.getElementById('gs-live-ring');
  const conceptBadgeEl = document.getElementById('gs-live-concept');
  const hintEl = document.getElementById('gs-live-hint');
  const targetsGridEl = document.getElementById('gs-targets-grid');

  const simBoxEl = document.getElementById('gs-sim-box');
  const simTitleEl = document.getElementById('gs-sim-title');
  const simResultEl = document.getElementById('gs-sim-result');
  const simReadoutEl = document.getElementById('gs-sim-readout');
  const simSliderEl = document.getElementById('gs-sim-slider');
  const btnApplySim = document.getElementById('btn-gs-apply-sim');

  const modeSegEl = document.getElementById('gs-mode-seg');
  const modeHelperEl = document.getElementById('gs-mode-helper');
  const presetsWrapEl = document.getElementById('gs-presets-wrap');
  const assessListEl = document.getElementById('gs-assessments-list');
  const btnAddAssess = document.getElementById('btn-gs-add-assess');

  const absSectionEl = document.getElementById('gs-abs-section');
  const absStatusEl = document.getElementById('gs-abs-status');
  const absCountEl = document.getElementById('gs-abs-count');
  const btnAbsDec = document.getElementById('btn-gs-abs-dec');
  const btnAbsInc = document.getElementById('btn-gs-abs-inc');
  const absChipsEl = document.getElementById('gs-abs-limit-chips');
  const absCustomInput = document.getElementById('gs-abs-custom-limit');

  let currentModuleId = null;
  let draft = null;
  let simTargetId = null;
  let simValue = null;

  async function close() {
    currentModuleId = null;
    draft = null;
    simTargetId = null;
    simValue = null;
    await router.closeDialogOverlay(dlg);
  }

  wireDialogBackdropDismiss(dlg, close);
  btnClose?.addEventListener('click', close);
  attachSheetDrag({ surface: dragSurface, handle: dragHandle, onDismiss: close });

  function saveDraft({ silent = true } = {}) {
    if (!currentModuleId || !draft) return;
    engine.updateModuleGrading(currentModuleId, draft, { silent });
  }

  function formatInputDecimal(val) {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return '';
    return String(val).replace('.', ',');
  }

  function updateSummaryAndTargetsOnly() {
    if (!draft) return;
    const stats = computeModuleGrades(draft);
    const abs = computeAbsenceStatus(draft);

    if (subtitleEl) {
      subtitleEl.textContent = `${GRADE_MODE_LABELS[draft.gradeMode]} · ${abs.full}`;
    }

    if (ringHost) {
      clearChildren(ringHost);
      const ratio = stats.displayScore !== null ? Math.min(1, stats.displayScore / 10) : 0;
      const color = stats.displayScore !== null ? stats.concept.colorVar : 'var(--border-strong)';
      ringHost.appendChild(
        createProgressRingNode({
          ratio,
          size: 58,
          strokeWidth: 5.5,
          color,
          label: stats.displayScore !== null ? formatGrade(stats.displayScore) : '—',
          className: 'gs-ring'
        })
      );
    }

    if (conceptBadgeEl) {
      conceptBadgeEl.className = `concept-pill ${stats.concept.pillClass}`;
      conceptBadgeEl.textContent = stats.hasAssessments ? stats.concept.label : 'Sem avaliações';
    }

    if (hintEl) {
      hintEl.textContent = stats.shortHint;
    }

    if (modeHelperEl) {
      if (!stats.hasAssessments) {
        modeHelperEl.textContent = 'Escolha um modelo pronto abaixo ou adicione suas avaliações';
      } else if (draft.gradeMode === 'soma') {
        const diff = Math.abs(stats.configuredTotal - 10);
        modeHelperEl.textContent =
          diff < 0.05
            ? 'Soma configurada: 10,0 pontos'
            : `Soma atual das avaliações: ${formatGrade(stats.configuredTotal)} pts (ajuste para fechar 10,0)`;
      } else if (draft.gradeMode === 'ponderada') {
        modeHelperEl.textContent = `Soma dos pesos: ${formatGrade(stats.configuredTotal)}% · notas de 0 a 10`;
      } else {
        modeHelperEl.textContent = `${stats.totalCount} ${stats.totalCount === 1 ? 'avaliação' : 'avaliações'} com peso igual (0 a 10)`;
      }
    }

    if (targetsGridEl) {
      clearChildren(targetsGridEl);
      for (const t of stats.targets) {
        const toneClass =
          t.status === 'done'
            ? 'is-exc'
            : t.status === 'impossible' || t.status === 'empty'
              ? 'is-muted'
              : t.key === 'exc'
                ? 'is-exc'
                : t.key === 'bom'
                  ? 'is-bom'
                  : 'is-reg';

        targetsGridEl.appendChild(
          el(
            'div',
            { className: 'gs-target-card' },
            el('span', { className: 'gs-target-label', textContent: t.label }),
            el('strong', { className: `gs-target-val tabular-nums ${toneClass}`, textContent: t.main }),
            el('span', { className: 'gs-target-sub', textContent: t.sub })
          )
        );
      }
    }

    syncSimulator(stats);
  }

  function syncSimulator(stats) {
    if (!simBoxEl || !draft) return;
    const firstPending = stats.pendingList[0] || null;
    if (!firstPending) {
      simBoxEl.hidden = true;
      simTargetId = null;
      simValue = null;
      return;
    }

    simBoxEl.hidden = false;
    const maxVal = draft.gradeMode === 'soma' ? Math.max(0.5, Number(firstPending.maxPoints) || 10) : 10;

    if (simTargetId !== firstPending.id || simValue === null || simValue > maxVal) {
      simTargetId = firstPending.id;
      simValue = Math.round(maxVal * 0.85 * 10) / 10;
    }

    if (simSliderEl) {
      simSliderEl.min = '0';
      simSliderEl.max = String(maxVal);
      simSliderEl.step = '0.1';
      simSliderEl.value = String(simValue);
    }

    updateSimulatorReadoutOnly(firstPending, maxVal);
  }

  function updateSimulatorReadoutOnly(pendingAssess, maxVal) {
    if (!draft || !pendingAssess) return;
    const projected = computeModuleGrades(draft, { id: pendingAssess.id, score: simValue });
    const scoreTxt = formatGrade(projected.displayScore);
    if (simTitleEl) {
      simTitleEl.textContent = `E se eu tirar em ${pendingAssess.name}…`;
    }
    if (simResultEl) {
      simResultEl.className = `concept-pill ${projected.concept.pillClass} tabular-nums`;
      simResultEl.textContent = `${scoreTxt} · ${projected.concept.label}`;
    }
    if (simReadoutEl) {
      simReadoutEl.textContent = `${formatGrade(simValue)} / ${formatGrade(maxVal)}`;
    }
    if (btnApplySim) {
      btnApplySim.textContent = `Salvar ${formatGrade(simValue)} como nota`;
    }
  }

  simSliderEl?.addEventListener('input', () => {
    if (!draft || !simTargetId) return;
    const target = draft.assessments.find((a) => a.id === simTargetId);
    if (!target) return;
    simValue = Math.round(Number(simSliderEl.value) * 10) / 10;
    const maxVal = draft.gradeMode === 'soma' ? Math.max(0.5, Number(target.maxPoints) || 10) : 10;
    updateSimulatorReadoutOnly(target, maxVal);
  });

  btnApplySim?.addEventListener('click', () => {
    if (!draft || !simTargetId || simValue === null) return;
    const target = draft.assessments.find((a) => a.id === simTargetId);
    if (!target) return;
    target.score = simValue;
    vibrate(12);
    saveDraft({ silent: true });
    renderAssessmentsList();
    updateSummaryAndTargetsOnly();
    showToast(`Nota ${formatGrade(target.score)} salva em ${target.name}`);
  });

  function renderModeSwitch() {
    if (!modeSegEl || !draft) return;
    clearChildren(modeSegEl);
    for (const mode of GRADE_MODES) {
      const isActive = draft.gradeMode === mode;
      modeSegEl.appendChild(
        el('button', {
          type: 'button',
          className: `gs-mode-btn ${isActive ? 'is-active' : ''}`.trim(),
          'aria-pressed': String(isActive),
          textContent: mode === 'ponderada' ? 'Ponderada' : GRADE_MODE_LABELS[mode],
          onClick: () => {
            if (draft.gradeMode === mode) return;
            vibrate(6);
            draft.gradeMode = mode;
            saveDraft({ silent: true });
            renderModeSwitch();
            renderAssessmentsList();
            updateSummaryAndTargetsOnly();
          }
        })
      );
    }
  }

  function renderPresets() {
    if (!presetsWrapEl || !draft) return;
    clearChildren(presetsWrapEl);
    for (const preset of GRADE_PRESETS) {
      presetsWrapEl.appendChild(
        el('button', {
          type: 'button',
          className: 'chip-btn gs-preset-chip',
          textContent: preset.label,
          onClick: () => {
            vibrate(8);
            const built = buildPresetAssessments(preset.id);
            draft.gradeMode = built.gradeMode;
            draft.assessments = built.assessments;
            simTargetId = null;
            simValue = null;
            saveDraft({ silent: true });
            renderModeSwitch();
            renderAssessmentsList();
            updateSummaryAndTargetsOnly();
          }
        })
      );
    }
  }

  function renderAssessmentsList() {
    if (!assessListEl || !draft) return;
    clearChildren(assessListEl);

    if (draft.assessments.length === 0) {
      assessListEl.appendChild(
        el('div', {
          className: 'gs-empty-assess',
          textContent: 'Toque num modelo rápido acima (ex.: P1 + P2 + OSCE) ou adicione uma avaliação.'
        })
      );
      return;
    }

    draft.assessments.forEach((item, index) => {
      const maxAllowed = draft.gradeMode === 'soma' ? Math.max(0.5, Number(item.maxPoints) || 10) : 10;

      const nameInput = el('input', {
        type: 'text',
        className: 'gs-assess-name-input',
        value: item.name,
        placeholder: `Avaliação ${index + 1}`,
        'aria-label': `Nome da avaliação ${index + 1}`,
        onInput: (ev) => {
          item.name = ev.target.value;
          saveDraft({ silent: true });
          updateSummaryAndTargetsOnly();
        }
      });

      const metaField =
        draft.gradeMode === 'soma'
          ? el(
              'label',
              { className: 'gs-meta-pill' },
              el('span', { textContent: 'vale' }),
              el('input', {
                type: 'text',
                inputmode: 'decimal',
                className: 'gs-meta-input tabular-nums',
                value: formatInputDecimal(item.maxPoints),
                'aria-label': `Valor máximo de ${item.name}`,
                onInput: (ev) => {
                  const val = parseDecimalInput(ev.target.value);
                  if (val !== null && val > 0) {
                    item.maxPoints = Math.min(100, Math.round(val * 100) / 100);
                    saveDraft({ silent: true });
                    updateSummaryAndTargetsOnly();
                  }
                }
              }),
              el('span', { textContent: 'pts' })
            )
          : draft.gradeMode === 'ponderada'
            ? el(
                'label',
                { className: 'gs-meta-pill' },
                el('span', { textContent: 'peso' }),
                el('input', {
                  type: 'text',
                  inputmode: 'decimal',
                  className: 'gs-meta-input tabular-nums',
                  value: formatInputDecimal(item.weight),
                  'aria-label': `Peso de ${item.name}`,
                  onInput: (ev) => {
                    const val = parseDecimalInput(ev.target.value);
                    if (val !== null && val > 0) {
                      item.weight = Math.min(1000, Math.round(val * 100) / 100);
                      saveDraft({ silent: true });
                      updateSummaryAndTargetsOnly();
                    }
                  }
                }),
                el('span', { textContent: '%' })
              )
            : el('span', { className: 'gs-meta-plain', textContent: 'Nota de 0 a 10' });

      const scoreInput = el('input', {
        type: 'text',
        inputmode: 'decimal',
        className: 'gs-score-input tabular-nums',
        placeholder: '—',
        value: formatInputDecimal(item.score),
        'aria-label': `Nota de ${item.name}`,
        onInput: (ev) => {
          const raw = ev.target.value.trim();
          if (!raw) {
            item.score = null;
          } else {
            const parsed = parseDecimalInput(raw);
            if (parsed === null) return;
            const clamped = Math.max(0, Math.min(maxAllowed, parsed));
            item.score = Math.round(clamped * 100) / 100;
          }
          saveDraft({ silent: true });
          updateSummaryAndTargetsOnly();
        },
        onBlur: (ev) => {
          ev.target.value = formatInputDecimal(item.score);
        }
      });

      const removeBtn =
        draft.assessments.length > 1
          ? el('button', {
              type: 'button',
              className: 'gs-remove-btn',
              'aria-label': `Remover ${item.name}`,
              title: 'Remover avaliação',
              innerHTML: UI_ICONS.close,
              onClick: () => {
                vibrate(8);
                draft.assessments = draft.assessments.filter((a) => a.id !== item.id);
                saveDraft({ silent: true });
                renderAssessmentsList();
                updateSummaryAndTargetsOnly();
              }
            })
          : null;

      assessListEl.appendChild(
        el(
          'div',
          { className: 'gs-assess-row' },
          el('div', { className: 'gs-assess-left' }, nameInput, metaField),
          el('div', { className: 'gs-assess-right' }, scoreInput, removeBtn)
        )
      );
    });
  }

  btnAddAssess?.addEventListener('click', () => {
    if (!draft) return;
    vibrate(6);
    const n = draft.assessments.length + 1;
    draft.assessments.push({
      id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: `Avaliação ${n}`,
      score: null,
      maxPoints: draft.gradeMode === 'soma' ? 2 : 5,
      weight: 20
    });
    saveDraft({ silent: true });
    renderAssessmentsList();
    updateSummaryAndTargetsOnly();
    const inputs = assessListEl?.querySelectorAll('.gs-assess-name-input');
    const last = inputs?.[inputs.length - 1];
    last?.focus();
    last?.select();
  });

  function renderAbsenceControls() {
    if (!draft) return;
    const abs = computeAbsenceStatus(draft);
    if (absCountEl) absCountEl.textContent = String(abs.absences);
    if (btnAbsDec) btnAbsDec.disabled = abs.absences === 0;
    if (absStatusEl) {
      absStatusEl.textContent = `${abs.full} · ${abs.sub}`;
      absStatusEl.className = `gs-abs-status tabular-nums ${
        abs.level === 'over' ? 'is-danger' : abs.level === 'warn' ? 'is-warn' : ''
      }`.trim();
    }

    if (absChipsEl) {
      clearChildren(absChipsEl);
      for (const chip of ABSENCE_LIMIT_CHIPS) {
        const isActive = draft.maxAbsences === chip.value;
        absChipsEl.appendChild(
          el('button', {
            type: 'button',
            className: `chip-btn ${isActive ? 'is-active' : ''}`.trim(),
            textContent: chip.label,
            onClick: () => {
              vibrate(6);
              draft.maxAbsences = chip.value;
              if (absCustomInput) absCustomInput.value = chip.value ? String(chip.value) : '';
              saveDraft({ silent: true });
              renderAbsenceControls();
              updateSummaryAndTargetsOnly();
            }
          })
        );
      }
    }

    if (absCustomInput && document.activeElement !== absCustomInput) {
      absCustomInput.value = draft.maxAbsences ? String(draft.maxAbsences) : '';
    }
  }

  btnAbsDec?.addEventListener('click', () => {
    if (!draft || draft.absences <= 0) return;
    vibrate(8);
    draft.absences -= 1;
    saveDraft({ silent: true });
    renderAbsenceControls();
    updateSummaryAndTargetsOnly();
  });

  btnAbsInc?.addEventListener('click', () => {
    if (!draft) return;
    vibrate(10);
    draft.absences += 1;
    saveDraft({ silent: true });
    renderAbsenceControls();
    updateSummaryAndTargetsOnly();
  });

  absCustomInput?.addEventListener('input', () => {
    if (!draft) return;
    const parsed = parseInt(absCustomInput.value, 10);
    draft.maxAbsences = Number.isFinite(parsed) && parsed > 0 ? Math.min(99, parsed) : null;
    saveDraft({ silent: true });
    renderAbsenceControls();
    updateSummaryAndTargetsOnly();
  });

  function open(moduleId, { focusAbsences = false } = {}) {
    const mod = engine.getModule(moduleId);
    if (!mod) return;

    currentModuleId = mod.id;
    draft = structuredClone(normalizeModuleGrading(mod.grading));
    simTargetId = null;
    simValue = null;

    const colorObj = getColorConfig(mod.colorKey);
    if (squircleHost) {
      clearChildren(squircleHost);
      squircleHost.appendChild(
        createSquircleNode(getMedicalIconSvg(mod.iconKey), colorObj, 'module-squircle--sm')
      );
    }
    if (titleEl) titleEl.textContent = mod.name;

    renderModeSwitch();
    renderPresets();
    renderAssessmentsList();
    renderAbsenceControls();
    updateSummaryAndTargetsOnly();

    router.openDialogOverlay(dlg);

    const bodyEl = dlg?.querySelector('.dialog-body');
    if (bodyEl) {
      bodyEl.scrollTop = 0;
    }

    if (focusAbsences && absSectionEl) {
      setTimeout(() => {
        absSectionEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 180);
    }
  }

  return { open };
}
