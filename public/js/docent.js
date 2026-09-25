import { api, h, toast, fmtAgo, fmtMinutes, fmtBytes, logout } from './api.js';
import { CHECK_TYPES, describeCheck } from './checks.js';
import { SONGS, songChannels } from './songs/index.js';

const main = document.getElementById('main');
document.getElementById('logout').onclick = logout;

let current = 'voortgang';
let refreshTimer;

const TABS = { voortgang: renderProgress, klassen: renderClasses, opdrachten: renderAssignments, multitracks: renderMultitracks };

function show(tab, arg) {
  current = tab;
  clearInterval(refreshTimer);
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  main.replaceChildren(h('p', { class: 'muted' }, 'Laden…'));
  history.replaceState(null, '', '#' + tab);
  TABS[tab](arg).catch(err);
}
document.querySelectorAll('#tabs button').forEach(b => (b.onclick = () => show(b.dataset.tab)));

function err(e) {
  if (e.status === 401) { location.href = '/'; return; }
  toast(e.message, 'bad');
}

function modal(...children) {
  const back = h('div', { class: 'modal-back' });
  const box = h('div', { class: 'modal' }, ...children);
  back.append(box);
  back.addEventListener('mousedown', e => { if (e.target === back) close(); });
  const close = () => back.remove();
  document.body.append(back);
  return { close, box };
}

// ================= VOORTGANG =================
let progressClassId = null;

async function renderProgress() {
  const { classes } = await api('/admin/classes');
  if (!classes.length) {
    main.replaceChildren(h('div', { class: 'card' },
      h('h2', {}, 'Welkom!'),
      h('p', {}, 'Begin met het aanmaken van een klas. Daarna kun je opdrachten klaarzetten en hier de voortgang volgen.'),
      h('button', { class: 'primary', onclick: () => show('klassen') }, 'Klas aanmaken')));
    return;
  }
  if (!classes.find(c => c.id === progressClassId)) progressClassId = Number(localStorage.getItem('mt_class')) || classes[0].id;
  if (!classes.find(c => c.id === progressClassId)) progressClassId = classes[0].id;

  const select = h('select', { style: { width: 'auto' } }, classes.map(c => h('option', { value: c.id, selected: c.id === progressClassId }, c.name)));
  select.onchange = () => { progressClassId = Number(select.value); try { localStorage.setItem('mt_class', progressClassId); } catch {} load(); };
  const info = h('span', { class: 'small muted' });
  const body = h('div');
  main.replaceChildren(
    h('div', { class: 'row', style: { marginBottom: '16px' } },
      h('h1', { style: { margin: 0 } }, 'Voortgang'), select,
      h('div', { class: 'spacer', style: { flex: 1 } }), info,
      h('a', { class: 'btn small', href: '#', onclick: e => { e.preventDefault(); location.href = `/api/admin/export/${progressClassId}`; } }, '⬇ Exporteer CSV')),
    body);

  async function load() {
    const d = await api(`/admin/progress/${progressClassId}`);
    info.textContent = `Klascode ${d.class.code} · ${d.students.length} leerlingen · ververst ${new Date().toLocaleTimeString('nl-NL')}`;
    if (!d.assignments.length) {
      body.replaceChildren(h('div', { class: 'card' }, h('p', {}, 'Er staan nog geen opdrachten klaar voor deze klas. Ga naar ', h('a', { href: '#', onclick: e => { e.preventDefault(); show('klassen'); } }, 'Klassen'), ' om opdrachten te koppelen.')));
      return;
    }
    if (!d.students.length) {
      body.replaceChildren(h('div', { class: 'card' }, h('p', {}, `Nog geen leerlingen ingelogd. Laat ze inloggen op deze site met klascode `, h('strong', { class: 'code-big' }, d.class.code), '.')));
      return;
    }
    const mixOf = (s, a) => d.mixes.find(m => m.student_id === s.id && m.assignment_id === a.id);
    // samenvatting per opdracht
    const summary = h('div', { class: 'grid two', style: { marginBottom: '16px' } }, d.assignments.map(a => {
      const ms = d.mixes.filter(m => m.assignment_id === a.id);
      const started = ms.length, submitted = ms.filter(m => m.status === 'ingeleverd').length;
      const avg = ms.length && a.max_score ? Math.round((ms.reduce((s, m) => s + m.score, 0) / ms.length / a.max_score) * 100) : null;
      return h('div', { class: 'card', style: { marginBottom: 0 } },
        h('h3', {}, a.title),
        h('div', { class: 'row' },
          h('span', { class: 'badge' }, `${started}/${d.students.length} begonnen`),
          h('span', { class: 'badge ok' }, `${submitted} ingeleverd`),
          avg != null ? h('span', { class: 'badge accent' }, `gem. ${avg}% goed`) : null));
    }));
    const table = h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Leerling'), h('th', {}, 'Laatst actief'), d.assignments.map(a => h('th', {}, a.lesson_title ? h('div', { class: 'th-lesson' }, a.lesson_title) : null, a.title)))),
      h('tbody', {}, d.students.map(s => h('tr', {},
        h('td', {}, h('strong', {}, s.name)),
        h('td', { class: 'small muted' }, fmtAgo(s.last_seen)),
        d.assignments.map(a => {
          const m = mixOf(s, a);
          if (!m) return h('td', {}, h('span', { class: 'small muted' }, 'niet gestart'));
          const pct = a.max_score ? Math.round((m.score / a.max_score) * 100) : null;
          const st = m.status === 'ingeleverd' ? h('span', { class: 'badge ok' }, 'ingeleverd') : h('span', { class: 'badge warn' }, 'bezig');
          return h('td', {}, h('div', { class: 'progress-cell', title: 'Klik voor details', onclick: () => openMix(m.id, load) },
            h('div', { class: 'row', style: { gap: '4px' } }, pct != null ? h('strong', {}, `${m.score}/${a.max_score}`) : null, st),
            pct != null ? h('div', { class: 'bar' }, h('i', { style: { width: pct + '%', background: pct >= 80 ? 'var(--ok)' : pct >= 50 ? 'var(--warn)' : 'var(--bad)' } })) : null,
            h('span', { class: 'small muted' }, `${fmtMinutes(m.time_spent)} · ${fmtAgo(m.updated_at)}`),
            m.grade ? h('span', { class: 'small' }, `cijfer: ${m.grade}`) : null));
        })))));
    body.replaceChildren(summary, h('div', { class: 'card table-wrap' }, table),
      h('p', { class: 'small muted' }, 'Deze pagina ververst elke 15 seconden automatisch.'));
  }
  await load();
  refreshTimer = setInterval(() => load().catch(() => {}), 15000);
}

