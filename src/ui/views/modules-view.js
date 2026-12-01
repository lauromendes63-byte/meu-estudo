import { clearChildren, createProgressRingNode, createSquircleNode, el } from '../dom.js';
import { getMedicalIconSvg, QUICK_SPECIALTY_PRESETS, UI_ICONS } from '../../icons/medical-icons.js';
import { getColorConfig } from '../../icons/palette.js';
import { showToast, vibrate } from '../feedback.js';

export function createModulesView({
  engine,
  onOpenModuleDetail,
  onOpenCreateModule
}) {
  const statsEl = document.getElementById('modules-stats');
  const countBadge = document.getElementById('modules-count-badge');
  const listEl = document.getElementById('modulos-list');
  const btnCreateModule = document.getElementById('btn-open-create-module');

  btnCreateModule?.addEventListener('click', () => {
    vibrate(8);
    onOpenCreateModule?.(null);
  });

  function renderStats() {
    if (!statsEl) return;
    clearChildren(statsEl);

    const totalLessons = engine.state.lessons.length;
    const studiedLessons = engine.state.lessons.filter((l) => l.isStudied).length;
    const unstudied = totalLessons - studiedLessons;
    const dueToday = engine.getPendingReviews().length;
    const pct = totalLessons > 0 ? Math.round((studiedLessons / totalLessons) * 100) : 0;

    statsEl.append(
      el(
        'div',
        { className: 'surf stat-card' },
        el('div', { className: 'stat-num tabular-nums', textContent: String(unstudied) }),
        el('div', {
          className: 'stat-label',
          textContent: unstudied === 1 ? 'aula a estudar' : 'aulas a estudar'
        })
      ),
      el(
        'div',
        { className: 'surf stat-card' },
        el('div', { className: 'stat-num tabular-nums', textContent: String(dueToday) }),
        el('div', {
          className: 'stat-label',
          textContent: dueToday === 1 ? 'revisão hoje' : 'revisões hoje'
        })
      ),
      el(
        'div',
        { className: 'surf stat-card' },
        el('div', { className: 'stat-num tabular-nums', textContent: `${pct}%` }),
        el('div', { className: 'stat-label', textContent: 'progresso geral' })
      )
    );
  }

  function renderEmptyState() {
    clearChildren(listEl);

    const presetButtons = QUICK_SPECIALTY_PRESETS.slice(0, 6).map((preset) => {
      const colorObj = getColorConfig(preset.color);
      return el(
        'button',
        {
          type: 'button',
          className: 'preset-btn',
          onClick: () => {
            vibrate(12);
            engine.saveModule({
              name: preset.name,
              iconKey: preset.icon,
              colorKey: preset.color
            });
            showToast(`${preset.name} adicionada`);
          }
        },
        createSquircleNode(getMedicalIconSvg(preset.icon), colorObj, 'module-squircle--sm'),
        el('span', { textContent: preset.short })
      );
    });

    const card = el(
      'div',
      { className: 'surf empty-card' },
      el('div', { className: 'empty-icon-box', innerHTML: UI_ICONS.book, 'aria-hidden': 'true' }),
      el('h3', { className: 'empty-title', textContent: 'Seu caderno médico' }),
      el('p', {
        className: 'empty-copy',
        textContent: 'Toque em uma especialidade abaixo para começar ou crie seu próprio módulo.'
      }),
      el('div', { className: 'presets-grid' }, ...presetButtons),
      el(
        'button',
        {
          type: 'button',
          className: 'btn-primary',
          style: 'width: 100%; margin-top: 16px;',
          onClick: () => onOpenCreateModule?.(null)
        },
        el('span', { textContent: '+ Personalizar novo módulo' })
      )
    );

    listEl.appendChild(card);
  }

  function render() {
    renderStats();

    const modules = engine.state.modules;
    if (countBadge) {
      countBadge.textContent = String(modules.length);
    }

    if (!listEl) return;

    if (modules.length === 0) {
      renderEmptyState();
      return;
    }

    clearChildren(listEl);

    const card = el('div', { className: 'surf group-card' });

    for (const mod of modules) {
      const colorObj = getColorConfig(mod.colorKey);
      const prog = engine.getModuleProgress(mod.id);
      const ratio = prog.totalCount > 0 ? prog.studiedCount / prog.totalCount : 0;

      const trailingNodes = [];
      if (prog.pendingStudy > 0) {
        trailingNodes.push(
          el('span', {
            className: 'pill-warn tabular-nums',
            title: `${prog.pendingStudy} a estudar`,
            textContent: String(prog.pendingStudy)
          })
        );
      } else if (prog.totalCount > 0) {
        trailingNodes.push(el('span', { className: 'pill-ok', textContent: 'em dia' }));
      } else {
        trailingNodes.push(el('span', { className: 'pill-neutral', textContent: 'vazio' }));
      }

      trailingNodes.push(
        el('span', {
          className: 'chev-muted icon-sm',
          innerHTML: UI_ICONS.chevronRight,
          'aria-hidden': 'true'
        })
      );

      const row = el(
        'div',
        { className: 'module-row', dataset: { key: mod.id } },
        createProgressRingNode({
          ratio,
          size: 38,
          strokeWidth: 4,
          color: colorObj.ring || colorObj.hex
        }),
        el(
          'div',
          { className: 'module-info' },
          el('button', {
            type: 'button',
            className: 'card-open-trigger module-name',
            'aria-label': `Abrir módulo ${mod.name}`,
            textContent: mod.name,
            onClick: () => {
              vibrate(8);
              onOpenModuleDetail?.(mod.id);
            }
          }),
          el('span', {
            className: 'module-meta tabular-nums',
            textContent:
              prog.totalCount === 0
                ? 'Nenhuma aula cadastrada'
                : `${prog.studiedCount} de ${prog.totalCount} aulas`
          })
        ),
        el('div', { className: 'module-trailing' }, ...trailingNodes)
      );

      card.appendChild(row);
    }

    listEl.appendChild(card);
  }

  return { render };
}
