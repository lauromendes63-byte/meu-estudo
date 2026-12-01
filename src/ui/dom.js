export function clearChildren(el) {
  if (!el) return;
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
}

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'className') {
      node.className = v;
    } else if (k === 'textContent') {
      node.textContent = v;
    } else if (k === 'innerHTML') {
      node.innerHTML = v;
    } else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) {
        if (dv !== undefined && dv !== null) {
          node.dataset[dk] = String(dv);
        }
      }
    } else if (k === 'style' && typeof v === 'string') {
      node.style.cssText = v;
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v === true) {
      node.setAttribute(k, '');
    } else {
      node.setAttribute(k, String(v));
    }
  }

  for (const child of children.flat()) {
    if (child === undefined || child === null || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
    } else {
      node.appendChild(child);
    }
  }
  return node;
}

export function createSquircleNode(iconKey, colorObj, sizeClass = '') {
  const hue = colorObj?.hue ?? 222;
  return el('div', {
    className: `module-squircle ${sizeClass}`.trim(),
    style: `--h: ${hue}; color: ${colorObj?.ring || colorObj?.hex || '#162654'};`,
    innerHTML: iconKey
  });
}

export function createProgressRingNode({
  ratio = 0,
  size = 40,
  strokeWidth = 4,
  color = 'var(--acc)',
  label = '',
  className = ''
}) {
  const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const half = size / 2;
  const offset = c * (1 - clamped);
  const svg = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="--ring-color:${color}" aria-hidden="true"><circle cx="${half}" cy="${half}" r="${r}" fill="none" stroke="var(--ring-track)" stroke-width="${strokeWidth}"/><circle cx="${half}" cy="${half}" r="${r}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 ${half} ${half})"/></svg>`;

  const box = el('div', {
    className: `ring-box ${className}`.trim(),
    style: `width: ${size}px; height: ${size}px;`
  });
  box.innerHTML = svg;
  if (label !== '') {
    box.appendChild(el('span', { className: 'ring-label tabular-nums', textContent: String(label) }));
  }
  return box;
}