async function openMix(id, reload) {
  const d = await api(`/admin/mixes/${id}`);
  const m = d.mix, a = d.assignment;
  const names = a.multitrack.demo ? songChannels(a.multitrack.song) : Array.from({ length: 32 }, (_, i) => a.multitrack.stems.find(s => s.channel === i + 1)?.name || '');
  const feedback = h('textarea', { placeholder: 'Feedback voor de leerling…' });
  feedback.value = m.feedback || '';
  const grade = h('input', { type: 'text', placeholder: 'bijv. 7,5 of V/G', style: { width: '160px' } });
  grade.value = m.grade || '';
  const { close } = modal(
    h('h2', {}, `${d.student.name} – ${a.title}`),
    h('div', { class: 'row', style: { marginBottom: '10px' } },
      h('span', { class: 'badge ' + (m.status === 'ingeleverd' ? 'ok' : 'warn') }, m.status),
      h('span', { class: 'badge accent' }, `${m.score}/${m.max_score} controles goed`),
      h('span', { class: 'small muted' }, `${fmtMinutes(m.time_spent)} gewerkt · laatst opgeslagen ${fmtAgo(m.updated_at)}`)),
    a.checks.length ? h('ul', { class: 'checklist' }, a.checks.map((c, k) => {
      const r = m.results?.find(x => x.id === c.id) || m.results?.[k];
      return h('li', {}, h('span', { class: 'icon ' + (r?.pass ? 'pass' : 'fail') }, r?.pass ? '✓' : '✗'),
        h('span', {}, describeCheck(c, names), r?.info ? h('span', { class: 'small muted' }, ` — ${r.info}`) : null));
    })) : h('p', { class: 'muted' }, 'Deze opdracht heeft geen automatische controles.'),
    h('div', { class: 'stack', style: { marginTop: '16px' } },
      h('div', {}, h('label', {}, 'Feedback'), feedback),
      h('div', {}, h('label', {}, 'Cijfer / beoordeling'), grade)),
    h('div', { class: 'row', style: { marginTop: '16px' } },
      h('button', { class: 'primary', onclick: async () => {
        try {
          await api(`/admin/mixes/${id}`, { method: 'PATCH', body: { feedback: feedback.value, grade: grade.value } });
          toast('Opgeslagen'); close(); reload?.();
        } catch (e) { err(e); }
      } }, 'Opslaan'),
      h('a', { class: 'btn', href: `/mixer.html?mix=${id}`, target: '_blank' }, '🎧 Beluister mix'),
      m.status === 'ingeleverd' ? h('button', { onclick: async () => {
        await api(`/admin/mixes/${id}`, { method: 'PATCH', body: { status: 'bezig' } }).catch(err);
        toast('Leerling kan weer verder werken'); close(); reload?.();
      } }, 'Terugzetten naar "bezig"') : null,
      h('button', { onclick: () => close() }, 'Sluiten')));
}

