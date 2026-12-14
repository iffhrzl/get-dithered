/* Turns each side panel into a window with browser-style tabs (one section per tab). */
(function () {
  const win = (panel, title, status) => {
    const bar = document.createElement('div'); bar.className = 'titlebar';
    bar.innerHTML = '<span>┤<b></b>├</span><i aria-hidden="true">_ □ x</i>';
    bar.querySelector('b').textContent = title;
    panel.prepend(bar);
    const st = document.createElement('div'); st.className = 'statusbar'; st.textContent = status; panel.append(st);
    return bar;
  };
  document.querySelectorAll('.panel').forEach((panel) => {
    const secs = [...panel.querySelectorAll(':scope > section')];
    const titles = secs.map((s) => (s.querySelector('h2') || {}).textContent || 'tab');
    const bar = win(panel, panel.classList.contains('source') ? 'source.nfo' : 'look.nfo', panel.classList.contains('source') ? 'what to dither' : 'how it looks');
    const tabs = document.createElement('div'); tabs.className = 'tabs'; tabs.setAttribute('role', 'tablist');
    const btns = titles.map((t, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('role', 'tab');
      b.addEventListener('click', () => show(i)); tabs.append(b); return b;
    });
    bar.after(tabs);
    function show(i) { secs.forEach((s, j) => s.classList.toggle('tab-off', j !== i)); btns.forEach((b, j) => b.setAttribute('aria-selected', String(j === i))); }
    show(0);
  });
  const stage = document.querySelector('.stage');
  if (stage) { const bar = document.createElement('div'); bar.className = 'titlebar'; bar.innerHTML = '<span>┤<b>preview.png</b>├</span><i aria-hidden="true">_ □ x</i>'; stage.prepend(bar); }
})();
