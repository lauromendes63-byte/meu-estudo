import { clearChildren, createProgressRingNode, el } from '../dom.js';
import { getDayParts } from '../../domain/dates.js';
import { getColorConfig } from '../../icons/palette.js';
import { UI_ICONS } from '../../icons/medical-icons.js';
import { showToast, vibrate } from '../feedback.js';

const STAGE_META = {
  d1: { badge: 'D+1', label: '1ª revisão', cls: 'stage-pill--d1' },
  d7: { badge: 'D+7', label: '2ª revisão', cls: 'stage-pill--d7' },
  d30: { badge: 'D+30', label: '3ª revisão', cls: 'stage-pill--d30' }
};

export function createStudyView({ engine, onViewLesson }) {
  const weekStripEl = document.getElementById('agenda-week-strip');
  const weekSummaryEl = document.getElementById('agenda-week-summary');
  const timelineEl = document.getElementById('agenda-timeline-list');
  const unstudiedEl = document.getElementById('agenda-unstudied-wrap');
  const liveRegion = document.getElementById('sr-live-region');

  const pendingCollapseIds = new Set();

  function announce(message) {
    if (!liveRegion) return;
    liveRegion.textContent = '';
    requestAnimationFrame(() => {
      liveRegion.textContent = message;
    });
  }

  function handleCompleteReview(item, checkBtn, rowWrap) {
    const key = `${item.lesson.id}:${item.stage}`;
    if (pendingCollapseIds.has(key)) return;
    pendingCollapseIds.add(key);

    checkBtn.classList.add('is-done');
    vibrate(14);

    setTimeout(() => {
      rowWrap?.classList.add('leaving');
    }, 140);

    setTimeout(() => {
      pendingCollapseIds.delete(key);
      const res = engine.completeReview(item.lesson.id, item.stage);
      if (!res) return;
      const stageTag = STAGE_META[item.stage]?.badge || item.stage.toUpperCase();
      announce(`Revisão ${stageTag} concluída para ${item.lesson.title}.`);
      showToast({
        message: `Revisão ${stageTag} concluída · ${item.lesson.title}`,
        undoFn: res.undo
      });
    }, 450);
  }

  function handleMarkStudied(lesson, checkBtn, rowWrap) {
    const key = `study:${lesson.id}`;
    if (pendingCollapseIds.has(key)) return;
    pendingCollapseIds.add(key);

    checkBtn.classList.add('is-done');
    vibrate(14);

    setTimeout(() => {
      rowWrap?.classList.add('leaving');
    }, 140);

    setTimeout(() => {
      pendingCollapseIds.delete(key);
      const res = engine.toggleLessonStudied(lesson.id);
      if (!res) return;
      announce(`${lesson.title} marcada como estudada. Revisões agendadas.`);
      showToast({
        message: `Estudada · revisões D+1, D+7 e D+30 agendadas`,
        undoFn: res.undo
      });
    }, 450);
  }

  function createReviewRow(item, showDateSuffix = false) {
    const mod = engine.getModule(item.lesson.moduleId);
    const colorObj = getColorConfig(mod?.colorKey);
    const meta = STAGE_META[item.stage] || STAGE_META.d1;
    const dateSuffix = showDateSuffix ? ` · ${getDayParts(item.dueDate).shortLabel}` : '';

    const checkBtn = el('button', {
      type: 'button',
      className: 'circle-check',
      style: `--h: ${colorObj.hue};`,
      'aria-label': `Concluir revisão ${meta.badge} de ${item.lesson.title}`,
      innerHTML: UI_ICONS.check
    });

    const row = el(
      'div',
      { className: 'rev-row' },
      checkBtn,
      el(
        'div',
        { className: 'rev-main' },
        el('button', {
          type: 'button',
          className: 'card-open-trigger rev-title',
          textContent: item.lesson.title,
          onClick: () => onViewLesson?.(item.lesson.id)
        }),
        el('span', {
          className: 'rev-sub',
          textContent: `${mod ? mod.name : 'Módulo'} · ${meta.label}${dateSuffix}`
        })
      ),
      el('span', { className: `stage-pill ${meta.cls} tabular-nums`, textContent: meta.badge })
    );

    const wrap = el('div', { className: 'row-wrap' }, el('div', { className: 'row-inner' }, row));
    checkBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleCompleteReview(item, checkBtn, wrap);
    });

    return wrap;
  }

  function renderWeekStrip(timeline) {
    if (!weekStripEl) return;
    clearChildren(weekStripEl);

    const selDay = engine.state.selectedAgendaDay;

    for (const day of timeline.weekDays) {
      const parts = getDayParts(day.dateStr);
      const dotsCount = Math.min(day.count, 3);
      const isSelected = selDay === day.offset;

      const dotsWrap = el(
        'span',
        { className: 'wday-dots', 'aria-hidden': 'true' },
        ...Array.from({ length: dotsCount }, () => el('span', { className: 'wday-dot' }))
      );

      const btn = el(
        'button',
        {
          type: 'button',
          className: `wday-btn ${day.offset === 0 ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`.trim(),
          'aria-pressed': String(isSelected),
          'aria-label': `${parts.mediumLabel}, ${day.count} revisão${day.count === 1 ? '' : 'ões'}`,
          onClick: () => {
            vibrate(6);
            engine.state.selectedAgendaDay = isSelected ? null : day.offset;
            render();
          }
        },
        el('span', { className: 'wday-name', textContent: parts.weekday }),
        el('span', { className: 'wday-num tabular-nums', textContent: parts.dayNum }),
        dotsWrap
      );

      weekStripEl.appendChild(btn);
    }
  }

  function renderWeekSummary(timeline) {
    if (!weekSummaryEl) return;
    clearChildren(weekSummaryEl);

    const ratio = timeline.weekTotalCount > 0 ? timeline.weekDoneCount / timeline.weekTotalCount : 1;
    const pct = Math.round(ratio * 100);

    const pills = [];
    if (timeline.overdue.length > 0) {
      pills.push(
        el('span', {
          className: 'pill-warn tabular-nums',
          textContent: `${timeline.overdue.length} atrasada${timeline.overdue.length > 1 ? 's' : ''}`
        })
      );
    }
    pills.push(
      el('span', {
        className: 'pill-ok tabular-nums',
        textContent: `${timeline.today.length} para hoje`
      })
    );
    pills.push(
      el('span', {
        className: 'pill-neutral tabular-nums',
        textContent: `${timeline.tomorrow.length} amanhã`
      })
    );

    const card = el(
      'div',
      { className: 'surf week-summary-card' },
      createProgressRingNode({
        ratio,
        size: 56,
        strokeWidth: 5,
        color: 'var(--acc)',
        label: `${pct}%`
      }),
      el(
        'div',
        { className: 'week-summary-body' },
        el(
          'div',
          { className: 'week-summary-title' },
          el('strong', {
            className: 'tabular-nums',
            textContent: `${timeline.weekDoneCount} de ${timeline.weekTotalCount} `
          }),
          'revisões na semana'
        ),
        el('div', { className: 'week-summary-pills' }, ...pills)
      )
    );

    weekSummaryEl.appendChild(card);
  }

  function renderTimeline(timeline) {
    if (!timelineEl) return;
    clearChildren(timelineEl);

    const selDay = engine.state.selectedAgendaDay;
    let groups = [];

    if (selDay !== null && timeline.weekDays[selDay]) {
      const dayObj = timeline.weekDays[selDay];
      const parts = getDayParts(dayObj.dateStr);
      groups = [
        {
          key: 'selected',
          label: selDay === 0 ? 'Hoje (inclui atrasadas)' : parts.mediumLabel,
          isLate: false,
          items: dayObj.items,
          showDate: false
        }
      ];
    } else {
      groups = [
        { key: 'overdue', label: 'Atrasadas', isLate: true, items: timeline.overdue, showDate: true },
        { key: 'today', label: 'Hoje', isLate: false, items: timeline.today, showDate: false },
        { key: 'tomorrow', label: 'Amanhã', isLate: false, items: timeline.tomorrow, showDate: false },
        { key: 'upcoming', label: 'Próximos dias', isLate: false, items: timeline.upcoming, showDate: true }
      ].filter((g) => g.items.length > 0);
    }

    if (groups.length === 0) {
      timelineEl.appendChild(
        el(
          'div',
          { className: 'surf empty-card', style: 'margin-top: 16px;' },
          el('h3', { className: 'empty-title', textContent: 'Agenda em dia' }),
          el('p', {
            className: 'empty-copy',
            textContent:
              'Nenhuma revisão pendente no momento. Marque uma aula como estudada para iniciar o ciclo D+1, D+7 e D+30.'
          })
        )
      );
      return;
    }

    for (const grp of groups) {
      timelineEl.appendChild(
        el(
          'div',
          { className: `section-label-row ${grp.isLate ? 'is-late' : ''}`.trim() },
          el('span', { textContent: grp.label }),
          el('span', { className: 'tabular-nums', textContent: String(grp.items.length) })
        )
      );

      const card = el('div', { className: 'surf group-card' });
      if (grp.items.length === 0) {
        card.appendChild(
          el(
            'div',
            { className: 'empty-card', style: 'padding: 24px 16px;' },
            el('p', { className: 'empty-copy', style: 'margin: 0;', textContent: 'Dia livre — nenhuma revisão agendada.' })
          )
        );
      } else {
        for (const item of grp.items) {
          card.appendChild(createReviewRow(item, grp.showDate));
        }
      }
      timelineEl.appendChild(card);
    }
  }

  function renderUnstudiedSection() {
    if (!unstudiedEl) return;
    clearChildren(unstudiedEl);

    const pendingLessons = engine.getPendingStudyLessons();
    if (pendingLessons.length === 0) return;

    unstudiedEl.appendChild(
      el(
        'div',
        { className: 'section-label-row' },
        el('span', { textContent: 'Aulas a estudar' }),
        el('span', { className: 'tabular-nums', textContent: String(pendingLessons.length) })
      )
    );

    const card = el('div', { className: 'surf group-card' });
    for (const lesson of pendingLessons.slice(0, 8)) {
      const mod = engine.getModule(lesson.moduleId);
      const colorObj = getColorConfig(mod?.colorKey);

      const checkBtn = el('button', {
        type: 'button',
        className: 'circle-check',
        style: `--h: ${colorObj.hue};`,
        'aria-label': `Marcar ${lesson.title} como estudada`,
        innerHTML: UI_ICONS.check
      });

      const row = el(
        'div',
        { className: 'rev-row' },
        checkBtn,
        el(
          'div',
          { className: 'rev-main' },
          el('button', {
            type: 'button',
            className: 'card-open-trigger rev-title',
            textContent: lesson.title,
            onClick: () => onViewLesson?.(lesson.id)
          }),
          el('span', {
            className: 'rev-sub',
            textContent: `${mod ? mod.name : 'Módulo'} · Aula ${String(lesson.number).padStart(2, '0')}`
          })
        ),
        el('span', { className: 'pill-neutral', textContent: 'estudar' })
      );

      const wrap = el('div', { className: 'row-wrap' }, el('div', { className: 'row-inner' }, row));
      checkBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleMarkStudied(lesson, checkBtn, wrap);
      });
      card.appendChild(wrap);
    }

    unstudiedEl.appendChild(card);
  }

  function render() {
    const timeline = engine.getAgendaTimeline();
    renderWeekStrip(timeline);
    renderWeekSummary(timeline);
    renderTimeline(timeline);
    renderUnstudiedSection();
  }

  return { render };
}