// ================= KLASSEN =================
// Groepeert opdrachten per les (in de volgorde van de lessen), "zonder les" achteraan.
function groupByLesson(assignments, lessons) {
  const groups = lessons.map(l => ({ lesson: l, items: assignments.filter(a => a.lesson_id === l.id) }));
  const loose = assignments.filter(a => !lessons.some(l => l.id === a.lesson_id));
  if (loose.length) groups.push({ lesson: null, items: loose });
  return groups;
}

async function renderClasses() {
  const [{ classes }, { assignments }, { lessons }] = await Promise.all([api('/admin/classes'), api('/admin/assignments'), api('/admin/lessons')]);
  const name = h('input', { type: 'text', placeholder: 'bijv. 3B geluidstechniek' });
  const create = h('form', { class: 'card row', onsubmit: async e => {
    e.preventDefault();
    try { await api('/admin/classes', { method: 'POST', body: { name: name.value } }); show('klassen'); } catch (ex) { err(ex); }
  } }, h('div', { style: { flex: 1, minWidth: '220px' } }, h('label', {}, 'Nieuwe klas'), name), h('button', { class: 'primary', style: { alignSelf: 'flex-end' } }, 'Aanmaken'));

  const cards = classes.map(c => {
    const selected = new Set(c.assignment_ids);
    const save = async () => {
      try { await api(`/admin/classes/${c.id}/assignments`, { method: 'PUT', body: { assignmentIds: [...selected] } }); toast('Opdrachten bijgewerkt'); } catch (e) { err(e); }
    };
    const groupsEl = h('div', { class: 'lesson-picker' });
    const draw = () => groupsEl.replaceChildren(...groupByLesson(assignments, lessons).map(g => {
      const n = g.items.filter(a => selected.has(a.id)).length;
      const all = h('input', { type: 'checkbox', checked: n > 0 && n === g.items.length });
      all.indeterminate = n > 0 && n < g.items.length;
      all.onchange = () => { g.items.forEach(a => (all.checked ? selected.add(a.id) : selected.delete(a.id))); draw(); save(); };
      return h('div', { class: 'lesson-group' },
        h('label', { class: 'lesson-head' }, all, g.lesson ? g.lesson.title : 'Zonder les', h('span', { class: 'small muted' }, ` (${n}/${g.items.length})`)),
        ...g.items.map(a => {
          const cb = h('input', { type: 'checkbox', checked: selected.has(a.id) });
          cb.onchange = () => { cb.checked ? selected.add(a.id) : selected.delete(a.id); draw(); save(); };
          return h('label', { class: 'lesson-item' }, cb, a.title);
        }));
    }));
    draw();
    const link = `${location.origin}/?klas=${c.code}`;
    return h('div', { class: 'card' },
      h('div', { class: 'row', style: { justifyContent: 'space-between' } },
        h('div', {}, h('h2', { style: { marginBottom: '4px' } }, c.name),
          h('span', { class: 'badge ' + (c.active ? 'ok' : 'bad') }, c.active ? 'open' : 'gesloten'), ' ',
          h('span', { class: 'small muted' }, `${c.student_count} leerlingen`)),
        h('div', { style: { textAlign: 'right' } }, h('div', { class: 'small muted' }, 'Klascode'), h('div', { class: 'code-big' }, c.code))),
      h('p', { class: 'small muted' }, 'Inloglink voor leerlingen: ', h('a', { href: link, target: '_blank' }, link)),
      h('h3', {}, 'Lessen en opdrachten voor deze klas'),
      assignments.length ? groupsEl : h('p', { class: 'muted' }, 'Maak eerst een opdracht aan.'),
      h('div', { class: 'row', style: { marginTop: '16px' } },
        h('button', { onclick: () => showStudents(c) }, '👥 Leerlingen'),
        h('button', { onclick: async () => { await api(`/admin/classes/${c.id}`, { method: 'PATCH', body: { active: !c.active } }).catch(err); show('klassen'); } }, c.active ? 'Klas sluiten' : 'Klas openen'),
        h('button', { onclick: async () => {
          const n = prompt('Nieuwe naam voor de klas', c.name);
          if (n) { await api(`/admin/classes/${c.id}`, { method: 'PATCH', body: { name: n } }).catch(err); show('klassen'); }
        } }, 'Hernoemen'),
        h('button', { onclick: async () => {
          if (!confirm('Nieuwe klascode maken? De oude code werkt dan niet meer (ingelogde leerlingen blijven ingelogd).')) return;
          await api(`/admin/classes/${c.id}`, { method: 'PATCH', body: { newCode: true } }).catch(err); show('klassen');
        } }, 'Nieuwe code'),
        h('button', { class: 'danger', onclick: async () => {
          if (!confirm(`Klas "${c.name}" verwijderen? Alle leerlingen en hun mixen worden ook verwijderd!`)) return;
          await api(`/admin/classes/${c.id}`, { method: 'DELETE' }).catch(err); show('klassen');
        } }, 'Verwijderen')));
  });
  main.replaceChildren(h('h1', {}, 'Klassen'), create, ...cards);
}

