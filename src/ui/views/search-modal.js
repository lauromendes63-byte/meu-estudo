import { clearChildren, createSquircleNode, el } from '../dom.js';
import { getMedicalIconSvg, UI_ICONS } from '../../icons/medical-icons.js';
import { getColorConfig } from '../../icons/palette.js';
import { wireDialogBackdropDismiss } from '../overlays.js';
import { attachSheetDrag } from '../gestures.js';

export function createSearchModal({ engine, router, onOpenModuleDetail, onViewLesson }) {
  const dlg = document.getElementById('modal-search');
  const dragSurface = dlg?.querySelector('.dialog-card');
  const dragHandle = dlg?.querySelector('[data-dialog-drag]');
  const form = document.getElementById('form-global-search');
  const inputEl = document.getElementById('global-search-input');
  const btnClose = document.getElementById('btn-close-modal-search');
  const resultsEl = document.getElementById('global-search-results');
  const chipBtns = Array.from(document.querySelectorAll('.search-chip-btn'));

  async function close() {
    await router.closeDialogOverlay(dlg);
  }

  wireDialogBackdropDismiss(dlg, close);
  btnClose?.addEventListener('click', close);
  attachSheetDrag({ surface: dragSurface, handle: dragHandle, onDismiss: close });

  function syncActiveChip(currentQuery) {
    for (const btn of chipBtns) {
      const chipVal = btn.dataset.searchChip || '';
      btn.classList.toggle('is-accent', currentQuery.trim() === chipVal);
    }
  }

  function renderResults(rawQuery = '') {
    if (!resultsEl) return;
    clearChildren(resultsEl);
    syncActiveChip(rawQuery);

    const { mode, modules, lessons } = engine.querySearch(rawQuery);

    if (modules.length === 0 && lessons.length === 0) {
      resultsEl.appendChild(
        el(
          'div',
          { style: 'text-align: center; padding: 28px 12px; color: var(--ink-muted); font-size: 0.86rem;' },
          'Nenhum resultado encontrado.'
        )
      );
      return;
    }

    if (modules.length > 0) {
      resultsEl.appendChild(
        el('span', {
          className: 'field-label',
          textContent: mode === 'recent' ? 'Módulos' : `Módulos (${modules.length})`
        })
      );

      const modGrid = el('div', { className: 'search-mod-grid' });
      for (const mod of modules) {
        const colorObj = getColorConfig(mod.colorKey);
        modGrid.appendChild(
          el(
            'button',
            {
              type: 'button',
              className: 'search-mod-btn',
              onClick: async () => {
                await close();
                onOpenModuleDetail?.(mod.id);
              }
            },
            createSquircleNode(getMedicalIconSvg(mod.iconKey), colorObj, 'module-squircle--sm'),
            el('span', { textContent: mod.name })
          )
        );
      }
      resultsEl.appendChild(modGrid);
    }

    if (lessons.length > 0) {
      resultsEl.appendChild(
        el('span', {
          className: 'field-label',
          textContent: mode === 'recent' ? 'Aulas recentes' : `Aulas (${lessons.length})`
        })
      );

      const card = el('div', { className: 'surf group-card' });
      for (const lesson of lessons) {
        const mod = engine.getModule(lesson.moduleId);
        card.appendChild(
          el(
            'button',
            {
              type: 'button',
              className: 'lesson-row',
              style: 'width: 100%; text-align: left;',
              onClick: async () => {
                await close();
                onViewLesson?.(lesson.id);
              }
            },
            el('span', {
              className: 'lesson-num tabular-nums',
              textContent: String(lesson.number || 1).padStart(2, '0')
            }),
            el(
              'div',
              { className: 'lesson-main' },
              el('span', { className: 'lesson-title', textContent: lesson.title }),
              el('div', {
                className: 'lesson-sub-meta',
                textContent: `${mod ? mod.name : 'Módulo'} · ${lesson.isStudied ? 'Estudada' : 'A estudar'}`
              })
            ),
            el('span', {
              className: 'chev-muted icon-sm',
              innerHTML: UI_ICONS.chevronRight,
              'aria-hidden': 'true'
            })
          )
        );
      }
      resultsEl.appendChild(card);
    }
  }

  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    renderResults(inputEl?.value || '');
  });

  inputEl?.addEventListener('input', () => {
    renderResults(inputEl.value);
  });

  for (const btn of chipBtns) {
    btn.addEventListener('click', () => {
      const val = btn.dataset.searchChip || '';
      if (inputEl) inputEl.value = val;
      renderResults(val);
    });
  }

  function open() {
    if (inputEl) inputEl.value = '';
    renderResults('');
    router.openDialogOverlay(dlg);
    setTimeout(() => inputEl?.focus(), 140);
  }

  return { open };
}
