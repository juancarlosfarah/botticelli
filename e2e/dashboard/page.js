// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only

/* Runs in the dashboard: the filter of the matrix and the charts' tooltips. */
(() => {
  const filter = document.querySelector('[data-filter="state"]');
  filter?.addEventListener('change', () => {
    const open = filter.value === 'open';
    for (const row of document.querySelectorAll('.cases tbody tr')) {
      row.hidden = open && row.dataset.state !== 'open';
    }
    for (const area of document.querySelectorAll('.area')) {
      area.hidden = open && !area.querySelector('tr[data-state="open"]');
    }
  });

  const tip = document.getElementById('tip');
  const show = (left, top, title, lines) => {
    tip.replaceChildren(
      ...[title, ...lines].map((text, index) => {
        const element = document.createElement(index ? 'span' : 'strong');
        element.textContent = text;
        element.style.display = 'block';
        return element;
      }),
    );
    tip.hidden = false;
    const { width, height } = tip.getBoundingClientRect();
    tip.style.left = `${Math.min(left + 12, innerWidth - width - 8)}px`;
    tip.style.top = `${Math.max(top - height - 12, 8)}px`;
  };
  const hide = () => {
    tip.hidden = true;
  };

  for (const bar of document.querySelectorAll('.bar')) {
    const point = () => {
      const { right, top } = bar.getBoundingClientRect();
      show(right, top, bar.dataset.tip, [bar.dataset.tipLabel]);
    };
    bar.addEventListener('pointerenter', point);
    bar.addEventListener('focus', point);
    bar.addEventListener('pointerleave', hide);
    bar.addEventListener('blur', hide);
  }

  const trend = document.querySelector('[data-trend]');
  if (trend) {
    const runs = JSON.parse(trend.dataset.trend);
    const crosshair = trend.querySelector('.crosshair');
    trend.addEventListener('pointermove', (event) => {
      const box = trend.getBoundingClientRect();
      const x =
        ((event.clientX - box.left) / box.width) * trend.viewBox.baseVal.width;
      const nearest = runs.reduce((best, run) =>
        Math.abs(run.x - x) < Math.abs(best.x - x) ? run : best,
      );
      crosshair.setAttribute('x1', nearest.x);
      crosshair.setAttribute('x2', nearest.x);
      crosshair.style.visibility = 'visible';
      show(
        event.clientX,
        event.clientY,
        nearest.title,
        nearest.values.map(({ name, value }) => `${value} ${name}`),
      );
    });
    trend.addEventListener('pointerleave', () => {
      crosshair.style.visibility = 'hidden';
      hide();
    });
  }
})();