async function showStudents(c) {
  const { students } = await api(`/admin/classes/${c.id}/students`);
  const { close } = modal(
    h('h2', {}, `Leerlingen – ${c.name}`),
    students.length ? h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Naam'), h('th', {}, 'Laatst actief'), h('th', {}, ''))),
      h('tbody', {}, students.map(s => h('tr', {},
        h('td', {}, s.name, s.has_pin ? null : h('span', { class: 'badge warn', style: { marginLeft: '6px' } }, 'pin gereset')),
        h('td', { class: 'small muted' }, fmtAgo(s.last_seen)),
        h('td', { class: 'row', style: { justifyContent: 'flex-end' } },
          h('button', { class: 'small', onclick: async () => {
            await api(`/admin/students/${s.id}/reset-pin`, { method: 'POST' }).catch(err);
            toast(`${s.name} kan bij de volgende keer inloggen een nieuwe pincode kiezen`); close(); showStudents(c);
          } }, 'Reset pincode'),
          h('button', { class: 'small danger', onclick: async () => {
            if (!confirm(`${s.name} en al zijn/haar werk verwijderen?`)) return;
            await api(`/admin/students/${s.id}`, { method: 'DELETE' }).catch(err); close(); showStudents(c);
          } }, 'Verwijderen')))))) : h('p', { class: 'muted' }, 'Nog geen leerlingen. Leerlingen maken zelf een account aan door in te loggen met de klascode.'),
    h('div', { class: 'row', style: { marginTop: '16px' } }, h('button', { onclick: () => close() }, 'Sluiten')));
}

// ================= LESSEN & OPDRACHTEN =================
async function renderAssignments() {
  const [{ assignments }, { multitracks }, { lessons }] = await Promise.all([api('/admin/assignments'), api('/admin/multitracks'), api('/admin/lessons')]);
  const ctx = { multitracks, lessons, assignments };

  const moveLesson = async (k, dir) => {
    const order = lessons.slice();
    const [l] = order.splice(k, 1);
    order.splice(k + dir, 0, l);
    try {
      await Promise.all(order.map((x, i) => api(`/admin/lessons/${x.id}`, { method: 'PUT', body: { ...x, position: i } })));
      show('opdrachten');
    } catch (e) { err(e); }
  };
  const moveAssignment = async (g, k, dir) => {
    const ids = g.items.map(a => a.id);
    const [id] = ids.splice(k, 1);
    ids.splice(k + dir, 0, id);
    try { await api(`/admin/lessons/${g.lesson.id}/order`, { method: 'PUT', body: { assignmentIds: ids } }); show('opdrachten'); } catch (e) { err(e); }
  };

  const groups = groupByLesson(assignments, lessons);
  main.replaceChildren(
    h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '12px' } },
      h('h1', { style: { margin: 0 } }, 'Lessen & opdrachten'),
      h('div', { class: 'row' },
        h('button', { onclick: () => editLesson(null, lessons) }, '+ Nieuwe les'),
        h('button', { class: 'primary', onclick: () => editAssignment(null, ctx) }, '+ Nieuwe opdracht'))),
    groups.length ? h('span') : h('p', { class: 'muted' }, 'Nog geen lessen of opdrachten.'),
    ...groups.map(g => {
      const li = g.lesson ? lessons.indexOf(g.lesson) : -1;
      return h('div', { class: 'card' },
        h('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'flex-start' } },
          h('div', { style: { flex: 1, minWidth: '240px' } },
            h('h2', { style: { marginBottom: '4px' } }, g.lesson ? `Les ${li + 1}: ${g.lesson.title}` : 'Opdrachten zonder les'),
            g.lesson?.description ? h('p', { class: 'small muted', style: { whiteSpace: 'pre-line', margin: 0 } }, g.lesson.description) : null),
          g.lesson ? h('div', { class: 'row' },
            h('button', { class: 'small', title: 'Les omhoog', disabled: li === 0, onclick: () => moveLesson(li, -1) }, '↑'),
            h('button', { class: 'small', title: 'Les omlaag', disabled: li === lessons.length - 1, onclick: () => moveLesson(li, 1) }, '↓'),
            h('button', { class: 'small', onclick: () => editLesson(g.lesson, lessons) }, 'Les bewerken'),
            h('button', { class: 'small', onclick: () => editAssignment({ lesson_id: g.lesson.id, position: g.items.length }, ctx) }, '+ Opdracht'),
            h('button', { class: 'small danger', onclick: async () => {
              if (!confirm(`Les "${g.lesson.title}" verwijderen? De opdrachten blijven bestaan (zonder les).`)) return;
              await api(`/admin/lessons/${g.lesson.id}`, { method: 'DELETE' }).catch(err); show('opdrachten');
            } }, 'Verwijderen')) : null),
        h('div', { class: 'assignment-list' }, g.items.map((a, k) => h('div', { class: 'assignment-row' },
          g.lesson ? h('div', { class: 'order-btns' },
            h('button', { class: 'small', disabled: k === 0, title: 'Omhoog', onclick: () => moveAssignment(g, k, -1) }, '↑'),
            h('button', { class: 'small', disabled: k === g.items.length - 1, title: 'Omlaag', onclick: () => moveAssignment(g, k, 1) }, '↓')) : null,
          h('div', { style: { flex: 1, minWidth: '220px' } },
            h('strong', {}, a.title),
            h('div', { class: 'small muted' }, `${a.multitrack_name} · ${a.checks.length} controles${a.has_start_state ? ' · met startmix' : ''}${a.show_feedback ? '' : ' · feedback verborgen'}`)),
          h('div', { class: 'row' },
            h('a', { class: 'btn small', href: `/mixer.html?opdracht=${a.id}`, target: '_blank' }, '🎚️ Voorbeeld'),
            h('button', { class: 'small', onclick: () => editAssignment(a, ctx) }, 'Bewerken'),
            h('button', { class: 'small', onclick: () => editAssignment({ ...a, id: null, title: a.title + ' (kopie)', position: g.items.length }, ctx) }, 'Kopiëren'),
            h('button', { class: 'small danger', onclick: async () => {
              if (!confirm(`Opdracht "${a.title}" verwijderen? Ook alle mixen van leerlingen voor deze opdracht worden verwijderd.`)) return;
              await api(`/admin/assignments/${a.id}`, { method: 'DELETE' }).catch(err); show('opdrachten');
            } }, 'Verwijderen'))))));
    }),
  );
}

