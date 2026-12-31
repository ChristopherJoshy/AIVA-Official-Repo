(function () {
  'use strict';

  const engine = window.aivaWorkflowExecution;
  const file = window.aivaWorkflowFiles;
  const bridge = window.aivaWorkflowBridge;
  const util = window.aivaWorkflowData;
  const { state, status } = engine;
  const byId = (id) => document.getElementById(id);
  const root = byId('workflow');
  const surface = byId('wf-aiva-view');
  const core = byId('wf-core');
  const live = byId('wf-aiva-status');
  const scroll = byId('home-scroll');
  const dates = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const example = 'Create an eight-slide presentation about our project by Friday.';
  const palette = { high: 'High', medium: 'Medium', low: 'Low' };
  const previous = {
    plan: 'brief', edit: 'plan', conflict: 'plan', reminder: 'detail', dependencies: 'detail',
    review: 'detail', versions: 'review', compare: 'versions', slide: 'review', revision: 'review',
    discard: 'review', save: 'review', saved: 'detail', cancel: 'detail', adjust: 'queue',
    queueReview: 'queue', priority: 'queue', blueprints: 'queue', events: 'queue', preferences: 'events',
  };

  const e = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (name) => `<svg class="od-icon" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
  const date = (value, empty = 'Not set') => Number.isFinite(value) ? dates.format(value) : empty;
  const bytes = (value) => value < 1024 ? `${value} B` : `${(value / 1024).toFixed(1)} KB`;
  const asMinutes = (ms) => ms < 60000 ? `${Math.max(1, Math.round(ms / 1000))} sec` : `${Math.round(ms / 60000)} min`;
  const activeStatus = (job) => job.status === status.running;
  const currentVersion = (job) => job.versions.find((version) => version.number === job.selectedVersion);
  const kindLabel = (job) => file.types[job.brief.kind].label;
  const announce = (message) => { live.textContent = message; };
  const reserve = (job) => ({ id: job.id, name: job.brief.title, slot: job.slot, completed: false, reminder: job.reminder, deadline: job.brief.deadline, ai: true });
  const titleOf = (job) => job.brief.title || 'Untitled AIVA task';
  const editingBrief = (job) => job.editBrief ?? job.brief;

  let route = { screen: 'core', id: null };
  let reviewIndex = 0;
  let olderVersion = null;
  let alternative = null;
  let destination = null;
  let saving = false;
  let fromQueue = false;
  let gestureStart = null;
  let storageAvailable = true;

  function action(key, label, { id = '', primary = false, glyph = '', danger = false, value = '', disabled = false, compact = false, tipEnd = false } = {}) {
    const iconOnly = compact && glyph;
    const tooltip = iconOnly ? ` aria-label="${e(label)}" data-icon-label="${e(label)}"${tipEnd ? ' data-tip-end' : ''}` : '';
    return `<button class="wf-button${primary ? ' wf-button-primary' : ''}${danger ? ' wf-button-danger' : ''}${iconOnly ? ' compact-icon' : ''}" type="button" data-ai-action="${key}" data-id="${e(id)}" data-value="${e(value)}"${disabled ? ' disabled' : ''}${tooltip}>${glyph ? icon(glyph) : ''}${iconOnly ? '' : e(label)}</button>`;
  }

  function navAction(key, label, id = '') {
    return `<button type="button" class="wf-open od-row" data-ai-action="${key}" data-id="${e(id)}">
      <span class="wf-task-name od-fill">${e(label)}</span>${icon('chevron')}</button>`;
  }

  function pill(text, tone = '') {
    return `<span class="wf-badge ai-pill" data-tone="${tone}">${e(text)}</span>`;
  }

  function taskStatus(job) {
    const tone = [status.blocked, status.failed, status.cancelled].includes(job.status) ? 'problem'
      : [status.ready, status.approved, status.complete, status.running].includes(job.status) ? 'teal' : '';
    return pill(job.status, tone);
  }

  function facts(rows) {
    return `<dl class="ai-facts">${rows.map(([key, value]) => `<div class="wf-time-row"><dt>${e(key)}</dt><dd>${e(value)}</dd></div>`).join('')}</dl>`;
  }

  function card(heading, inside, extra = '') {
    return `<section class="wf-card ai-card ${extra}">${heading ? `<h3 class="wf-list-heading">${e(heading)}</h3>` : ''}${inside}</section>`;
  }

  function controls(...actions) { return `<div class="ai-actions od-cluster">${actions.filter(Boolean).join('')}</div>`; }
  function warning(text) { return `<p class="ai-warning">${e(text)}</p>`; }
  function empty(text) { return `<p class="wf-empty">${e(text)}</p>`; }

  function field(label, name, value, attributes = '') {
    return `<label class="wf-field"><span class="wf-label">${e(label)}</span>
      <input class="wf-input" name="${name}" value="${e(value)}" ${attributes} /></label>`;
  }

  function area(label, name, value, placeholder = '', max = 1200) {
    return `<label class="wf-field"><span class="wf-label">${e(label)}</span><textarea class="wf-input" name="${name}"
      maxlength="${max}" placeholder="${e(placeholder)}">${e(value)}</textarea></label>`;
  }

  function select(label, name, choices, current) {
    return `<label class="wf-field"><span class="wf-label">${e(label)}</span><select class="wf-input" name="${name}">
      ${choices.map(([value, text]) => `<option value="${e(value)}"${current === value ? ' selected' : ''}>${e(text)}</option>`).join('')}
    </select></label>`;
  }

  function form(content, buttons) {
    return `<form class="wf-form" novalidate>${content}<p class="wf-error" data-ai-error role="alert" hidden></p>${buttons}</form>`;
  }

  function error(message, target) {
    const feedback = surface.querySelector('[data-ai-error]') ?? surface.querySelector('.ai-screen-error');
    feedback.textContent = message;
    feedback.hidden = false;
    target?.focus();
    announce(message);
  }

  function values() {
    const activeForm = surface.querySelector('form');
    return activeForm ? new FormData(activeForm) : new FormData();
  }

  function pickedTime(text) {
    const value = text ? new Date(text).getTime() : NaN;
    return Number.isFinite(value) ? value : null;
  }

  function rangeFacts(job, range, startLabel = 'Scheduled start', endLabel = 'Estimated completion') {
    return facts([[startLabel, date(range?.start)], [endLabel, date(range?.end)],
      ['Deadline', date(job.brief.deadline)], ['Execution estimate', `${job.brief.duration || '—'} min`],
      ['Reminder time', date(job.reminder, 'No reminder')]]);
  }

  function timeLeft(deadline) {
    if (!Number.isFinite(deadline)) return 'No deadline';
    const remaining = deadline - Date.now();
    if (remaining <= 0) return 'Deadline passed';
    const hours = Math.ceil(remaining / 3600000);
    return hours >= 48 ? `${Math.floor(hours / 24)}d ${hours % 24}h left` : remaining < 3600000
      ? `${Math.ceil(remaining / 60000)} min left` : `${hours}h left`;
  }

  function renderFrame(title, content, kicker = '') {
    return `<header class="ai-heading od-row">
      <button type="button" class="icon-button" aria-label="Back" data-ai-action="back">${icon('back')}</button>
      <div class="od-field od-fill">${kicker ? `<span class="ai-kicker">${e(kicker)}</span>` : ''}
      <h2 class="section-title" id="ai-screen-title" tabindex="-1">${e(title)}</h2></div>
    </header>
    <p class="wf-error ai-screen-error" role="alert" hidden></p>${content}`;
  }

  function captureBrief(job) {
    if (route.screen !== 'brief') return;
    const v = values();
    const brief = editingBrief(job);
    const nextKind = v.get('kind');
    if (file.types[nextKind] && nextKind !== brief.kind) {
      brief.kind = nextKind;
      brief.format = file.types[nextKind].formats[0];
      if (!job.editBrief) job.steps = engine.stepsFor(nextKind);
    } else if (file.types[brief.kind].formats.includes(v.get('format'))) {
      brief.format = v.get('format');
    }
    for (const fieldName of ['title', 'topic', 'audience', 'project', 'instructions', 'prerequisite', 'priority', 'style']) {
      if (v.has(fieldName)) brief[fieldName] = String(v.get(fieldName)).trim();
    }
    if (v.has('deadline')) brief.deadline = pickedTime(v.get('deadline'));
    if (v.has('duration')) brief.duration = Number(v.get('duration'));
    if (v.has('slides')) brief.slides = Number(v.get('slides'));
    engine.persist();
  }

  function canDepend(job, id) {
    const seen = new Set([job.id]);
    for (let next = id; next; ) {
      if (seen.has(next)) return false;
      seen.add(next);
      next = engine.find(next)?.brief.prerequisite ?? bridge.state.tasks.find((task) => task.id === next)?.prerequisite;
    }
    return true;
  }

  function briefPage(job) {
    const b = editingBrief(job);
    const missing = engine.missing({ ...job, brief: b });
    const human = bridge.state.tasks.map((task) => [task.id, task.name]);
    const aiva = state.jobs.filter((item) => canDepend(job, item.id)).map((item) => [item.id, titleOf(item)]);
    const templates = Object.entries(file.styles).map(([key, style]) => `<label class="ai-template">
      <input type="radio" name="style" value="${key}"${b.style === key ? ' checked' : ''} />
      <span class="ai-template-swatch" data-style="${key}" aria-hidden="true"></span><span>${style.label}</span></label>`).join('');
    const sources = b.sources.length ? `<ul class="wf-list">${b.sources.map((source) => `<li class="ai-source od-row">
      ${icon('file')}<span class="od-field od-fill"><strong>${e(source.name)}</strong><span class="wf-task-meta">${e(source.text ? source.type : source.issue)}</span></span>
      ${action('remove-source', 'Remove', { value: source.id })}</li>`).join('')}</ul>` : '';
    const templateChoices = b.kind === 'presentation' ? `<fieldset class="wf-reminder-choice"><legend>Presentation template</legend><div class="ai-templates">${templates}</div></fieldset>` : '';
    return renderFrame('Clarify brief', `
      <div class="ai-brief-quote"><span class="ai-kicker">Your request</span><p>${e(b.objective)}</p></div>
      ${job.editBrief ? '<p class="wf-task-meta">This is a draft edit. Confirming it for plan review asks you to approve a new plan.</p>' : ''}
      <div id="ai-missing">${missing.length ? warning(`Needed before execution: ${missing.join(', ')}.`) : '<p class="ai-ready">Brief ready for planning.</p>'}</div>
      ${form(
        select('Deliverable', 'kind', Object.entries(file.types).map(([key, type]) => [key, type.label]), b.kind)
        + field('Title', 'title', b.title, 'maxlength="110"')
        + field(b.kind === 'presentation' ? 'Presentation topic' : 'Purpose', 'topic', b.topic, 'maxlength="170"')
        + (b.kind !== 'spreadsheet' ? field(b.kind === 'email' ? 'Recipient' : 'Target audience', 'audience', b.audience, 'maxlength="80"') : '')
        + (!b.title || !b.audience || !b.project ? controls(
          action('brief-chip', 'AIVA Project Overview', { value: 'title' }),
          action('brief-chip', 'Faculty reviewers', { value: 'audience' }),
          action('brief-chip', 'AIVA project', { value: 'project' })) : '')
        + field('Project', 'project', b.project, 'maxlength="80"')
        + (b.kind === 'presentation' ? field('Number of slides', 'slides', b.slides, 'type="number" min="1" max="25"') : '')
        + card('Sources and references', sources
          + `<label class="wf-field"><span class="wf-label">Attach files</span><input class="wf-input" id="ai-attachment" type="file" multiple accept=".txt,.md,.csv,.json,.pdf,.xlsx" /></label>
          <p class="wf-task-meta">Text, Markdown, JSON, and CSV can be read locally. Paste excerpts from other files.</p>`
          + controls(action('attach-report', 'Use AIVA project report', { glyph: 'file' }))
          + `<details><summary>Paste a source excerpt</summary>${area('Reference text', 'source-excerpt', '', 'Paste relevant passages', 10000)}${action('attach-excerpt', 'Add excerpt')}</details>`)
        + templateChoices
        + select('Output format', 'format', file.types[b.kind].formats.map((format) => [format, `.${format}`]), b.format)
        + `<div class="wf-pair">${select('Priority', 'priority', Object.entries(palette), b.priority)}
          ${field('Estimate (minutes)', 'duration', b.duration, 'type="number" min="1" max="1440"')}</div>`
        + field('Deadline', 'deadline', util.localInputTime(b.deadline), 'type="datetime-local"')
        + select('Prerequisite', 'prerequisite', [['', 'None'], ...human, ...aiva], b.prerequisite)
        + area('Additional instructions', 'instructions', b.instructions, 'What should AIVA emphasize?'),
        controls(action('review-plan', 'Review execution plan', { primary: true }), action('save-brief', 'Save as Draft')))}
    `, 'Brief · AIVA task');
  }

  function planPage(job) {
    const b = job.brief;
    const proposed = job.proposal ?? job.slot;
    const missing = engine.missing(job);
    const problems = engine.risks(job, proposed);
    const dep = engine.prerequisite(job);
    return renderFrame('Review Execution Plan', `
      <div class="ai-brief-quote"><span class="ai-kicker">Task objective</span><p>${e(b.objective)}</p></div>
      ${card('Expected deliverable', facts([
        ['Title', titleOf(job)], ['Output', `.${b.format}${b.kind === 'presentation' ? ` · ${b.slides} slides` : ''}`],
        ['Priority', palette[b.priority]], ['Deadline', date(b.deadline)], ['Execution estimate', `${b.duration || '—'} min`],
        ['Proposed start', date(proposed?.start)], ['Proposed finish', date(proposed?.end)],
        ['Required sources', file.usedSources(b).map((source) => source.name).join(', ') || 'None attached'],
        ['Prerequisite', dep ? `${dep.name} · ${dep.done ? 'Complete' : 'Open'}` : 'None'],
      ]))}
      ${missing.length ? warning(`Needed before execution: ${missing.join(', ')}.`) + controls(action('brief', 'Complete brief')) : ''}
      ${problems.length ? warning(problems.join(' ')) + controls(action('conflict', 'Review alternatives')) : ''}
      ${card('Execution steps', `<ol class="ai-timeline">${job.steps.map((step, index) => `<li><span class="ai-step-index">${index + 1}</span><span>${e(step)}</span></li>`).join('')}</ol>`)}
      <p class="wf-task-meta">Local simulation. Work runs while AIVA is open.</p>
      ${controls(action('approve-plan', 'Approve & Schedule', { primary: true }), action('run-now', 'Run Now'),
        action('edit-plan', 'Edit Plan'), action('save-plan', 'Save as Draft'))}
    `, 'Plan · Your approval required');
  }

  function editPlanPage(job) {
    const start = job.proposal?.start ?? job.slot?.start ?? '';
    return renderFrame('Edit execution plan', form(
      `<ol class="ai-timeline">${job.steps.map((step, i) => `<li><span class="ai-step-index">${i + 1}</span>
        ${field(`Step ${i + 1}`, `step${i}`, step, 'maxlength="100"')}</li>`).join('')}</ol>`
      + area('Task instructions', 'instructions', job.brief.instructions)
      + field('Proposed start', 'start', util.localInputTime(start), 'type="datetime-local"')
      + field('Estimated duration (minutes)', 'duration', job.brief.duration, 'type="number" min="1" max="1440"'),
      controls(action('save-plan-edit', 'Save changes', { primary: true }), action('alternate-plan', 'Suggest another plan'))), 'Plan');
  }

  function lifecycle(job) {
    const steps = ['Brief', 'Plan', 'Scheduled', 'Executing', 'Review', 'Completed'];
    const stage = job.status === status.info ? 0 : job.status === status.approval ? 1
      : [status.scheduled, status.queued].includes(job.status) ? 2
      : [status.running, status.paused, status.failed, status.blocked, status.cancelled].includes(job.status) ? 3
      : job.status === status.complete ? 5 : 4;
    return `<ol class="ai-lifecycle" aria-label="Task lifecycle">${steps.map((label, index) => `<li data-stage="${index < stage ? 'done' : index === stage ? 'current' : 'later'}"
      ${index === stage ? 'aria-current="step"' : ''}><span class="ai-stage-dot"></span><span>${label}</span></li>`).join('')}</ol>`;
  }

  function detailPage(job) {
    const r = job.run;
    const dep = engine.prerequisite(job);
    const version = currentVersion(job);
    const isRunning = activeStatus(job);
    const eta = isRunning && r.nextAt ? r.nextAt + Math.max(0, job.steps.length - r.cursor - 1) * 2600 : null;
    const risks = job.slot && engine.reserved.has(job.status) ? engine.risks(job, job.slot) : [];
    const flow = [];
    if (job.status === status.info) flow.push(action('brief', 'Complete brief', { primary: true }));
    if (job.status === status.approval) flow.push(action('plan', 'Review plan', { primary: true }));
    if (job.status === status.scheduled || job.status === status.queued) flow.push(action('run-now', 'Start now', { primary: true }), action('reschedule', 'Manage schedule'));
    if (isRunning) flow.push(action('pause', 'Pause'));
    if (job.status === status.paused) flow.push(action('resume', 'Resume', { primary: true }));
    if (job.status === status.failed) flow.push(action('retry', 'Retry execution', { primary: true }));
    if (job.status === status.blocked) flow.push(action('dependencies', 'Open prerequisite', { primary: true }), action('reschedule', 'Review schedule'));
    if (job.status === status.revision && job.revision) flow.push(action('run-revision', 'Run revision', { primary: true }));
    if (version && !version.discarded) flow.push(action('review', 'Review deliverable', { primary: !flow.length }));
    if (job.saved) flow.push(action('saved', 'View completion summary', { primary: !flow.length }));
    if (!engine.resting.has(job.status)) flow.push(action('cancel', 'Cancel execution'));
    const bar = isRunning || r.cursor > 0 ? `<div class="ai-progress"><progress max="${job.steps.length}" value="${Math.min(r.cursor, job.steps.length)}" aria-label="Completed execution steps"></progress><span>${Math.min(r.cursor, job.steps.length)} of ${job.steps.length} steps complete</span></div>` : '';
    const scenario = [status.scheduled, status.queued, status.running, status.paused].includes(job.status)
      ? `<details class="ai-disclosure"><summary>Recovery scenarios</summary><p class="wf-task-meta">Try an interrupted or failed simulation.</p>${controls(action('scenario', 'Simulate interruption', { value: 'interrupt' }), action('scenario', 'Simulate failure', { value: 'fail' }))}${job.scenario ? `<p class="wf-task-meta">${job.scenario === 'fail' ? 'Failure' : 'Interruption'} queued for the simulation.</p>` : ''}</details>` : '';
    const activity = job.activity.length ? `<ul class="ai-events">${job.activity.map((entry) => `<li><p>${e(entry.text)}</p><time>${date(entry.time)}</time></li>`).join('')}</ul>` : empty('Activity appears when the task changes state.');
    return renderFrame(titleOf(job), `
      <div class="ai-status-strip od-cluster">${icon('spark')}${taskStatus(job)}${pill('Simulated execution')}</div>
      ${lifecycle(job)}
      ${job.warning ? warning(job.warning) : ''}${risks.length ? warning(risks.join(' ')) + controls(action('conflict', 'Review alternatives')) : ''}
      ${controls(...flow)}
      ${card('Execution', bar + facts([
        ['Current step', isRunning ? job.steps[r.cursor] ?? 'Preparing for review' : '—'],
        ['Live simulation estimate', date(eta, 'Available during execution')], ['Last activity', date(job.activity[0]?.time, 'None')],
        ['Time before deadline', timeLeft(job.brief.deadline)], ['Upcoming prerequisite', dep ? `${dep.name} · ${dep.done ? 'Complete' : 'Open'}` : 'None'],
      ]))}
      ${card('Schedule', rangeFacts(job, job.slot) + controls(action('reminder', job.reminder ? 'Change reminder' : 'Set reminder'), action('dependencies', 'View dependencies')))}
      ${r.cursor || isRunning ? card('Execution steps', `<ol class="ai-timeline">${job.steps.map((step, index) => `<li>
        <span class="ai-step-index" data-done="${index < r.cursor}">${index < r.cursor ? '✓' : index + 1}</span>
        <span class="od-field"><span>${e(step)}</span><span class="wf-task-meta">${index < r.cursor ? 'Complete' : index === r.cursor && isRunning ? 'In progress' : 'Remaining'}</span></span></li>`).join('')}</ol>`) : ''}
      ${version ? card('Generated files', navAction('review', `${version.title}.${version.format}`, job.id) + `<p class="wf-task-meta">Version ${version.number} · ${bytes(version.bytes)}</p>`) : ''}
      <details class="ai-disclosure" id="ai-activity"><summary>AIVA Activity</summary>${activity}</details>
      ${scenario}
    `, 'AIVA execution');
  }

  function queueItem(job, index, reorder) {
    return `<li class="wf-card ai-job">
      ${navAction('open-job', titleOf(job), job.id)}
      <div class="od-cluster">${taskStatus(job)}${pill(`${palette[job.brief.priority]} priority`)}</div>
      ${facts([['Execution time', date(job.slot?.start)], ['Deadline', date(job.brief.deadline)]])}
      ${reorder ? controls(action('move-up', 'Move earlier', { id: job.id, disabled: index === 0 }),
        action('priority', 'Change priority', { id: job.id }), action('reschedule', 'Manage schedule', { id: job.id })) : ''}
    </li>`;
  }

  function orderedQueue() {
    return state.jobs.filter((job) => [status.scheduled, status.queued].includes(job.status))
      .sort((a, b) => (a.slot?.start ?? Infinity) - (b.slot?.start ?? Infinity) || a.order - b.order);
  }

  function queuePage() {
    const groups = [
      ['Currently Executing', state.jobs.filter(activeStatus)],
      ['Up Next', orderedQueue()],
      ['Awaiting Your Input', state.jobs.filter((job) => [status.info, status.approval, status.blocked, status.paused, status.failed, status.revision].includes(job.status))],
      ['Ready for Review', state.jobs.filter((job) => [status.ready, status.approved].includes(job.status))],
      ['Recently Completed', state.jobs.filter((job) => job.status === status.complete).sort((a, b) => b.updated - a.updated).slice(0, 10)],
    ];
    const cancelled = state.jobs.filter((job) => job.status === status.cancelled);
    return renderFrame('AIVA Execution Queue', `
      <p class="wf-task-meta">Local simulation. Work runs while AIVA is open.</p>
      ${controls(action('events', 'Execution alerts', { glyph: 'notifications', compact: true }), action('blueprints', 'Task blueprints', { glyph: 'workflow', compact: true }))}
      ${groups.map(([name, jobs]) => card(name, jobs.length
        ? `<ul class="wf-list">${jobs.map((job, index) => queueItem(job, index, name === 'Up Next')).join('')}</ul>`
        : empty('No tasks in this group.'))).join('')}
      ${cancelled.length ? `<details class="ai-disclosure"><summary>Cancelled tasks</summary><ul class="wf-list">${cancelled.map((job) => queueItem(job, 0, false)).join('')}</ul></details>` : ''}
    `, 'My Workflow');
  }

  function dependenciesPage(job) {
    const dep = engine.prerequisite(job);
    const dependents = state.jobs.filter((item) => item.brief.prerequisite === job.id);
    return renderFrame('Task dependencies', `
      <ol class="ai-timeline">
        <li><span class="ai-step-index">1</span><div class="od-field"><strong>Prerequisite</strong>
          ${dep ? navAction(dep.ai ? 'open-job' : 'manual-task', dep.name, dep.id) + `<span>${dep.done ? 'Complete' : 'Open'}</span>` : '<span>None</span>'}</div></li>
        <li><span class="ai-step-index">2</span><div class="od-field"><strong>This task</strong><span>${e(titleOf(job))}</span></div></li>
        <li><span class="ai-step-index">3</span><div class="od-field"><strong>Depends on this task</strong>
          ${dependents.length ? dependents.map((item) => navAction('open-job', titleOf(item), item.id)).join('') : '<span>None</span>'}</div></li>
      </ol>
    `, titleOf(job));
  }

  function reminderPage(job) {
    return renderFrame('Task reminder', form(rangeFacts(job, job.slot)
      + field('Reminder date and time', 'reminder', util.localInputTime(job.reminder), 'type="datetime-local"'),
    controls(action('save-reminder', 'Save reminder', { primary: true }), job.reminder && action('remove-reminder', 'Cancel reminder'))), titleOf(job));
  }

  function eventsPage() {
    return renderFrame('Execution alerts', `
      ${controls(action('preferences', 'Alert preferences', { glyph: 'settings', compact: true }), state.notifications.some((item) => !item.read) && action('read-events', 'Mark all as read'))}
      ${state.notifications.length ? `<ul class="wf-list">${state.notifications.map((item) => `<li class="wf-card ai-job">
        ${navAction('open-alert', item.title, item.jobId)}<p>${e(item.message)}</p><div class="od-row wf-task-meta"><time>${date(item.time)}</time>${item.read ? '' : pill('New', 'teal')}</div>
      </li>`).join('')}</ul>` : empty('No execution alerts yet.')}
    `, 'In this app');
  }

  function preferencesPage() {
    return renderFrame('Alert preferences', form(
      '<p>Choose the AIVA execution events you want to see in Reminders and in the queue.</p>'
      + Object.entries(engine.eventLabels).map(([key, label]) => `<label class="wf-radio">
        <input type="checkbox" name="${key}"${state.preferences[key] !== false ? ' checked' : ''} /><span>${e(label)}</span></label>`).join(''),
      controls(action('save-preferences', 'Save preferences', { primary: true }))), 'Execution alerts');
  }

  function blueprintsPage() {
    return renderFrame('Task blueprints', state.blueprints.length ? `<ul class="wf-list">${state.blueprints.map((blueprint) => `<li class="wf-card">
      <h3 class="wf-list-heading">${e(blueprint.name)}</h3><p class="wf-task-meta">${file.types[blueprint.brief.kind].label} · ${blueprint.steps.length} steps</p>
      ${controls(action('use-blueprint', 'Use blueprint', { id: blueprint.id }))}</li>`).join('')}</ul>`
      : empty('Save a blueprint from a completed AIVA task to reuse its brief and execution steps.'), 'Reusable workflows');
  }

  function conflictPage(job) {
    const range = job.proposal ?? job.slot;
    const dep = engine.prerequisite(job);
    const conflicting = engine.conflicts(range, [job.id]);
    const precedes = engine.reservations([job.id]).filter((item) => range && item.slot.start < range.start && item.slot.end > Date.now());
    const names = [...new Set([...conflicting, ...precedes].map((item) => item.name))];
    const reasons = engine.risks(job, range);
    return renderFrame('Review scheduling alternatives', `
      ${reasons.length ? warning(reasons.join(' ')) : '<p>Compare changes before moving this task.</p>'}
      ${card('Current plan', facts([['Original deadline', date(job.brief.deadline)], ['Expected completion', date(range?.end)],
        ['Conflicting or earlier tasks', names.join(', ') || 'None'], ['Prerequisite', dep ? `${dep.name} · ${dep.done ? 'Complete' : 'Open'}` : 'None']]))}
      ${controls(action('try-earlier', 'Start earlier'), action('move-lower', 'Reschedule a lower-priority task'),
        action('change-deadline', 'Extend deadline'), action('reduce-scope', 'Reduce scope'),
        action('brief', 'Provide information'), action('dependencies', 'Resolve prerequisite'), action('cancel', 'Cancel execution'))}
      ${card('Choose a start', form(field('New start', 'new-start', util.localInputTime(range?.start), 'type="datetime-local"'),
        controls(action('custom-start', 'Compare this time'))))}
    `, titleOf(job));
  }

  function adjustmentPage(job) {
    if (alternative.kind === 'deadline') {
      return renderFrame('Extend deadline', form(
        field('Proposed deadline', 'deadline', util.localInputTime(job.proposal?.end ?? job.slot?.end ?? job.brief.deadline), 'type="datetime-local"'),
        controls(action('confirm-adjust', 'Compare deadlines', { primary: true }))), titleOf(job));
    }
    return renderFrame('Reduce deliverable scope', form(
      (job.brief.kind === 'presentation' ? field('Proposed slide count', 'slides', Math.max(1, job.brief.slides - 2), 'type="number" min="1" max="25"') : '')
      + field('Proposed execution estimate (minutes)', 'duration', Math.max(1, Math.floor(job.brief.duration * .67)), 'type="number" min="1" max="1440"'),
    controls(action('confirm-adjust', 'Compare scope', { primary: true }))), titleOf(job));
  }

  function compareTable(rows) {
    return `<table class="wf-schedule-table"><thead><tr><th scope="col">Time</th><th scope="col">Current</th><th scope="col">Proposed</th></tr></thead>
      <tbody>${rows.map(([label, before, after]) => `<tr><th scope="row">${e(label)}</th><td>${e(before)}</td><td>${e(after)}</td></tr>`).join('')}</tbody></table>`;
  }

  function reminderChoice(entity, next, name) {
    const shift = entity.slot && entity.reminder && next.start !== entity.slot.start;
    if (!shift) return '';
    const changed = entity.reminder + next.start - entity.slot.start;
    return `<fieldset class="wf-reminder-choice"><legend>Reminder for ${e(entity.name ?? titleOf(entity))}</legend>
      <label class="wf-radio"><input type="radio" name="${name}" value="keep" /><span>Keep ${date(entity.reminder)}</span></label>
      <label class="wf-radio"><input type="radio" name="${name}" value="move"${changed <= Date.now() ? ' disabled' : ''} /><span>Move to ${date(changed)}${changed <= Date.now() ? ' · Time has passed' : ''}</span></label>
    </fieldset>`;
  }

  function scheduleComparison(job) {
    const change = alternative;
    const kind = change.kind;
    const prev = job.slot ?? job.proposal;
    const range = change.range ?? prev;
    const rows = [
      ['Start', date(prev?.start), date(range?.start)],
      ['Finish', date(prev?.end), date(range?.end)],
      ['Deadline', date(job.brief.deadline), date(change.deadline ?? job.brief.deadline)],
    ];
    if (change.duration) rows.push(['Estimate', `${job.brief.duration} min`, `${change.duration} min`]);
    if (change.slides) rows.push(['Slides', job.brief.slides, change.slides]);
    const moved = change.moved;
    const impact = moved ? card(moved.name, warning('This also changes the other task’s estimated completion time.')
      + compareTable([['Start', date(moved.old.start), date(moved.range.start)], ['Finish', date(moved.old.end), date(moved.range.end)],
        ['Deadline', date(moved.deadline), date(moved.deadline)]])
      + reminderChoice(moved, moved.range, 'other-reminder')) : '';
    const afterDeadline = range && (change.deadline ?? job.brief.deadline) && range.end > (change.deadline ?? job.brief.deadline);
    return renderFrame(kind === 'run' ? 'Confirm Run Now' : 'Compare plans', form(
      compareTable(rows)
      + (afterDeadline ? warning('The proposed finish is after the deadline. Choose another change before confirming execution.') : '')
      + (kind === 'earlier' ? '<p class="wf-task-meta">This alternative can start outside your usual working hours.</p>' : '')
      + impact + (range ? reminderChoice(job, range, 'job-reminder') : ''),
      controls(action('apply-alternative', kind === 'run' ? 'Approve & Run Now' : kind === 'approve' ? 'Approve & Schedule' : 'Apply change',
        { primary: true, disabled: afterDeadline && ['run', 'approve'].includes(kind) }))), titleOf(job));
  }

  function slideArt(slide, index, count) {
    const list = slide.layout === 'timeline' ? 'ol' : 'ul';
    return `<article class="ai-slide-art" data-style="${e(slide.style)}" data-layout="${e(slide.layout)}">
      <span class="ai-slide-brand">AIVA</span><h3>${e(slide.title)}</h3>
      <${list}>${slide.points.map((point) => `<li>${e(point)}</li>`).join('')}</${list}>
      ${slide.note ? `<p class="ai-slide-note">${e(slide.note)}</p>` : ''}
      <span class="ai-slide-number">${index + 1} / ${count}</span>
    </article>`;
  }

  function previewContent(version, full = false) {
    const content = version.content;
    if (content.kind === 'presentation') {
      const slideCount = content.slides.length;
      reviewIndex = Math.max(0, Math.min(slideCount - 1, reviewIndex));
      return `<div class="ai-slide-region" data-ai-slide-region>${slideArt(content.slides[reviewIndex], reviewIndex, slideCount)}</div>
        <div class="ai-slide-controls od-row">
          ${action('slide-prev', 'Previous slide', { glyph: 'chevron', compact: true, disabled: reviewIndex === 0 })}
          <span class="wf-task-meta">Slide ${reviewIndex + 1} of ${slideCount}</span>
          ${action('slide-next', 'Next slide', { glyph: 'chevron', compact: true, tipEnd: true, disabled: reviewIndex === slideCount - 1 })}
        </div>
        ${full ? '' : `<div class="ai-thumbnails od-rail" aria-label="Slide thumbnails">${content.slides.map((slide, index) => `
          <button type="button" class="ai-thumbnail" data-style="${e(slide.style)}" data-ai-action="jump-slide" data-value="${index}" aria-label="Slide ${index + 1}, ${e(slide.title)}" aria-current="${index === reviewIndex ? 'true' : 'false'}">
            <span class="ai-thumb-number">${index + 1}</span><span class="od-clamp-2">${e(slide.title)}</span></button>`).join('')}</div>`}`;
    }
    if (content.kind === 'spreadsheet') {
      return `<p>${e(content.summary)}</p><div class="ai-sheet"><table class="wf-schedule-table">
        <thead><tr>${content.rows[0].map((cell) => `<th scope="col">${e(cell)}</th>`).join('')}</tr></thead>
        <tbody>${content.rows.slice(1).map((row) => `<tr>${row.map((cell) => `<td>${e(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>`;
    }
    return content.sections.map((section) => card(section.heading, `<p class="ai-document-text">${e(section.text)}</p>`)).join('');
  }

  function reviewPage(job) {
    const version = currentVersion(job);
    if (!version || version.discarded) return renderFrame('Review deliverable', empty('There is no current draft. Start another run or restore a previous version.')
      + controls(action('versions', 'View previous versions'), action('detail', 'Execution details')), titleOf(job));
    const content = version.content;
    return renderFrame('Review deliverable', `
      ${card(version.title, facts([['File', `.${version.format} · ${bytes(version.bytes)}`], ['Generated', date(version.date)],
        ['Version', `v${version.number}${version.approved ? ' · Approved' : ''}`]]))}
      ${previewContent(version)}
      ${content.kind === 'presentation' ? controls(action('slide', 'Full-screen slide')) : ''}
      <details class="ai-disclosure"><summary>Generated outline</summary><ol class="ai-outline">${version.outline.map((line) => `<li>${e(line)}</li>`).join('')}</ol></details>
      ${card('Completed work', `<p>${content.kind === 'presentation' ? `${content.slides.length} editable slides prepared for review.`
        : content.kind === 'spreadsheet' ? 'A column-by-column summary was prepared from the attached CSV.' : `A ${kindLabel(job).toLowerCase()} was prepared for review.`}</p>`)}
      ${version.instructions ? `<p class="wf-task-meta">Revision: ${e(version.instructions)}</p>` : ''}
      ${controls(version.approved ? action('save', 'Choose output folder', { primary: true, glyph: 'file' }) : action('approve-draft', 'Approve Draft', { primary: true }),
        action('revision', 'Request Changes'), action('regenerate', 'Regenerate'),
        action('versions', 'View Previous Versions'), action('discard', 'Discard Draft'))}
    `, titleOf(job));
  }

  function revisionPage(job) {
    const version = currentVersion(job);
    const count = version.content.kind === 'presentation' ? version.content.slides.length : 0;
    const options = count ? select('Change applies to', 'slide', [['all', 'Entire presentation'], ...version.content.slides.map((slide, index) => [String(index), `Slide ${index + 1} · ${slide.title}`])], count && reviewIndex ? String(reviewIndex) : 'all') : '';
    return renderFrame('Request Changes', form(options + area('Revision instructions', 'revision', '', count ? 'Make slide 3 more visual or add a project timeline' : 'Describe what should change'),
      controls(action('request-changes', 'Request changes', { primary: true }))), titleOf(job));
  }

  function versionsPage(job) {
    return renderFrame('Version history', job.versions.length ? `<ul class="wf-list">${[...job.versions].reverse().map((version) => `<li class="wf-card">
      <h3 class="wf-list-heading">Version ${version.number}</h3><p class="wf-task-meta">${date(version.date)} · ${version.format.toUpperCase()} · ${bytes(version.bytes)}</p>
      <div class="od-cluster">${version.approved ? pill('Approved', 'teal') : ''}${version.discarded ? pill('Discarded') : ''}${job.selectedVersion === version.number ? pill('Current', 'teal') : ''}</div>
      ${version.instructions ? `<p>${e(version.instructions)}</p>` : '<p>Initial brief</p>'}
      ${controls(action('compare-version', 'Compare', { value: version.number }), job.selectedVersion !== version.number && action('restore-version', 'Restore version', { value: version.number }))}
    </li>`).join('')}</ul>` : empty('Versions appear here after a draft is generated.'), titleOf(job));
  }

  function versionComparison(job) {
    const selected = currentVersion(job);
    const older = job.versions.find((version) => version.number === olderVersion);
    const count = Math.max(older?.content.slides?.length ?? 0, selected?.content.slides?.length ?? 0);
    const top = (version) => {
      const slide = version?.content.slides?.[reviewIndex];
      if (slide) return `<h4 class="wf-list-heading">${e(slide.title)}</h4><ul class="ai-outline">${slide.points.map((point) => `<li>${e(point)}</li>`).join('')}</ul>${slide.note ? `<p>${e(slide.note)}</p>` : ''}`;
      if (version?.content.slides) return '<p>This slide is absent from this version.</p>';
      return `<p>${e(version?.content.sections?.map((section) => section.text).join('\n\n') ?? version?.content.summary ?? 'No draft')}</p>`;
    };
    return renderFrame('Compare versions', `${count ? select('Slide to compare', 'compare-slide', Array.from({ length: count }, (_, index) => [String(index), `Slide ${index + 1}`]), String(reviewIndex)) : ''}
      <div class="ai-compare">${[older, selected].map((version) => card(version ? `Version ${version.number}` : 'Current', `
      <p class="wf-task-meta">${version ? date(version.date) : ''}</p>${top(version)}
      ${version?.instructions ? `<p class="wf-task-meta">${e(version.instructions)}</p>` : ''}`)).join('')}</div>
      ${older && selected?.number !== older.number ? controls(action('restore-version', 'Restore this version', { value: older.number })) : ''}`, titleOf(job));
  }

  function deliveryPage(job) {
    const version = currentVersion(job);
    const nativePicker = typeof window.showDirectoryPicker === 'function';
    const draft = job.fileDraft ?? { name: version.title, format: version.format };
    return renderFrame('Save approved deliverable', form(
      field('File name', 'file-name', draft.name, 'maxlength="115"')
      + select('Output format', 'output-format', file.types[version.content.kind].formats.map((format) => [format, `.${format}`]), draft.format)
      + card('Destination folder', `<p>${e(destination?.name ?? 'Browser downloads')}</p>`
        + (nativePicker ? controls(action('folder', 'Choose folder'), destination && action('use-downloads', 'Use downloads'))
          : '<p class="wf-task-meta">Folder selection is unavailable in this preview. Your browser handles the download location.</p>'))
      + (job.fileConflict ? warning(`“${job.fileConflict}” already exists in this folder. Save a new version or a copy.`) : ''),
      controls(action('save-file', destination ? 'Save file' : 'Download file', { primary: true, disabled: saving }),
        action('save-version', 'Save as a new version', { disabled: saving }), action('save-copy', 'Save a copy', { disabled: saving }))), titleOf(job));
  }

  function savedPage(job) {
    const saved = job.saved;
    return renderFrame('Completion summary', `
      <div class="ai-complete">${icon('check')}<strong>${saved.verified ? 'File saved' : 'Download requested'}</strong></div>
      ${card('Deliverable', facts([
        ['File', saved.name], ['Location', saved.location], ['File size', bytes(saved.bytes)], ['Approved version', `v${saved.version}`],
        ['Actual execution time', asMinutes(saved.elapsed)], ['Remaining action', saved.verified ? 'None' : 'Check your browser downloads'],
      ]))}
      ${card('What AIVA completed', `<ol class="ai-outline">${job.steps.map((step) => `<li>${e(step)}</li>`).join('')}</ol>`)}
      ${controls(action('review', 'Review deliverable'), action('save', 'Save another copy'), action('save-blueprint', 'Save as task blueprint'))}
    `, titleOf(job));
  }

  const pages = {
    brief: briefPage, plan: planPage, edit: editPlanPage, detail: detailPage, queue: queuePage,
    dependencies: dependenciesPage, reminder: reminderPage, events: eventsPage, preferences: preferencesPage,
    blueprints: blueprintsPage, conflict: conflictPage, adjust: adjustmentPage,
    queueReview: scheduleComparison, review: reviewPage, revision: revisionPage,
    versions: versionsPage, compare: versionComparison, save: deliveryPage, saved: savedPage,
    slide(job) {
      const version = currentVersion(job);
      return renderFrame('Slide preview', previewContent(version, true), version.title);
    },
    discard(job) {
      return renderFrame('Discard this draft?', '<p>This version will be marked discarded in the version history.</p>'
        + controls(action('confirm-discard', 'Discard draft', { danger: true }), action('back', 'Keep draft')), titleOf(job));
    },
    cancel(job) {
      return renderFrame('Cancel execution?', '<p>This will stop scheduled or active work. Existing draft versions stay in history.</p>'
        + controls(action('confirm-cancel', 'Cancel execution', { danger: true }), action('back', 'Keep task')), titleOf(job));
    },
    priority(job) {
      return renderFrame('Change priority', form(select('Priority', 'priority', Object.entries(palette), job.brief.priority)
        + '<p class="wf-task-meta">This updates the task’s priority. Use Move earlier to compare changes to the queue’s scheduled times.</p>',
      controls(action('save-priority', 'Apply priority', { primary: true }))), titleOf(job));
    },
  };
  const globalPages = new Set(['queue', 'events', 'preferences', 'blueprints']);

  function refreshView(focus = false) {
    const activity = surface.querySelector('#ai-activity')?.open;
    const focused = document.activeElement;
    const key = focused instanceof HTMLElement && surface.contains(focused) ? focused.dataset.aiAction : null;
    const job = engine.find(route.id);
    if ((!job && !globalPages.has(route.screen)) || !pages[route.screen]) return returnToWorkflow(focus);
    surface.innerHTML = pages[route.screen](job);
    surface.toggleAttribute('data-full-slide', route.screen === 'slide');
    if (activity && byId('ai-activity')) byId('ai-activity').open = true;
    if (focus) {
      scroll.scrollTop = 0;
      byId('ai-screen-title').focus({ preventScroll: true });
    } else if (key) {
      const next = [...surface.querySelectorAll('button[data-ai-action]')].find((item) => item.dataset.aiAction === key && item.dataset.id === focused.dataset.id && item.dataset.value === focused.dataset.value);
      next?.focus({ preventScroll: true });
    }
  }

  function show(screen, id = route.id) {
    route = { screen, id };
    const job = engine.find(id);
    if (screen === 'brief' && job?.approval && !job.editBrief) job.editBrief = structuredClone(job.brief);
    if (['brief', 'plan', 'review', 'detail'].includes(screen) && id) {
      state.last = { view: screen, id };
      engine.persist();
    }
    core.hidden = true;
    surface.hidden = false;
    refreshView(true);
  }

  function returnToWorkflow(focus = true) {
    route = { screen: 'core', id: null };
    surface.hidden = true;
    surface.removeAttribute('data-full-slide');
    core.hidden = false;
    if (focus) {
      scroll.scrollTop = 0;
      byId('wf-today-title').setAttribute('tabindex', '-1');
      byId('wf-today-title').focus({ preventScroll: true });
    }
  }

  function openTask(id) {
    const job = engine.find(id);
    if (!job) return;
    fromQueue = route.screen === 'queue' || route.screen === 'events';
    show('detail', id);
  }

  function createFrom(text, blueprint) {
    const job = engine.create(text, blueprint);
    fromQueue = Boolean(blueprint);
    show('brief', job.id);
  }

  function openReminder(id) {
    if (engine.find(id)) show('reminder', id);
  }

  function resumeWork(id) {
    const job = engine.find(id);
    if (!job) return;
    const screen = job.editBrief || job.status === status.info ? 'brief' : job.status === status.approval ? 'plan'
      : [status.ready, status.approved].includes(job.status) ? 'review' : 'detail';
    show(screen, job.id);
  }

  function attention(job) {
    return [status.info, status.approval, status.blocked, status.failed, status.paused, status.revision].includes(job.status)
      || (engine.reserved.has(job.status) && engine.risks(job, job.slot).length > 0);
  }

  function summary(now) {
    return {
      scheduled: state.jobs.filter((job) => engine.reserved.has(job.status) && job.slot?.start >= now).map(reserve),
      reminders: state.jobs.filter((job) => !engine.resting.has(job.status) && job.reminder >= now).map(reserve),
      attention: state.jobs.filter(attention).length,
    };
  }

  function taskEntries(filter, query, today) {
    return state.jobs.filter((job) => {
      const done = engine.resting.has(job.status);
      if (filter === 'completed' ? !done : done) return false;
      if (filter === 'attention' && !attention(job)) return false;
      if (filter === 'today' && ![job.brief.deadline, job.slot?.start].some((value) => util.localInputDate(value) === today)) return false;
      return `${titleOf(job)} ${job.brief.project}`.toLocaleLowerCase().includes(query);
    }).map((job) => ({
      name: titleOf(job), priority: job.brief.priority, deadline: job.brief.deadline, ai: true,
      html: `<li class="wf-card ai-job">${navAction('open-job', titleOf(job), job.id)}
        <div class="od-cluster">${pill('AIVA', 'teal')}${taskStatus(job)}${pill(`${palette[job.brief.priority]} priority`)}</div>
        ${job.brief.project ? `<p class="wf-task-meta">${e(job.brief.project)}</p>` : ''}
        ${facts([['Deadline', date(job.brief.deadline)]])}</li>`,
    }));
  }

  function renderInto(id, markup) {
    const target = byId(id);
    target.innerHTML = markup;
    target.hidden = !markup;
  }

  function renderInsets(now) {
    const running = state.jobs.filter(activeStatus);
    const pending = state.jobs.filter((job) => [status.ready, status.approved].includes(job.status));
    const unread = state.notifications.filter((notice) => !notice.read).length;
    const last = engine.find(state.last?.id);
    const resumable = (last && !engine.resting.has(last.status) ? last : null)
      ?? state.jobs.find((job) => [status.info, status.approval, status.ready, status.paused, status.revision].includes(job.status));
    const queueCount = orderedQueue().length + running.length;
    const work = running[0];
    const currentStep = work?.steps[work.run.cursor];
    const workCard = work ? card('AIVA at Work', `
      <p class="wf-task-name">${queueCount > 1 ? `${queueCount} tasks executing or queued` : e(titleOf(work))}</p>
      <p class="wf-task-meta">${queueCount > 1 ? `Now: ${e(titleOf(work))}` : `Step ${work.run.cursor + 1} of ${work.steps.length} · ${e(currentStep)}`}</p>
      <p class="wf-task-meta">Simulation estimate: ${date(work.run.nextAt + Math.max(0, work.steps.length - work.run.cursor - 1) * 2600)}</p>
      ${controls(queueCount > 1 ? action('queue', 'View queue') : action('open-job', 'View progress', { id: work.id }))}`, 'ai-working') : '';
    renderInto('wf-aiva-today', `
      ${!navigator.onLine ? '<p class="ai-warning">Offline. Local tasks and drafts are available here.</p>' : ''}
      ${!storageAvailable ? '<p class="ai-warning">Browser storage is unavailable. Keep this page open to retain AIVA work.</p>' : ''}
      ${workCard}
      <div class="ai-today-actions od-cluster">
        ${action('queue', 'AIVA queue', { glyph: 'queue', compact: true })}
        ${pending.length ? action('ready', `${pending.length} awaiting review`, { glyph: 'file' }) : ''}
        ${resumable ? action('resume-work', 'Resume work', { id: resumable.id }) : ''}
      </div>`);
    const candidate = bridge.state.tasks.find((task) => !task.completed && file.suggestsAiva(task.name)
      && !state.jobs.some((job) => job.manualOrigin === task.id));
    renderInto('wf-aiva-suggestion', candidate ? card('AIVA suggestion', `<p>Turn “${e(candidate.name)}” into an AIVA task.</p>
      ${controls(action('convert-manual', 'Create an AIVA brief', { id: candidate.id, glyph: 'spark' }))}`) : '');

    const blocks = state.jobs.filter((job) => engine.reserved.has(job.status) && job.slot).sort((a, b) => a.slot.start - b.slot.start);
    renderInto('wf-aiva-schedule', blocks.length ? card('AIVA execution blocks', `<ul class="wf-list">${blocks.map((job) => {
      const dep = engine.prerequisite(job);
      return `<li class="wf-card ai-job">${navAction('open-job', titleOf(job), job.id)}${taskStatus(job)}
        ${rangeFacts(job, job.slot)}${facts([['Time before deadline', timeLeft(job.brief.deadline)], ['Upcoming prerequisite', dep ? `${dep.name} · ${dep.done ? 'Complete' : 'Open'}` : 'None']])}
        ${!activeStatus(job) ? controls(action('reschedule', 'Review schedule', { id: job.id })) : ''}</li>`;
    }).join('')}</ul>`) : '');
    const needsAttention = state.jobs.filter(attention);
    renderInto('wf-aiva-issues', needsAttention.length ? `<ul class="wf-list">${needsAttention.map((job) => `<li class="wf-card ai-job">
      ${navAction('open-job', titleOf(job), job.id)}${taskStatus(job)}
      ${controls(engine.reserved.has(job.status) && engine.risks(job, job.slot).length
        ? action('conflict', 'Review alternatives', { id: job.id })
        : action('resume-work', 'Open next action', { id: job.id }))}</li>`).join('')}</ul>` : '');
    if (needsAttention.length && !bridge.state.tasks.some((task) => util.issuesFor(task, bridge.state, now).length)) {
      byId('wf-issue-list').replaceChildren();
    }
    const reminders = summary(now).reminders;
    renderInto('wf-aiva-reminders', card('AIVA reminders and alerts',
      (reminders.length ? `<ul class="wf-list">${reminders.map((item) => `<li class="wf-card">
        ${navAction('open-job', item.name, item.id)}${facts([['Reminder time', date(item.reminder)]])}
        ${controls(action('reminder', 'Change reminder', { id: item.id }))}</li>`).join('')}</ul>` : '')
      + controls(action('events', unread ? `Execution alerts · ${unread} new` : 'Execution alerts', { glyph: 'notifications', compact: !unread }), action('preferences', 'Alert preferences', { glyph: 'settings', compact: true }))));
  }

  function compare(job, change) {
    alternative = { ...change, id: job.id };
    show('queueReview', job.id);
  }

  function earlier(job, kind) {
    const span = (job.brief.duration || 0) * engine.minute;
    if (kind === 'run' && !span) return show('brief', job.id);
    const now = Date.now();
    const range = kind === 'run'
      ? { start: now, end: now + span }
      : engine.propose(job, { outside: true, from: now + 5000 });
    if (!range) return error('There is no earlier slot available.');
    compare(job, { kind, range });
  }

  function lowerPriority(job) {
    const lower = engine.reservations([job.id]).filter((item) => engine.rank[item.priority] > engine.rank[job.brief.priority] && item.slot.end > Date.now());
    for (const item of lower) {
      if (item.ai && activeStatus(engine.find(item.id))) continue;
      const range = engine.propose(job, { exclude: [item.id] });
      if (!range || range.start >= item.slot.end || range.end <= item.slot.start) continue;
      const duration = (item.slot.end - item.slot.start) / engine.minute;
      const moved = engine.propose({ id: item.id, brief: { duration } }, { from: range.end, exclude: [job.id], extra: [range] });
      if (!moved || (item.deadline && moved.end > item.deadline)) continue;
      return compare(job, { kind: 'move-lower', range, moved: { ...item, old: item.slot, range: moved } });
    }
    error('No lower-priority task can move without creating another conflict.');
  }

  function moveUp(job) {
    const queue = orderedQueue();
    const before = queue[queue.indexOf(job) - 1];
    if (!before) return error('This task is already first in the queue.');
    const firstStart = Math.max(Date.now() + 8000, before.slot?.start ?? 0);
    const range = { start: firstStart, end: firstStart + job.brief.duration * engine.minute };
    const secondStart = Math.max(range.end, job.slot?.start ?? 0);
    const second = { start: secondStart, end: secondStart + before.brief.duration * engine.minute };
    if (engine.conflicts(range, [job.id, before.id]).length || engine.conflicts(second, [job.id, before.id]).length) {
      return error('Moving this task earlier would overlap another booking. Try Manage schedule.');
    }
    compare(job, { kind: 'swap', range, moved: { id: before.id, name: titleOf(before), ai: true, old: before.slot ?? {}, slot: before.slot,
      range: second, deadline: before.brief.deadline, reminder: before.reminder } });
  }

  function needsReminderChoice(item, range) {
    return Boolean(item.slot && item.reminder !== null && item.reminder !== undefined && item.slot.start !== range.start);
  }

  function applyAlternative(job) {
    if (!alternative || alternative.id !== job.id) return;
    const change = alternative;
    const v = values();
    const reminderChoiceFor = (name) => v.get(name);
    let range = change.range;
    if (change.kind === 'run') {
      const now = Date.now();
      range = { start: now, end: now + job.brief.duration * engine.minute };
    }
    const moved = change.moved;
    const other = moved?.ai ? engine.find(moved.id) : bridge.state.tasks.find((task) => task.id === moved?.id);
    const ids = moved ? [job.id, moved.id] : [job.id];
    if (range && engine.conflicts(range, ids).length) return error('The proposed time overlaps another task. Choose another start.');
    if (moved && (!other || (other.slot?.start ?? null) !== (moved.slot?.start ?? null)
      || (moved.ai && ![status.scheduled, status.queued, status.paused].includes(other.status))
      || engine.conflicts(moved.range, ids).length || moved.range.start < Date.now())) {
      return error('The other task’s schedule changed. Review the queue again.');
    }
    const newDeadline = change.deadline ?? job.brief.deadline;
    if (moved && ((moved.deadline && moved.range.end > moved.deadline) || (newDeadline && range.end > newDeadline))) {
      return error('Moving these tasks would make one of them finish after its deadline.');
    }
    if (range && range.start < Date.now() - 100 && change.kind !== 'run' && !change.deadline) return error('Choose a start time in the future.');
    for (const [item, slot, fieldName] of [[job, range, 'job-reminder'], [other, moved?.range, 'other-reminder']]) {
      if (!item || !slot || !needsReminderChoice(item, slot)) continue;
      const choice = reminderChoiceFor(fieldName);
      if (!['keep', 'move'].includes(choice)) return error('Choose whether each reminder should stay or move with its task.');
      if (choice === 'move' && item.reminder + slot.start - item.slot.start <= Date.now()) return error('The moved reminder time has passed. Keep the current reminder or change it later.');
    }
    if (['run', 'approve'].includes(change.kind)) {
      if (engine.missing(job).length) return error('Complete the required brief details first.');
      const risks = engine.risks(job, range);
      if (risks.length) return error(risks.join(' '));
    }
    if (moved?.ai) {
      if (needsReminderChoice(other, moved.range) && reminderChoiceFor('other-reminder') === 'move') other.reminder += moved.range.start - other.slot.start;
      other.slot = moved.range;
      other.proposal = moved.range;
      other.order = moved.range.start;
      other.status = status.scheduled;
      other.startNotified = false;
      engine.log(other, 'Scheduled time updated after approval of the queue change.');
    }
    if (moved && !moved.ai) bridge.moveManual(moved.id, moved.range, reminderChoiceFor('other-reminder') === 'move');
    if (range && needsReminderChoice(job, range) && reminderChoiceFor('job-reminder') === 'move') job.reminder += range.start - job.slot.start;
    if (change.deadline) job.brief.deadline = change.deadline;
    if (change.duration) job.brief.duration = change.duration;
    if (change.slides) job.brief.slides = change.slides;
    if (range) job.proposal = range;
    job.warning = '';
    job.riskNotified = false;
    if (['run', 'approve'].includes(change.kind)) {
      engine.approve(job, range, change.kind === 'run');
      return show('detail', job.id);
    }
    if (job.approval && range && engine.reserved.has(job.status)) {
      if (range.end > job.brief.deadline) {
        engine.enter(job, status.approval, 'Updated plan needs review because the estimate exceeds the deadline.');
        job.approval = null;
        job.slot = null;
      } else {
        job.slot = range;
        job.order = range.start;
        job.startNotified = false;
        engine.enter(job, status.scheduled, 'Schedule updated with your approval.');
        if (change.kind === 'swap') return show('queue', null);
        return show('detail', job.id);
      }
    }
    engine.changed();
    show('plan', job.id);
  }

  function preserveDeliveryFields(job) {
    const v = values();
    const version = currentVersion(job);
    job.fileDraft = {
      name: String(v.get('file-name') ?? version.title).trim(),
      format: file.types[version.content.kind].formats.includes(v.get('output-format')) ? v.get('output-format') : version.format,
    };
  }

  async function chooseFolder(job) {
    preserveDeliveryFields(job);
    if (typeof window.showDirectoryPicker !== 'function') return error('Folder access is unavailable here. Use browser downloads.');
    try {
      destination = await window.showDirectoryPicker({ mode: 'readwrite' });
      job.fileConflict = '';
      refreshView(false);
    } catch (failure) {
      if (failure?.name !== 'AbortError') error('Folder access is unavailable or was denied. You can download the file instead.');
    }
  }

  async function fileExists(directory, name) {
    try { await directory.getFileHandle(name); return true; }
    catch (failure) {
      if (failure?.name === 'NotFoundError') return false;
      if (failure?.name === 'TypeMismatchError') return true;
      throw failure;
    }
  }

  async function saveFile(job, instruction) {
    if (saving) return;
    const version = currentVersion(job);
    if (!version?.approved || version.discarded) return error('Approve the current draft before saving.');
    preserveDeliveryFields(job);
    const { format } = job.fileDraft;
    let base = job.fileDraft.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/[. ]+$/g, '');
    if (base.toLowerCase().endsWith(`.${format}`)) base = base.slice(0, -(format.length + 1));
    if (!base || /^\.+$/.test(base)) return error('Enter a file name.');
    if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(base)) base = `AIVA-${base}`;
    const directory = destination;
    const suffix = instruction === 'save-version' ? `-v${version.number}` : instruction === 'save-copy' ? '-copy' : '';
    let name = `${base}${suffix}.${format}`;
    saving = true;
    refreshView(false);
    try {
      if (directory && await fileExists(directory, name)) {
        if (!suffix) {
          job.fileConflict = name;
          refreshView(false);
          return;
        }
        for (let index = 2; await fileExists(directory, name); index += 1) {
          if (index > 1000) throw new Error('Choose a different file name.');
          name = `${base}${suffix}-${index}.${format}`;
        }
      }
      const blob = await file.buildFile(version, format);
      if (directory) {
        if (await fileExists(directory, name)) {
          job.fileConflict = name;
          refreshView(false);
          return;
        }
        const handle = await directory.getFileHandle(name, { create: true });
        if ((await handle.getFile()).size > 0) {
          job.fileConflict = name;
          refreshView(false);
          return;
        }
        const writable = await handle.createWritable();
        try { await writable.write(blob); await writable.close(); }
        catch (failure) { await writable.abort().catch(() => {}); throw failure; }
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = name;
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
      job.fileConflict = '';
      job.saved = { name, location: directory ? directory.name : 'Browser downloads', verified: Boolean(directory),
        bytes: blob.size, version: version.number, elapsed: version.elapsed ?? job.run.elapsed, time: Date.now() };
      engine.enter(job, status.complete, directory ? 'Approved file saved to the chosen folder.' : 'Approved file sent to the browser for download.',
        directory ? 'saved' : undefined);
      if (route.screen === 'save' && route.id === job.id) show('saved', job.id);
    } catch (failure) {
      if (route.screen === 'save' && route.id === job.id) error(failure?.name === 'NotAllowedError'
        ? 'The folder does not allow writing. Choose another folder or use downloads.'
        : (failure?.message || 'The file could not be saved.'));
    } finally {
      saving = false;
      if (route.screen === 'save' && route.id === job.id) {
        for (const control of surface.querySelectorAll('button[data-ai-action^="save-"]')) control.disabled = false;
      }
    }
  }

  async function addSources(job, selected) {
    captureBrief(job);
    const brief = editingBrief(job);
    const attachments = [];
    for (const attachment of [...selected].slice(0, Math.max(0, 10 - brief.sources.length))) {
      const type = attachment.name.split('.').at(-1).toLowerCase();
      const source = { id: `source-${Date.now()}-${Math.random()}`, name: attachment.name, type: type.toUpperCase(), text: '', issue: '' };
      if (!['txt', 'md', 'csv', 'json'].includes(type)) source.issue = 'Text unavailable. Paste an excerpt or attach a readable file.';
      else if (attachment.size > 150000) source.issue = 'File exceeds the local 150 KB text limit.';
      else {
        try {
          source.text = (await attachment.text()).trim();
          if (!source.text) source.issue = 'The file contains no readable text.';
        } catch { source.issue = 'The browser could not read this file.'; }
      }
      attachments.push(source);
    }
    brief.sources.push(...attachments);
    engine.changed();
    if (route.screen === 'brief' && route.id === job.id) refreshView(false);
    announce(attachments.length ? 'Source file selection updated.' : 'Up to ten sources can be attached per task.');
  }

  function reviewPlan(job) {
    captureBrief(job);
    const draft = editingBrief(job);
    const outstanding = engine.missing({ ...job, brief: draft });
    if (outstanding.length) {
      if (!job.editBrief && (job.status !== status.info || job.warning !== outstanding.join(', '))) {
        job.warning = outstanding.join(', ');
        engine.enter(job, status.info, `Still needed: ${outstanding.join(', ')}.`, 'missing');
      }
      refreshView(false);
      return error('Complete the missing details or save this brief as a draft.');
    }
    if (job.editBrief) {
      if (activeStatus(job)) return error('Pause execution before submitting changes to the brief.');
      if (job.brief.kind !== draft.kind) job.steps = engine.stepsFor(draft.kind);
      job.brief = draft;
      delete job.editBrief;
    }
    job.approval = null;
    job.warning = '';
    job.proposal = engine.propose(job);
    engine.enter(job, status.approval, 'Brief complete. The execution plan is ready for approval.');
    if (engine.risks(job, job.proposal).length) {
      engine.event(job, 'risk', `${titleOf(job)} needs a schedule or prerequisite review.`);
      engine.changed();
    }
    show('plan', job.id);
  }

  function approvePlan(job) {
    if (engine.missing(job).length) return show('brief', job.id);
    if (!job.proposal || job.proposal.start <= Date.now()
      || job.proposal.end - job.proposal.start !== job.brief.duration * engine.minute) {
      job.proposal = engine.propose(job);
      engine.changed();
      show('plan', job.id);
      return error('Review the refreshed start time before approving.');
    }
    const blockers = engine.risks(job, job.proposal);
    if (blockers.length) {
      show('conflict', job.id);
      return error(blockers.join(' '));
    }
    if (needsReminderChoice(job, job.proposal)) return compare(job, { kind: 'approve', range: job.proposal });
    engine.approve(job, job.proposal);
    show('detail', job.id);
  }

  function navigateBack(job) {
    if (route.screen === 'brief' && job) captureBrief(job);
    if (route.screen === 'detail' && fromQueue) return show('queue', null);
    if (route.screen === 'queueReview' && alternative?.kind === 'run') return show(job.approval ? 'detail' : 'plan', job.id);
    if (route.screen === 'queueReview' && alternative?.kind === 'swap') return show('queue', null);
    if (route.screen === 'queueReview' && alternative?.kind === 'approve') return show('plan', job.id);
    if (route.screen === 'conflict' && job?.approval) return show('detail', job.id);
    if (route.screen === 'queueReview' || route.screen === 'adjust') return show('conflict', job.id);
    const destinationScreen = previous[route.screen];
    if (destinationScreen) show(destinationScreen, job?.id);
    else returnToWorkflow();
  }

  function changeSlide(index) {
    const version = currentVersion(engine.find(route.id));
    if (!version || version.content.kind !== 'presentation') return;
    const next = Math.max(0, Math.min(version.content.slides.length - 1, index));
    if (next === reviewIndex) return;
    reviewIndex = next;
    refreshView(false);
    surface.querySelector('.ai-thumbnail[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    announce(`Slide ${next + 1} of ${version.content.slides.length}.`);
  }

  function handle(key, control) {
    const job = engine.find(control.dataset.id || route.id);
    const value = control.dataset.value;
    switch (key) {
      case 'back': navigateBack(job); break;
      case 'queue': case 'events': case 'preferences': case 'blueprints': show(key, null); break;
      case 'ready': {
        const items = state.jobs.filter((item) => [status.ready, status.approved].includes(item.status));
        if (items.length === 1) { reviewIndex = 0; show('review', items[0].id); }
        else show('queue', null);
        break;
      }
      case 'open-job': case 'open-alert': if (job) openTask(job.id); break;
      case 'resume-work': if (job) resumeWork(job.id); break;
      case 'manual-task': bridge.openManual(control.dataset.id, control); break;
      case 'convert-manual': {
        const task = bridge.state.tasks.find((item) => item.id === control.dataset.id);
        if (task) {
          const created = engine.create(task.name);
          created.manualOrigin = task.id;
          created.brief.project = task.project;
          created.brief.priority = task.priority;
          created.brief.deadline = task.deadline;
          created.brief.duration = task.duration ?? created.brief.duration;
          created.brief.prerequisite = task.prerequisite ?? '';
          engine.changed();
          show('brief', created.id);
        }
        break;
      }
      case 'open-hours': returnToWorkflow(false); bridge.setTab('schedule', byId('wf-work-start')); break;
      case 'brief': case 'detail': case 'plan': case 'reminder': case 'dependencies': case 'versions':
      case 'revision': case 'discard': case 'cancel': case 'priority': case 'saved':
        if (job) show(key, job.id);
        break;
      case 'conflict': case 'reschedule': if (job) show('conflict', job.id); break;
      case 'edit-plan': if (job) show('edit', job.id); break;
      case 'brief-chip':
        captureBrief(job);
        if (value === 'title') { editingBrief(job).title = 'AIVA Project Overview'; editingBrief(job).topic = 'AIVA and its local-first workflow assistant'; }
        if (value === 'audience') editingBrief(job).audience = 'Faculty reviewers';
        if (value === 'project') editingBrief(job).project = 'AIVA';
        engine.changed();
        refreshView(false);
        break;
      case 'attach-report':
        captureBrief(job);
        if (!editingBrief(job).sources.some((source) => source.id === file.projectSource.id) && editingBrief(job).sources.length < 10) editingBrief(job).sources.push({ ...file.projectSource });
        engine.changed();
        refreshView(false);
        announce('AIVA project report attached.');
        break;
      case 'attach-excerpt': {
        const text = String(values().get('source-excerpt') ?? '').trim();
        captureBrief(job);
        if (!text) return error('Paste a source excerpt first.');
        if (editingBrief(job).sources.length >= 10) return error('Remove a source before adding another.');
        editingBrief(job).sources.push({ id: `excerpt-${Date.now()}`, name: 'Pasted source excerpt', type: 'Text excerpt', text });
        engine.changed();
        refreshView(false);
        break;
      }
      case 'remove-source':
        captureBrief(job);
        editingBrief(job).sources = editingBrief(job).sources.filter((source) => source.id !== value);
        engine.changed();
        refreshView(false);
        break;
      case 'save-brief':
        captureBrief(job);
        if (job.editBrief) engine.changed();
        else engine.enter(job, status.info, 'Brief saved for later.');
        returnToWorkflow();
        announce('Task brief saved.');
        break;
      case 'review-plan': reviewPlan(job); break;
      case 'save-plan':
        engine.enter(job, status.approval, 'Execution plan saved as a draft.');
        returnToWorkflow();
        announce('Execution plan saved as a draft.');
        break;
      case 'save-plan-edit': case 'alternate-plan': {
        const v = values();
        const duration = Number(v.get('duration'));
        const steps = job.steps.map((_, i) => String(v.get(`step${i}`) ?? '').trim());
        if (!steps.every(Boolean) || !Number.isInteger(duration) || duration < 1 || duration > 1440) return error('Enter all six steps and an estimate from 1 to 1,440 minutes.');
        job.brief.instructions = String(v.get('instructions') ?? '').trim();
        job.brief.duration = duration;
        if (key === 'alternate-plan') {
          job.steps = job.brief.kind === 'presentation'
            ? ['Identify the strongest source evidence', 'Set a narrative for the audience', 'Outline the deck and choose visual layouts',
              'Write concise slide content and notes', 'Export the PowerPoint and check slide count', 'Prepare the draft for user review']
            : ['Identify required source data', 'Outline the answer for the intended audience', 'Organize supporting details',
              'Generate a concise draft', 'Render the chosen file type', 'Prepare the draft for user review'];
          job.proposal = engine.propose(job, { from: (job.proposal?.start ?? Date.now()) + 15 * engine.minute });
        } else {
          job.steps = steps;
          const start = pickedTime(v.get('start'));
          job.proposal = start === null ? engine.propose(job) : { start, end: start + duration * engine.minute };
        }
        engine.changed();
        show('plan', job.id);
        break;
      }
      case 'approve-plan': approvePlan(job); break;
      case 'run-now': earlier(job, 'run'); break;
      case 'try-earlier': earlier(job, 'earlier'); break;
      case 'custom-start': {
        const start = pickedTime(values().get('new-start'));
        if (start === null || start <= Date.now()) return error('Choose a future start.');
        compare(job, { kind: 'move', range: { start, end: start + job.brief.duration * engine.minute } });
        break;
      }
      case 'move-lower': lowerPriority(job); break;
      case 'change-deadline': case 'reduce-scope':
        alternative = { kind: key === 'change-deadline' ? 'deadline' : 'scope', id: job.id };
        show('adjust', job.id);
        break;
      case 'confirm-adjust': {
        const v = values();
        if (alternative.kind === 'deadline') {
          const deadline = pickedTime(v.get('deadline'));
          if (deadline === null || deadline <= Date.now() || deadline <= job.brief.deadline) return error('Choose a later deadline.');
          compare(job, { ...alternative, deadline, range: job.proposal ?? job.slot ?? engine.propose(job) });
        } else {
          const duration = Number(v.get('duration'));
          const slides = v.has('slides') ? Number(v.get('slides')) : undefined;
          if (!Number.isInteger(duration) || duration < 1 || duration >= job.brief.duration
            || (slides !== undefined && (!Number.isInteger(slides) || slides < 1 || slides > job.brief.slides))) return error('Choose a shorter estimate and a valid slide count.');
          compare(job, { ...alternative, duration, slides, range: engine.propose({ ...job, brief: { ...job.brief, duration } }) });
        }
        break;
      }
      case 'move-up': moveUp(job); break;
      case 'apply-alternative': applyAlternative(job); break;
      case 'save-priority':
        job.brief.priority = String(values().get('priority'));
        engine.changed();
        show('queue', null);
        break;
      case 'save-reminder': {
        const time = pickedTime(values().get('reminder'));
        if (time === null || time <= Date.now()) return error('Choose a future reminder time.');
        job.reminder = time;
        job.reminderNotified = false;
        engine.changed();
        show('detail', job.id);
        announce('Reminder time saved.');
        break;
      }
      case 'remove-reminder':
        job.reminder = null;
        engine.changed();
        show('detail', job.id);
        announce('Reminder canceled.');
        break;
      case 'save-preferences': {
        const v = values();
        for (const key of Object.keys(engine.eventLabels)) state.preferences[key] = v.has(key);
        engine.changed();
        show('events', null);
        break;
      }
      case 'read-events':
        for (const notice of state.notifications) notice.read = true;
        engine.changed();
        refreshView(false);
        break;
      case 'pause': engine.pause(job); break;
      case 'resume': engine.resume(job); break;
      case 'retry': engine.retry(job); break;
      case 'scenario':
        job.scenario = value === 'fail' ? 'fail' : 'interrupt';
        engine.changed();
        refreshView(false);
        break;
      case 'confirm-cancel':
        engine.cancel(job);
        show('detail', job.id);
        break;
      case 'review':
        if (job && currentVersion(job)) { reviewIndex = 0; show('review', job.id); }
        break;
      case 'slide': show('slide', job.id); break;
      case 'slide-prev': changeSlide(reviewIndex - 1); break;
      case 'slide-next': changeSlide(reviewIndex + 1); break;
      case 'jump-slide': changeSlide(Number(value)); break;
      case 'request-changes': {
        const v = values();
        const text = String(v.get('revision') ?? '').trim();
        if (!text) return error('Describe what you want changed.');
        const slide = v.get('slide');
        engine.queueRevision(job, text, slide === null || slide === 'all' ? null : Number(slide), currentVersion(job).number);
        show('detail', job.id);
        break;
      }
      case 'regenerate':
        engine.queueRevision(job, 'Regenerate from the current brief.', null, currentVersion(job).number, true);
        show('detail', job.id);
        break;
      case 'run-revision': engine.runRevision(job); break;
      case 'compare-version': olderVersion = Number(value); reviewIndex = 0; show('compare', job.id); break;
      case 'restore-version': {
        const version = job.versions.find((version) => version.number === Number(value));
        if (!version) break;
        const restored = { ...structuredClone(version), number: Math.max(...job.versions.map((item) => item.number)) + 1,
          sourceVersion: version.number, approved: null, discarded: false, instructions: `Restored from version ${version.number}.`, date: Date.now() };
        job.versions.push(restored);
        job.selectedVersion = restored.number;
        reviewIndex = 0;
        engine.enter(job, status.ready, `Version ${version.number} restored as a new draft.`);
        show('review', job.id);
        break;
      }
      case 'confirm-discard': {
        const version = currentVersion(job);
        version.discarded = true;
        const available = [...job.versions].reverse().find((item) => !item.discarded);
        job.selectedVersion = available?.number ?? null;
        if (available) engine.enter(job, available.approved ? status.approved : status.ready, 'Draft discarded. A previous version is selected.');
        else engine.queueRevision(job, 'Draft discarded. Generate another draft from the brief.', null, version.number, true);
        show(available ? 'review' : 'detail', job.id);
        break;
      }
      case 'approve-draft': {
        const version = currentVersion(job);
        if (version && !version.discarded) {
          version.approved = Date.now();
          engine.enter(job, status.approved, `Draft version ${version.number} approved.`);
          refreshView(false);
          announce('Draft approved. Choose where to save it when ready.');
        }
        break;
      }
      case 'save':
        if (currentVersion(job)?.approved) { destination = null; job.fileConflict = ''; show('save', job.id); }
        break;
      case 'folder': void chooseFolder(job); break;
      case 'use-downloads':
        preserveDeliveryFields(job);
        destination = null;
        job.fileConflict = '';
        refreshView(false);
        break;
      case 'save-file': case 'save-version': case 'save-copy': void saveFile(job, key); break;
      case 'save-blueprint': {
        const existing = state.blueprints.findIndex((item) => item.jobId === job.id);
        const blueprint = { id: job.id, jobId: job.id, name: titleOf(job), brief: { ...job.brief, sources: [], prerequisite: '' }, steps: [...job.steps] };
        if (existing < 0) state.blueprints.push(blueprint);
        else state.blueprints[existing] = blueprint;
        engine.changed();
        show('blueprints', null);
        break;
      }
      case 'use-blueprint': {
        const blueprint = state.blueprints.find((item) => item.id === control.dataset.id);
        if (blueprint) createFrom(blueprint.brief.objective || example, blueprint);
        break;
      }
    }
  }

  root.addEventListener('click', (event) => {
    const control = event.target instanceof Element ? event.target.closest('button[data-ai-action]') : null;
    if (!control || !root.contains(control) || control.disabled) return;
    handle(control.dataset.aiAction, control);
  });

  surface.addEventListener('input', (event) => {
    if (route.screen !== 'brief' || event.target.name === 'source-excerpt' || event.target.type === 'file') return;
    const job = engine.find(route.id);
    if (!job) return;
    captureBrief(job);
    const missing = engine.missing({ ...job, brief: editingBrief(job) });
    byId('ai-missing').innerHTML = missing.length ? warning(`Needed before execution: ${missing.join(', ')}.`) : '<p class="ai-ready">Brief ready for planning.</p>';
  });

  surface.addEventListener('change', (event) => {
    const job = engine.find(route.id);
    if (route.screen === 'compare' && event.target.name === 'compare-slide') {
      reviewIndex = Number(event.target.value);
      refreshView(false);
      surface.querySelector('[name="compare-slide"]')?.focus({ preventScroll: true });
      return;
    }
    if (!job || route.screen !== 'brief') return;
    if (event.target.id === 'ai-attachment') void addSources(job, event.target.files);
    if (event.target.name === 'kind') refreshView(false);
  });

  surface.addEventListener('submit', (event) => {
    event.preventDefault();
    const control = event.target.querySelector('button.wf-button-primary:not(:disabled)');
    control?.click();
  });

  surface.addEventListener('pointerdown', (event) => {
    if (event.target instanceof Element && event.target.closest('[data-ai-slide-region]')) {
      gestureStart = { x: event.clientX, y: event.clientY };
    }
  });
  surface.addEventListener('pointerup', (event) => {
    if (!gestureStart) return;
    const x = event.clientX - gestureStart.x;
    const y = event.clientY - gestureStart.y;
    gestureStart = null;
    if (Math.abs(x) > 36 && Math.abs(x) > Math.abs(y) * 1.4) changeSlide(reviewIndex + (x < 0 ? 1 : -1));
  });
  surface.addEventListener('pointercancel', () => { gestureStart = null; });
  surface.addEventListener('keydown', (event) => {
    if (['review', 'slide'].includes(route.screen) && ['ArrowLeft', 'ArrowRight'].includes(event.key)
      && !(event.target instanceof HTMLInputElement)) {
      event.preventDefault();
      changeSlide(reviewIndex + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  });
  window.addEventListener('online', bridge.render);
  window.addEventListener('offline', bridge.render);

  window.aivaWorkflowUI = {
    summary, taskEntries, renderInsets, createFrom, openTask, openReminder, returnToWorkflow,
    reservations: () => state.jobs.filter((job) => engine.reserved.has(job.status) && job.slot).map(reserve),
  };
  engine.startQueue(() => bridge.state, (saved) => {
    storageAvailable = saved;
    bridge.render();
    if (!surface.hidden && ['detail', 'queue'].includes(route.screen)) refreshView(false);
  });
  bridge.render();
}());
