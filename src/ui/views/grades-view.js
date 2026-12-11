import { clearChildren, createProgressRingNode, createSquircleNode, el } from '../dom.js';
import {
  computeAbsenceStatus,
  computeModuleGrades,
  computeSemesterSummary,
  formatGrade
} from '../../domain/grades-engine.js';
import { getMedicalIconSvg, UI_ICONS } from '../../icons/medical-icons.js';
import { getColorConfig } from '../../icons/palette.js';
import { showToast, vibrate } from '../feedback.js';

export function createGradesView({ engine, onOpenModuleGrades, onOpenCreateModule }) {
  const segHost = document.getElementById('grades-subtab-seg');
  const contentHost = document.getElementById('grades-content-host');

  function renderSubTabSwitch(summary) {
    if (!segHost) return;
    clearChildren(segHost);

    const active = engine.state.gradesSubTab === 'faltas' ? 'faltas' : 'notas';
    const tabs = [
      { id: 'notas', label: 'Notas & Metas' },
      {
        id: 'faltas',
        label: summary.totalAbsences > 0 ? `Faltas (${summary.totalAbsences})` : 'Faltas'
      }
    ];

    for (const item of tabs) {
      const isActive = active === item.id;
      segHost.appendChild(
        el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(isActive),
          className: `grades-seg-btn ${isActive ? 'is-active' : ''}`.trim(),
          dataset: { gradesSub: item.id },
          textContent: item.label,
          onClick: () => {
            vibrate(6);
            engine.setGradesSubTab(item.id);
          }
        })
      );
    }
  }

  function renderEmptyModules() {
    return el(
      'div',
      { className: 'surf empty-card', style: 'margin-top: 8px;' },
      el('div', { className: 'empty-icon-box', innerHTML: UI_ICONS.clipboardCheck, 'aria-hidden': 'true' }),
      el('h3', { className: 'empty-title', textContent: 'Notas e faltas por módulo' }),
      el('p', {
        className: 'empty-copy',
        textContent: 'Crie suas especialidades na aba Módulos para acompanhar notas, metas e faltas de cada uma.'
      }),
      el('button', {
        type: 'button',
        className: 'btn-primary',
        style: 'margin-top: 14px;',
        textContent: '+ Criar primeiro módulo',
        onClick: () => {
          vibrate(8);
          onOpenCreateModule?.();
        }
      })
    );
  }

  function renderBentoNotas(summary) {
    const frag = document.createDocumentFragment();

    const metaRight =
      summary.average !== null
        ? `Média ${formatGrade(summary.average)}`
        : `${engine.state.modules.length} ${engine.state.modules.length === 1 ? 'módulo' : 'módulos'}`;

    frag.appendChild(
      el(
        'div',
        { className: 'section-label-row' },
        el('span', { textContent: 'Toque no módulo para lançar notas' }),
        el('span', { className: 'tabular-nums', textContent: metaRight })
      )
    );

    const grid = el('div', { className: 'grades-bento-grid' });

    for (const { mod, grades, absence } of summary.items) {
      const colorObj = getColorConfig(mod.colorKey);
      const ratio = grades.displayScore !== null ? Math.min(1, grades.displayScore / 10) : 0;
      const ringLabel = grades.displayScore !== null ? formatGrade(grades.displayScore) : '—';
      const ringColor = grades.displayScore !== null ? grades.concept.colorVar : 'var(--border-strong)';
      const absTone =
        absence.level === 'over'
          ? 'is-danger'
          : absence.level === 'warn'
            ? 'is-warn'
            : '';

      const card = el(
        'button',
        {
          type: 'button',
          className: 'surf grades-bento-card',
          'aria-label': `Notas e metas de ${mod.name}`,
          dataset: { gradeCardMod: mod.id },
          onClick: () => {
            vibrate(8);
            onOpenModuleGrades?.(mod.id);
          }
        },
        el(
          'div',
          { className: 'gb-head' },
          el('span', {
            className: 'gb-dot',
            style: `--h: ${colorObj.hue};`,
            'aria-hidden': 'true'
          }),
          el('span', { className: 'gb-name', textContent: mod.name })
        ),
        el(
          'div',
          { className: 'gb-mid' },
          createProgressRingNode({
            ratio,
            size: 54,
            strokeWidth: 5,
            color: ringColor,
            label: ringLabel,
            className: 'gb-ring'
          }),
          el(
            'div',
            { className: 'gb-meta' },
            el('span', {
              className: `concept-pill ${grades.concept.pillClass}`,
              textContent: grades.hasAssessments ? grades.concept.label : 'Configurar'
            }),
            el('span', {
              className: `gb-abs tabular-nums ${absTone}`.trim(),
              textContent: absence.full
            })
          )
        ),
        el('div', {
          className: 'gb-hint tabular-nums',
          textContent: grades.shortHint
        })
      );

      grid.appendChild(card);
    }

    frag.appendChild(grid);
    return frag;
  }

  function renderFaltasBoard(summary) {
    const frag = document.createDocumentFragment();

    const alertText =
      summary.alertCount > 0
        ? `${summary.alertCount} em alerta`
        : 'Frequência tranquila';

    frag.appendChild(
      el(
        'div',
        { className: 'section-label-row' },
        el('span', { textContent: 'Frequência por módulo' }),
        el('span', {
          className: summary.alertCount > 0 ? 'tabular-nums is-warn-txt' : 'tabular-nums',
          textContent: alertText
        })
      )
    );

    const list = el('div', { className: 'abs-board-list' });

    for (const { mod, absence } of summary.items) {
      const colorObj = getColorConfig(mod.colorKey);
      const pillClass =
        absence.level === 'over'
          ? 'concept-pill--ins'
          : absence.level === 'warn'
            ? 'concept-pill--reg'
            : 'concept-pill--neutral';
      const barColor =
        absence.level === 'over'
          ? 'var(--danger)'
          : absence.level === 'warn'
            ? 'var(--grade-reg)'
            : 'var(--acc)';

      const card = el(
        'article',
        { className: 'surf abs-board-card', dataset: { absCardMod: mod.id } },
        el(
          'div',
          { className: 'abs-board-top' },
          el(
            'button',
            {
              type: 'button',
              className: 'abs-board-info',
              'aria-label': `Configurar limite de faltas de ${mod.name}`,
              onClick: () => {
                vibrate(6);
                onOpenModuleGrades?.(mod.id, { focusAbsences: true });
              }
            },
            createSquircleNode(getMedicalIconSvg(mod.iconKey), colorObj, 'module-squircle--xs'),
            el(
              'div',
              { className: 'abs-board-text' },
              el('div', { className: 'abs-board-name', textContent: mod.name }),
              el(
                'div',
                { className: 'abs-board-badges' },
                el('span', { className: `concept-pill ${pillClass} tabular-nums`, textContent: absence.full }),
                el('span', { className: 'abs-board-sub', textContent: absence.sub })
              )
            )
          ),
          el(
            'div',
            { className: 'abs-stepper', role: 'group', 'aria-label': `Faltas em ${mod.name}` },
            el('button', {
              type: 'button',
              className: 'abs-step-btn',
              'aria-label': `Remover falta em ${mod.name}`,
              disabled: absence.absences === 0,
              textContent: '−',
              onClick: () => {
                const res = engine.adjustModuleAbsences(mod.id, -1);
                if (!res) return;
                vibrate(8);
                showToast({
                  message: `Falta removida em ${mod.name} (${computeAbsenceStatus(mod).full})`,
                  undoFn: res.undo
                });
              }
            }),
            el('span', { className: 'abs-step-val tabular-nums', textContent: String(absence.absences) }),
            el('button', {
              type: 'button',
              className: 'abs-step-btn',
              'aria-label': `Adicionar falta em ${mod.name}`,
              textContent: '+',
              onClick: () => {
                const res = engine.adjustModuleAbsences(mod.id, 1);
                if (!res) return;
                vibrate(10);
                const nextStatus = computeAbsenceStatus(mod);
                showToast({
                  message: `Falta registrada em ${mod.name} (${nextStatus.full})`,
                  undoFn: res.undo
                });
              }
            })
          )
        ),
        absence.maxAbsences
          ? el(
              'div',
              { className: 'abs-bar-wrap' },
              el(
                'div',
                {
                  className: 'pbar',
                  role: 'progressbar',
                  'aria-valuenow': String(Math.round(absence.ratio * 100)),
                  'aria-valuemin': '0',
                  'aria-valuemax': '100'
                },
                el('div', {
                  className: 'pbar-fill',
                  style: `width: ${Math.round(absence.ratio * 100)}%; background: ${barColor};`
                })
              )
            )
          : null
      );

      list.appendChild(card);
    }

    frag.appendChild(list);
    return frag;
  }

  function render() {
    if (!contentHost) return;
    const summary = computeSemesterSummary(engine.state.modules);
    renderSubTabSwitch(summary);
    clearChildren(contentHost);

    if (engine.state.modules.length === 0) {
      contentHost.appendChild(renderEmptyModules());
      return;
    }

    if (engine.state.gradesSubTab === 'faltas') {
      contentHost.appendChild(renderFaltasBoard(summary));
    } else {
      contentHost.appendChild(renderBentoNotas(summary));
    }
  }

  return { render };
}