function editLesson(lesson, lessons) {
  const title = h('input', { type: 'text', value: lesson?.title || '' });
  const desc = h('textarea', { rows: 5, placeholder: 'Leerdoelen of korte uitleg (zien leerlingen boven de opdrachten)' });
  desc.value = lesson?.description || '';
  const { close } = modal(
    h('h2', {}, lesson ? 'Les bewerken' : 'Nieuwe les'),
    h('div', { class: 'stack' }, h('div', {}, h('label', {}, 'Titel'), title), h('div', {}, h('label', {}, 'Omschrijving'), desc)),
    h('div', { class: 'row', style: { marginTop: '16px' } },
      h('button', { class: 'primary', onclick: async () => {
        const body = { title: title.value, description: desc.value, position: lesson ? lesson.position : lessons.length };
        try {
          if (lesson) await api(`/admin/lessons/${lesson.id}`, { method: 'PUT', body });
          else await api('/admin/lessons', { method: 'POST', body });
          close(); show('opdrachten');
        } catch (e) { err(e); }
      } }, 'Opslaan'),
      h('button', { onclick: () => close() }, 'Annuleren')));
  title.focus();
}

async function editAssignment(a, { multitracks, lessons }) {
  a = { title: '', description: '', multitrack_id: null, demo_song: 'popsong', checks: [], show_feedback: true, start_fader: 0, lesson_id: null, position: 0, ...(a || {}) };
  const mtCache = {};
  async function channelNames(src) {
    if (src.startsWith('demo:')) return songChannels(src.slice(5));
    const mtId = Number(src.slice(3));
    if (!mtCache[mtId]) {
      const { multitrack } = await api(`/admin/multitracks/${mtId}`);
      mtCache[mtId] = Array.from({ length: 32 }, (_, i) => multitrack.stems.find(s => s.channel === i + 1)?.name || '');
    }
    return mtCache[mtId];
  }

  const title = h('input', { type: 'text', value: a.title });
  const desc = h('textarea', { rows: 8 });
  desc.value = a.description || '';
  const cur = a.multitrack_id ? `mt:${a.multitrack_id}` : `demo:${a.demo_song || 'popsong'}`;
  const mt = h('select', {},
    h('optgroup', { label: 'Ingebouwde demo-songs' }, Object.entries(SONGS).map(([id, s]) => h('option', { value: `demo:${id}`, selected: cur === `demo:${id}` }, `${s.name} – ${s.channels.length} sporen`))),
    multitracks.length ? h('optgroup', { label: 'Eigen multitracks' }, multitracks.map(m => h('option', { value: `mt:${m.id}`, selected: cur === `mt:${m.id}` }, `${m.name} (${m.stem_count} sporen)`))) : null);
  const mtInfo = h('div', { class: 'small muted', style: { marginTop: '6px' } });
  const showInfo = () => (mtInfo.textContent = mt.value.startsWith('demo:') ? SONGS[mt.value.slice(5)].info : '');
  showInfo();
  const lesson = h('select', {},
    h('option', { value: '' }, '— geen les —'),
    lessons.map((l, i) => h('option', { value: l.id, selected: l.id === a.lesson_id }, `Les ${i + 1}: ${l.title}`)));
  const fb = h('input', { type: 'checkbox', checked: a.show_feedback });
  const sf = h('select', { style: { width: 'auto' } },
    [[0, 'Op 0 dB'], [-10, 'Op -10 dB'], [-90, 'Dicht (-∞)']].map(([v, l]) => h('option', { value: v, selected: Number(a.start_fader) === v }, l)));
  let checks = structuredClone(a.checks || []);
  const list = h('div');
  let names = await channelNames(cur);

  const chOptions = (val) => names.map((n, i) => h('option', { value: i + 1, selected: Number(val) === i + 1 }, `${i + 1}${n ? ' · ' + n : ''}`));

  function drawChecks() {
    list.replaceChildren(...[
      checks.length ? h('div', { class: 'check-row small muted' }, h('span', {}, 'Soort controle'), h('span', {}, 'Kanaal'), h('span', {}, 'T.o.v. kanaal'), h('span', {}, 'Min'), h('span', {}, 'Max'), h('span', {}, 'Eigen omschrijving (optioneel)'), h('span')) : null,
      ...checks.map((c, k) => {
        const t = CHECK_TYPES[c.type];
        const type = h('select', {}, Object.entries(CHECK_TYPES).map(([key, v]) => h('option', { value: key, selected: key === c.type }, v.label)));
        type.onchange = () => { const nt = CHECK_TYPES[type.value]; checks[k] = { id: c.id, type: type.value, channel: c.channel || 1, channel2: c.channel2 || 2, min: nt.min, max: nt.max, value: true }; drawChecks(); };
        const ch = t.channel ? h('select', { onchange: e => (c.channel = Number(e.target.value)) }, chOptions(c.channel)) : h('span', { class: 'small muted' }, 'master');
        const ch2 = t.channel2 ? h('select', { onchange: e => (c.channel2 = Number(e.target.value)) }, chOptions(c.channel2)) : h('span');
        const num = key => t.range ? h('input', { type: 'number', step: 'any', value: c[key] ?? '', title: t.unit, oninput: e => (c[key] = e.target.value === '' ? null : Number(e.target.value)) }) : h('span');
        const min = t.bool
          ? h('select', { onchange: e => (c.value = e.target.value === '1') }, h('option', { value: '1', selected: c.value }, 'aan'), h('option', { value: '0', selected: !c.value }, 'uit'))
          : num('min');
        const label = h('input', { type: 'text', value: c.label || '', placeholder: describeCheck({ ...c, label: '' }, names), oninput: e => (c.label = e.target.value) });
        return h('div', { class: 'check-row' }, type, ch, ch2, min, num('max'), label,
          h('button', { class: 'small danger', title: 'Verwijderen', onclick: () => { checks.splice(k, 1); drawChecks(); } }, '✕'));
      }),
    ].filter(Boolean));
  }
  mt.onchange = async () => { showInfo(); names = await channelNames(mt.value); drawChecks(); };
  const newId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  drawChecks();

  const save = async () => {
    const isDemo = mt.value.startsWith('demo:');
    const body = {
      title: title.value, description: desc.value, checks, show_feedback: fb.checked, start_fader: Number(sf.value),
      multitrack_id: isDemo ? null : Number(mt.value.slice(3)), demo_song: isDemo ? mt.value.slice(5) : 'popsong',
      lesson_id: lesson.value ? Number(lesson.value) : null, position: a.position || 0,
    };
    try {
      if (a.id) await api(`/admin/assignments/${a.id}`, { method: 'PUT', body });
      else await api('/admin/assignments', { method: 'POST', body });
      toast('Opdracht opgeslagen');
      show('opdrachten');
    } catch (e) { err(e); }
  };

  main.replaceChildren(
    h('h1', {}, a.id ? 'Opdracht bewerken' : 'Nieuwe opdracht'),
    h('div', { class: 'card stack' },
      h('div', {}, h('label', {}, 'Titel'), title),
      h('div', {}, h('label', {}, 'Uitleg voor de leerling'), desc),
      h('div', { class: 'grid two' },
        h('div', {}, h('label', {}, 'Audio (song)'), mt, mtInfo),
        h('div', {}, h('label', {}, 'Les'), lesson)),
      h('div', {}, h('label', {}, 'Startstand van de faders'), sf,
        a.has_start_state ? h('div', { class: 'small muted', style: { marginTop: '6px' } }, 'Deze opdracht heeft een eigen startmix (die gaat voor). ',
          h('a', { href: '#', onclick: async e => {
            e.preventDefault();
            if (!confirm('Startmix wissen?')) return;
            await api(`/admin/assignments/${a.id}/start-state`, { method: 'PUT', body: { state: null } }).catch(err);
            a.has_start_state = false; toast('Startmix gewist'); e.target.parentElement.remove();
          } }, 'Startmix wissen')) : h('div', { class: 'small muted', style: { marginTop: '6px' } }, 'Tip: sla de opdracht op, open het voorbeeld en klik daar op "Opslaan als startmix" om een eigen beginstand te maken (bijv. een bewust slechte mix die leerlingen moeten verbeteren).')),
      h('label', { style: { display: 'flex', gap: '8px', alignItems: 'center', fontWeight: 400 } }, fb, 'Leerling ziet de controlelijst en score live tijdens het mixen')),
    h('div', { class: 'card' },
      h('h2', {}, 'Automatische controles'),
      h('p', { class: 'small muted' }, 'Elke controle is 1 punt. De mengtafel controleert de instellingen van de leerling. "Gemeten piek", "gain reduction" en "master clipt niet" worden gemeten terwijl de leerling afspeelt.'),
      list,
      h('div', { class: 'row', style: { marginTop: '10px' } },
        h('button', { onclick: () => { checks.push({ id: newId(), type: 'fader', channel: 1, min: -10, max: 0 }); drawChecks(); } }, '+ Controle toevoegen'),
        h('button', { onclick: () => {
          names.forEach((n, i) => { if (n) checks.push({ id: newId(), type: 'peak', channel: i + 1, min: -18, max: -6 }); });
          drawChecks();
        } }, '+ Gain staging voor alle kanalen'),
        h('button', { onclick: () => { checks.push({ id: newId(), type: 'no_clip' }); drawChecks(); } }, '+ Master clipt niet'))),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: save }, 'Opslaan'),
      h('button', { onclick: () => show('opdrachten') }, 'Annuleren')));
}

// ================= MULTITRACKS =================
async function renderMultitracks(openId) {
  const { multitracks } = await api('/admin/multitracks');
  const name = h('input', { type: 'text', placeholder: 'Naam van het nummer' });
  const artist = h('input', { type: 'text', placeholder: 'Artiest (optioneel)' });
  main.replaceChildren(
    h('h1', {}, 'Multitracks'),
    h('div', { class: 'card' },
      h('p', { class: 'small muted', style: { marginTop: 0 } },
        'Upload per kanaal één audiobestand (wav, mp3, ogg, flac of m4a). Tip: gebruik fragmenten van 1 à 2 minuten en mp3/ogg, zodat de mengtafel ook op eenvoudige laptops snel laadt. ',
        'Gratis multitracks voor onderwijs vind je o.a. in de ', h('a', { href: 'https://cambridge-mt.com/ms3/mtk/', target: '_blank', rel: 'noopener' }, 'Cambridge-MT bibliotheek'), '.'),
      h('form', { class: 'row', onsubmit: async e => {
        e.preventDefault();
        try { const { id } = await api('/admin/multitracks', { method: 'POST', body: { name: name.value, artist: artist.value } }); renderMultitracks(id); } catch (ex) { err(ex); }
      } }, h('div', { style: { flex: 1, minWidth: '200px' } }, name), h('div', { style: { flex: 1, minWidth: '160px' } }, artist), h('button', { class: 'primary' }, 'Nieuwe multitrack'))),
    ...multitracks.map(m => h('div', { class: 'card' },
      h('div', { class: 'row', style: { justifyContent: 'space-between' } },
        h('div', {}, h('h2', { style: { marginBottom: '2px' } }, m.name), h('span', { class: 'small muted' }, `${m.artist ? m.artist + ' · ' : ''}${m.stem_count} sporen · ${fmtBytes(m.total_size)}`)),
        h('div', { class: 'row' },
          h('button', { onclick: () => renderMultitracks(m.id) }, 'Sporen beheren'),
          h('button', { class: 'danger', onclick: async () => {
            if (!confirm(`Multitrack "${m.name}" en alle audio verwijderen?`)) return;
            try { await api(`/admin/multitracks/${m.id}`, { method: 'DELETE' }); renderMultitracks(); } catch (e) { err(e); }
          } }, 'Verwijderen'))),
      m.id === openId ? h('div', { id: 'stemEditor' }) : null)),
  );
  if (openId) await stemEditor(openId);
}

function uploadStem(mtId, ch, file, name, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `/api/admin/multitracks/${mtId}/stems/${ch}`);
    xhr.setRequestHeader('content-type', file.type || 'application/octet-stream');
    xhr.setRequestHeader('x-stem-name', encodeURIComponent(name));
    xhr.upload.onprogress = e => onProgress?.(e.loaded, e.total);
    xhr.onload = () => {
      if (xhr.status < 300) resolve();
      else { let m = 'Upload mislukt'; try { m = JSON.parse(xhr.responseText).error; } catch {} reject(new Error(m)); }
    };
    xhr.onerror = () => reject(new Error('Netwerkfout bij uploaden'));
    xhr.send(file);
  });
}

const stemName = f => f.name.replace(/\.[^.]+$/, '').replace(/^[\d\s._-]+/, '').replace(/[_]+/g, ' ').trim().slice(0, 20) || f.name.slice(0, 20);

async function stemEditor(mtId) {
  const wrap = document.getElementById('stemEditor');
  const { multitrack } = await api(`/admin/multitracks/${mtId}`);
  const status = h('div', { class: 'small', style: { minHeight: '1.5em', margin: '8px 0' } });
  const multi = h('input', { type: 'file', multiple: true, accept: 'audio/*', style: { display: 'none' } });
  const drop = h('div', { class: 'dropzone' },
    h('p', { style: { margin: '0 0 8px' } }, 'Sleep hier meerdere audiobestanden tegelijk naartoe, of ',
      h('a', { href: '#', onclick: e => { e.preventDefault(); multi.click(); } }, 'kies bestanden'), '.'),
    h('p', { class: 'small', style: { margin: 0 } }, 'Ze worden op alfabetische volgorde (bestandsnaam) over de eerste lege kanalen verdeeld.'));

  async function bulk(files) {
    files = [...files].filter(f => f.type.startsWith('audio/') || /\.(wav|mp3|ogg|flac|m4a|aac|aif|aiff)$/i.test(f.name))
      .sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true }));
    const used = new Set(multitrack.stems.map(s => s.channel));
    const free = Array.from({ length: 32 }, (_, i) => i + 1).filter(c => !used.has(c));
    if (files.length > free.length) { toast(`Er zijn nog maar ${free.length} kanalen vrij`, 'bad'); files = files.slice(0, free.length); }
    for (let k = 0; k < files.length; k++) {
      const f = files[k];
      try {
        await uploadStem(mtId, free[k], f, stemName(f), (l, t) => (status.textContent = `Uploaden ${k + 1}/${files.length}: ${f.name} (${Math.round((l / t) * 100)}%)`));
      } catch (e) { toast(`${f.name}: ${e.message}`, 'bad'); }
    }
    status.textContent = '';
    renderMultitracks(mtId);
  }
  multi.onchange = () => bulk(multi.files);
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); bulk(e.dataTransfer.files); });

  const rows = Array.from({ length: 32 }, (_, i) => {
    const ch = i + 1;
    const stem = multitrack.stems.find(s => s.channel === ch);
    const nameIn = h('input', { type: 'text', value: stem?.name || '', placeholder: stem ? '' : 'leeg', disabled: !stem });
    nameIn.onchange = async () => { await api(`/admin/multitracks/${mtId}/stems/${ch}`, { method: 'PATCH', body: { name: nameIn.value } }).catch(err); toast('Naam opgeslagen'); };
    const file = h('input', { type: 'file', accept: 'audio/*', style: { display: 'none' } });
    file.onchange = async () => {
      const f = file.files[0];
      if (!f) return;
      try {
        await uploadStem(mtId, ch, f, nameIn.value || stemName(f), (l, t) => (status.textContent = `Kanaal ${ch}: ${Math.round((l / t) * 100)}%`));
        status.textContent = '';
        renderMultitracks(mtId);
      } catch (e) { err(e); }
    };
    return h('tr', {},
      h('td', { style: { width: '40px' } }, h('strong', {}, ch)),
      h('td', {}, nameIn),
      h('td', { class: 'small muted' }, stem ? fmtBytes(stem.size) : ''),
      h('td', { class: 'row', style: { justifyContent: 'flex-end' } }, file,
        h('button', { class: 'small', onclick: () => file.click() }, stem ? 'Vervangen' : 'Uploaden'),
        stem ? h('button', { class: 'small danger', onclick: async () => {
          if (!confirm(`Spoor ${ch} verwijderen?`)) return;
          await api(`/admin/multitracks/${mtId}/stems/${ch}`, { method: 'DELETE' }).catch(err); renderMultitracks(mtId);
        } }, '✕') : null));
  });
  wrap.replaceChildren(h('hr', { style: { border: 0, borderTop: '1px solid var(--line)', margin: '16px 0' } }), drop, status, multi,
    h('div', { class: 'table-wrap' }, h('table', { class: 'stem-table' }, h('tbody', {}, rows))));
  wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- start ----------
api('/me').then(me => {
  if (me.role !== 'teacher') { location.href = '/leerling.html'; return; }
  const tab = location.hash.slice(1);
  show(TABS[tab] ? tab : 'voortgang');
}).catch(() => (location.href = '/'));
