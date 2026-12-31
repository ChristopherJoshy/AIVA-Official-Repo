(function () {
  'use strict';

  const root = document.getElementById('workflow');
  const data = window.aivaWorkflowData;
  const byId = (id) => document.getElementById(id);
  const dialog = byId('wf-dialog');
  const dialogTitle = byId('wf-dialog-title');
  const dialogBody = byId('wf-dialog-body');
  const status = byId('wf-status');
  const search = byId('wf-search');
  const filter = byId('wf-filter');
  const startInput = byId('wf-work-start');
  const finishInput = byId('wf-work-end');
  const tabs = ['tasks', 'schedule', 'reminders'];
  const dateFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' });
  const timeFormat = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' });
  const todayFormat = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric' });
  const issueInfo = {
    blocked: ['Blocked', 'Open prerequisite', 'prerequisite'],
    overdue: ['Overdue', 'Review alternatives', 'suggest'],
    unscheduled: ['Unscheduled', 'Find a slot', 'suggest'],
    missed: ['Scheduled time passed', 'Review alternatives', 'suggest'],
    late: ['Scheduled after deadline', 'Review alternatives', 'suggest'],
    conflict: ['Schedule conflict', 'Review alternatives', 'suggest'],
    outside: ['Outside working hours', 'Review alternatives', 'suggest'],
    duration: ['Estimate changed', 'Review alternatives', 'suggest'],
  };
  const state = data.load();
  let activeTab = 'tasks';
  let opener = null;
  let comparison = null;

  const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const safe = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => escapes[character]);
  const glyph = (name) => `<svg class="od-icon" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
  const findTask = (id) => state.tasks.find((task) => task.id === id);
  const aiva = () => window.aivaWorkflowUI;

  function schedulingState() {
    return { ...state, tasks: [...state.tasks, ...(aiva()?.reservations() ?? [])] };
  }

  function save(message) {
    byId('wf-storage-message').hidden = data.store(state);
    render();
    status.textContent = message;
  }

  function dateLabel(timestamp) {
    return `${dateFormat.format(timestamp)} · ${timeFormat.format(timestamp)}`;
  }

  function timeMarkup(timestamp, fallback = 'None') {
    return timestamp === null || timestamp === undefined
      ? fallback
      : `<time datetime="${new Date(timestamp).toISOString()}">${dateLabel(timestamp)}</time>`;
  }

  function detail(label, value) {
    return `<div class="wf-time-row"><dt>${label}</dt><dd>${value}</dd></div>`;
  }

  function times(task) {
    return detail('Deadline', timeMarkup(task.deadline, 'No deadline'))
      + detail('Planned start', timeMarkup(task.slot?.start, 'Unscheduled'))
      + detail('Planned finish', timeMarkup(task.slot?.end, 'Unscheduled'));
  }

  function button(action, label, id = '', variant = '', compactIcon = '') {
    const tooltip = compactIcon ? ` aria-label="${safe(label)}" data-icon-label="${safe(label)}"` : '';
    return `<button type="button" class="wf-button ${variant}${compactIcon ? ' compact-icon' : ''}" data-wf-action="${action}" data-task-id="${safe(id)}"${tooltip}>${compactIcon ? glyph(compactIcon) : label}</button>`;
  }

  function empty(message) {
    return `<p class="wf-empty">${message}</p>`;
  }

  function taskLink(task) {
    return `<button type="button" class="wf-open od-row" data-wf-action="view-task" data-task-id="${safe(task.id)}">
      <span class="od-field od-fill"><span class="wf-task-name">${safe(task.name)}</span>
      ${task.project ? `<span class="wf-task-meta">${safe(task.project)}</span>` : ''}</span>
      ${glyph('chevron')}
    </button>`;
  }

  function badges(task, issues) {
    const priority = `${task.priority[0].toUpperCase()}${task.priority.slice(1)} priority`;
    const statusBadges = task.completed
      ? '<span class="wf-badge" data-issue="completed">Completed</span>'
      : issues.map((issue) => `<span class="wf-badge" data-issue="${issue}">${issueInfo[issue][0]}</span>`).join('');
    return `<div class="wf-badges od-cluster"><span class="wf-badge">${priority}</span>${statusBadges}</div>`;
  }

  function summaryRow(label, value, icon, action, id = '') {
    return `<button type="button" class="wf-summary od-row" data-wf-action="${action}" data-task-id="${safe(id)}">
      ${glyph(icon)}
      <span class="od-field od-fill"><span class="wf-summary-label">${label}</span><span class="wf-summary-value">${value}</span></span>
      ${glyph('chevron')}
    </button>`;
  }

  function upcomingReminders(now) {
    return state.tasks.filter((task) => !task.completed && task.reminder !== null && task.reminder >= now)
      .sort((a, b) => a.reminder - b.reminder);
  }

  function renderSummary(now, issues) {
    const intel = aiva()?.summary(now);
    const nextTasks = state.tasks.filter((task) => !task.completed && task.slot?.start >= now);
    const nextTask = [...nextTasks, ...(intel?.scheduled ?? [])].sort((a, b) => a.slot.start - b.slot.start)[0];
    const nextReminder = [...upcomingReminders(now), ...(intel?.reminders ?? [])].sort((a, b) => a.reminder - b.reminder)[0];
    const attention = state.tasks.filter((task) => issues.get(task.id).length > 0).length + (intel?.attention ?? 0);
    const date = byId('wf-today-date');
    date.dateTime = data.localInputDate(now);
    date.textContent = todayFormat.format(now);
    byId('wf-summary').innerHTML = [
      nextTask
        ? summaryRow('Next scheduled task', `${safe(nextTask.name)} · ${dateLabel(nextTask.slot.start)}`, 'calendar', nextTask.ai ? 'view-aiva-task' : 'view-task', nextTask.id)
        : summaryRow('Next scheduled task', 'No task scheduled', 'calendar', 'go-schedule'),
      nextReminder
        ? summaryRow('Next reminder', `${safe(nextReminder.name)} · ${dateLabel(nextReminder.reminder)}`, 'notifications', nextReminder.ai ? 'edit-aiva-reminder' : 'edit-reminder', nextReminder.id)
        : summaryRow('Next reminder', 'No upcoming reminders', 'notifications', 'go-reminders'),
      summaryRow('Needs attention', `${attention} ${attention === 1 ? 'task' : 'tasks'}`, 'attention', 'go-attention'),
    ].join('');
  }

  function isToday(timestamp, today) {
    return timestamp !== null && timestamp !== undefined && data.localInputDate(timestamp) === today;
  }

  function renderTasks(now, issues) {
    const today = data.localInputDate(now);
    const query = search.value.trim().toLocaleLowerCase();
    const matching = state.tasks.filter((task) => {
      if (filter.value === 'completed' ? !task.completed : task.completed) return false;
      if (filter.value === 'attention' && issues.get(task.id).length === 0) return false;
      if (filter.value === 'today' && !isToday(task.deadline, today) && !isToday(task.slot?.start, today)) return false;
      return task.name.toLocaleLowerCase().includes(query) || task.project.toLocaleLowerCase().includes(query);
    });
    const rows = data.sortedTasks([...matching, ...(aiva()?.taskEntries(filter.value, query, today) ?? [])]);

    const messages = {
      active: 'No active tasks.',
      today: 'No active tasks are due or scheduled today.',
      attention: 'No tasks need attention.',
      completed: 'No completed tasks.',
    };
    byId('wf-task-list').innerHTML = rows.length
      ? `<ul class="wf-list">${rows.map((task) => task.ai ? task.html : `<li class="wf-card">${taskLink(task)}${badges(task, issues.get(task.id))}
          <dl class="wf-label-grid">${detail('Deadline', timeMarkup(task.deadline, 'No deadline'))}</dl></li>`).join('')}</ul>`
      : empty(query ? 'No tasks match your search.' : messages[filter.value]);
  }

  function taskIssues(task, issues) {
    const rows = issues.map((issue) => {
      const [label, actionLabel, action] = issueInfo[issue];
      return `<div class="wf-issue od-row"><span>${label}</span>${button(action, actionLabel, task.id)}</div>`;
    });
    return `<li class="wf-card">${taskLink(task)}${rows.join('')}</li>`;
  }

  function renderSchedule(issues) {
    const needsAttention = data.sortedTasks(state.tasks).filter((task) => issues.get(task.id).length);
    byId('wf-issue-list').innerHTML = needsAttention.length
      ? `<ul class="wf-list">${needsAttention.map((task) => taskIssues(task, issues.get(task.id))).join('')}</ul>`
      : empty('No tasks need attention.');

    const planned = state.tasks.filter((task) => !task.completed && task.slot)
      .sort((a, b) => a.slot.start - b.slot.start);
    const groups = new Map();
    for (const task of planned) {
      const day = data.localInputDate(task.slot.start);
      if (!groups.has(day)) groups.set(day, []);
      groups.get(day).push(task);
    }
    byId('wf-schedule-list').innerHTML = planned.length
      ? [...groups.values()].map((tasks) => `<section class="wf-schedule-group">
          <h4 class="wf-list-heading">${dateFormat.format(tasks[0].slot.start)}</h4>
          <ul class="wf-list">${tasks.map((task) => `<li class="wf-card">${taskLink(task)}
            <dl class="wf-label-grid">${times(task)}</dl>
            <div>${button('suggest', 'Suggest a new slot', task.id)}</div></li>`).join('')}</ul>
        </section>`).join('')
      : empty('No planned tasks. Open a task to find a slot.');
  }

  function renderReminders(now) {
    const upcoming = upcomingReminders(now);
    byId('wf-reminder-list').innerHTML = upcoming.length
      ? `<ul class="wf-list">${upcoming.map((task) => `<li class="wf-card">${taskLink(task)}
          <dl class="wf-label-grid">${detail('Reminder time', timeMarkup(task.reminder))}</dl>
          <div class="od-cluster">${button('edit-reminder', 'Change reminder', task.id)}${button('cancel-reminder', 'Cancel reminder', task.id)}</div>
        </li>`).join('')}</ul>`
      : empty('No upcoming reminders. Set one for an active task.');
  }

  function render() {
    const now = Date.now();
    const schedule = schedulingState();
    const issues = new Map(state.tasks.map((task) => [task.id, data.issuesFor(task, schedule, now)]));
    renderSummary(now, issues);
    renderTasks(now, issues);
    renderSchedule(issues);
    renderReminders(now);
    aiva()?.renderInsets(now);
  }

  function setTab(tab, focusTarget) {
    activeTab = tab;
    for (const name of tabs) {
      const isSelected = name === tab;
      const control = byId(`wf-tab-${name}`);
      control.setAttribute('aria-selected', String(isSelected));
      control.tabIndex = isSelected ? 0 : -1;
      byId(`wf-${name}`).hidden = !isSelected;
    }
    if (focusTarget) focusTarget.focus();
  }

  function showDialog(title, content, source) {
    if (!dialog.open) opener = source instanceof HTMLElement ? source : null;
    dialogTitle.textContent = title;
    dialogBody.innerHTML = content;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    dialogTitle.focus({ preventScroll: true });
  }

  function formError(message, field) {
    const error = dialogBody.querySelector('[data-wf-error]');
    error.textContent = message;
    error.hidden = false;
    field?.focus();
  }

  function formBody(action, id, fields, actions) {
    return `<form class="wf-form" novalidate data-wf-form="${action}" data-task-id="${safe(id)}">
      ${fields}
      <p class="wf-error" data-wf-error role="alert" hidden></p>
      <div class="wf-form-actions od-cluster">${actions}</div>
    </form>`;
  }

  function field(label, name, value, options = '') {
    return `<label class="wf-field"><span class="wf-label">${label}</span>
      <input class="wf-input" name="${name}" value="${safe(value)}" ${options}/></label>`;
  }

  function selectField(label, name, options) {
    return `<label class="wf-field"><span class="wf-label">${label}</span><select class="wf-input" name="${name}">${options}</select></label>`;
  }

  function option(value, label, selectedValue) {
    return `<option value="${safe(value)}"${value === selectedValue ? ' selected' : ''}>${safe(label)}</option>`;
  }

  function draftTask(source) {
    showDialog('Add task', formBody('interpret', '', `
      <label class="wf-field">
        <span class="wf-label">Describe your task</span>
        <textarea class="wf-input" name="description" maxlength="800" placeholder="Send project notes, due tomorrow at 4 pm, 30 minutes, high priority"></textarea>
      </label>
      <fieldset class="wf-reminder-choice ai-execution-choice"><legend>Who will do this task?</legend>
        <label class="wf-radio"><input type="radio" name="execution" value="manual" checked /> <span>I’ll do it</span></label>
        <label class="wf-radio"><input type="radio" name="execution" value="aiva" /> <span class="od-row">${glyph('spark')} Let AIVA do it</span></label>
      </fieldset>
      <p class="wf-muted" id="wf-execution-recommendation" hidden></p>
      <div>${button('aiva-example', 'Use presentation example')}</div>`, button('interpret', 'Review details', '', 'wf-button-primary')), source);
  }

  function taskEditor(task, draft, source) {
    const input = task ?? draft ?? {};
    const taskId = task?.id ?? '';
    const prerequisite = state.tasks
      .filter((candidate) => data.canChoosePrerequisite(taskId, candidate.id, state.tasks))
      .map((candidate) => option(candidate.id, candidate.name, input.prerequisite)).join('');
    const priority = [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']]
      .map(([key, label]) => option(key, label, input.priority ?? 'medium')).join('');
    const missing = input.missingPrerequisite
      ? `<p class="wf-warning">Choose an existing prerequisite for “${safe(input.missingPrerequisite)}” if needed.</p>`
      : '';
    const fields = field('Task name', 'name', input.name, 'type="text" maxlength="120"')
      + `<div class="wf-pair">${selectField('Priority', 'priority', priority)}
          ${field('Estimate (minutes)', 'duration', input.duration, 'type="number" min="1" max="1440" step="1"')}</div>`
      + field('Deadline', 'deadline', data.localInputTime(input.deadline), 'type="datetime-local"')
      + selectField('Prerequisite', 'prerequisite', `<option value="">None</option>${prerequisite}`)
      + missing
      + field('Project <span class="wf-optional">(optional)</span>', 'project', input.project, 'type="text" maxlength="80"');
    const actions = button('save-task', 'Save task', taskId, 'wf-button-primary')
      + (task ? '' : button('save-and-suggest', 'Save &amp; find a slot'));
    showDialog(task ? 'Edit task' : 'Review task details', formBody('save-task', taskId, fields, actions), source);
  }

  function showTask(task, source) {
    const prerequisite = findTask(task.prerequisite);
    const prerequisiteLabel = prerequisite
      ? `${safe(prerequisite.name)}${prerequisite.completed ? ' · Completed' : ''}`
      : 'None';
    const estimate = task.duration ? `${task.duration} min` : 'No estimate';
    const fields = times(task)
      + detail('Estimated duration', estimate)
      + detail('Prerequisite', prerequisiteLabel)
      + detail('Reminder time', timeMarkup(task.reminder, 'No reminder'));
    const actions = [
      button('edit-task', 'Edit task', task.id, '', 'edit'),
      button('toggle-complete', task.completed ? 'Reopen' : 'Complete', task.id, 'wf-button-primary'),
    ];
    if (prerequisite) actions.push(button('prerequisite', 'Open prerequisite', task.id));
    if (!task.completed) {
      actions.push(button('suggest', task.slot ? 'Suggest a new slot' : 'Suggest a slot', task.id));
      actions.push(button('edit-reminder', task.reminder === null ? 'Set reminder' : 'Change reminder', task.id));
    }
    if (task.reminder !== null) actions.push(button('cancel-reminder', 'Cancel reminder', task.id));
    showDialog(task.name, `
      ${task.project ? `<p class="wf-muted">${safe(task.project)}</p>` : ''}
      ${badges(task, data.issuesFor(task, schedulingState(), Date.now()))}
      <dl class="wf-label-grid">${fields}</dl>
      <div class="wf-form-actions od-cluster">${actions.join('')}</div>`, source);
  }

  function saveTask(form, schedule) {
    const task = findTask(form.dataset.taskId);
    const values = new FormData(form);
    const name = String(values.get('name') ?? '').trim();
    if (!name) return formError('Enter a task name.', form.elements.namedItem('name'));
    if (name.length > 120) return formError('Use 120 characters or fewer for the task name.', form.elements.namedItem('name'));
    const durationText = String(values.get('duration') ?? '');
    const duration = durationText ? Number(durationText) : null;
    if (duration !== null && (!Number.isInteger(duration) || duration < 1 || duration > 1440)) {
      return formError('Enter a duration from 1 to 1,440 minutes.', form.elements.namedItem('duration'));
    }
    const deadlineText = String(values.get('deadline') ?? '');
    const deadline = deadlineText ? new Date(deadlineText).getTime() : null;
    if (deadline !== null && !Number.isFinite(deadline)) {
      return formError('Enter a valid deadline.', form.elements.namedItem('deadline'));
    }
    const prerequisite = String(values.get('prerequisite') ?? '') || null;
    if (prerequisite && (!findTask(prerequisite) || !data.canChoosePrerequisite(task?.id, prerequisite, state.tasks))) {
      return formError('Choose a prerequisite that does not depend on this task.', form.elements.namedItem('prerequisite'));
    }
    const id = task?.id ?? (globalThis.crypto?.randomUUID?.() ?? `task-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    const saved = {
      id, name, deadline, duration, prerequisite,
      project: String(values.get('project') ?? '').trim().slice(0, 80),
      priority: String(values.get('priority') ?? 'medium'),
      completed: task?.completed ?? false,
      slot: task?.slot ?? null,
      reminder: task?.reminder ?? null,
    };
    if (task) {
      state.tasks = state.tasks.map((item) => item.id === task.id ? saved : item);
    } else {
      state.tasks.push(saved);
      filter.value = 'active';
      search.value = '';
    }
    save(`${name} saved.`);
    if (schedule) showSuggestion(saved);
    else if (task) showTask(saved);
    else dialog.close();
  }

  function showSuggestion(task, source, after = null) {
    if (task.completed) return showTask(task, source);
    if (data.isBlocked(task, state.tasks)) {
      const prerequisite = findTask(task.prerequisite);
      return showDialog('Task is blocked', `<p>Complete “${safe(prerequisite.name)}” to schedule “${safe(task.name)}”.</p>
        <div>${button('prerequisite', 'Open prerequisite', task.id, 'wf-button-primary')}</div>`, source);
    }
    if (!task.duration) {
      return showDialog('Estimate the task', formBody('save-duration', task.id,
        `<p>How long will “${safe(task.name)}” take? AIVA needs an estimate to find a free slot.</p>`
        + field('Estimated duration (minutes)', 'duration', '', 'type="number" min="1" max="1440" step="1"'),
        button('save-duration', 'Find a slot', task.id, 'wf-button-primary')), source);
    }

    const range = data.suggestSlot(task, schedulingState(), Date.now(), after);
    if (!range) {
      if (after !== null) return showDialog('No later slot available', `<p>There are no later openings within your working hours in the next 30 days.</p>
        <div>${button('suggest', 'See earliest suggestion', task.id, 'wf-button-primary')}</div>`, source);
      return showDialog('No slot available', `<p>AIVA couldn’t find ${task.duration} free minutes within your working hours in the next 30 days.</p>
        <div class="od-cluster">${button('open-hours', 'Adjust working hours')}${button('edit-task', 'Edit estimate', task.id)}</div>`, source);
    }

    comparison = { id: task.id, range, oldStart: task.slot?.start ?? null, oldEnd: task.slot?.end ?? null, reminder: task.reminder };
    const shifted = task.slot && task.reminder !== null
      ? task.reminder + (range.start - task.slot.start)
      : null;
    const when = shifted !== null && shifted !== task.reminder
      ? `<fieldset class="wf-reminder-choice"><legend>What should happen to the reminder?</legend>
          <label class="wf-radio"><input type="radio" name="reminder-choice" value="keep" /><span class="od-field"><strong>Keep its current time</strong>${timeMarkup(task.reminder)}</span></label>
          <label class="wf-radio"><input type="radio" name="reminder-choice" value="move"${shifted <= Date.now() ? ' disabled' : ''} />
            <span class="od-field"><strong>Move it with the task</strong>${timeMarkup(shifted)}${shifted <= Date.now() ? '<span class="wf-muted">This time has passed.</span>' : ''}</span></label>
        </fieldset>`
      : '';
    const late = task.deadline !== null && range.end > task.deadline
      ? '<p class="wf-warning">The proposed finish is after the deadline.</p>' : '';
    showDialog('Review suggested slot', formBody('apply-slot', task.id, `
      <p class="wf-task-name">${safe(task.name)}</p>
      <dl class="wf-label-grid">${detail('Deadline', timeMarkup(task.deadline, 'No deadline'))}</dl>
      <table class="wf-schedule-table">
        <thead><tr><th scope="col">Time</th><th scope="col">Current</th><th scope="col">Proposed</th></tr></thead>
        <tbody>
          <tr><th scope="row">Start</th><td>${timeMarkup(task.slot?.start, 'Unscheduled')}</td><td>${timeMarkup(range.start)}</td></tr>
          <tr><th scope="row">Finish</th><td>${timeMarkup(task.slot?.end, 'Unscheduled')}</td><td>${timeMarkup(range.end)}</td></tr>
        </tbody>
      </table>${late}${when}`, button('apply-slot', 'Apply slot', task.id, 'wf-button-primary')
        + button('next-slot', 'Try another slot', task.id)), source);
  }

  function applySlot(form, task) {
    if (!comparison || comparison.id !== task.id) return;
    const { range, oldStart, oldEnd, reminder } = comparison;
    const now = Date.now();
    if (task.completed || (task.slot?.start ?? null) !== oldStart || (task.slot?.end ?? null) !== oldEnd
      || task.reminder !== reminder || !data.canUseSlot(task, range, schedulingState(), now)) {
      return showDialog('Slot changed', `<p>Find another slot using the current schedule.</p>
        <div>${button('suggest', 'Find a new slot', task.id, 'wf-button-primary')}</div>`);
    }
    const changesReminder = oldStart !== null && reminder !== null && oldStart !== range.start;
    const choice = new FormData(form).get('reminder-choice');
    if (changesReminder && choice !== 'keep' && choice !== 'move') {
      return formError('Choose whether to keep or move the reminder.', form.querySelector('input[name="reminder-choice"]'));
    }
    const movedReminder = changesReminder && choice === 'move' ? reminder + (range.start - oldStart) : reminder;
    if (changesReminder && choice === 'move' && movedReminder <= now) {
      return formError('The moved reminder would be in the past. Keep the original time or change it after scheduling.');
    }
    task.slot = range;
    task.reminder = movedReminder;
    comparison = null;
    save(`${task.name} scheduled.`);
    showTask(task);
  }

  function reminderEditor(task, source) {
    const active = data.sortedTasks(state.tasks.filter((item) => !item.completed));
    if (!active.length) return showDialog('Set reminder', '<p>Add an active task before setting a reminder.</p>', source);
    const options = active.map((item) => option(item.id, item.project ? `${item.name} · ${item.project}` : item.name, task?.id)).join('');
    const picker = task
      ? `<p class="wf-task-name">${safe(task.name)}</p><input type="hidden" name="task" value="${safe(task.id)}" />`
      : selectField('Linked task', 'task', `<option value="">Choose a task</option>${options}`);
    const actions = button('save-reminder', 'Save reminder', task?.id, 'wf-button-primary')
      + (task?.reminder !== null && task?.reminder !== undefined ? button('cancel-reminder', 'Cancel reminder', task.id) : '');
    const fields = picker + field('Reminder date and time', 'reminder', data.localInputTime(task?.reminder), 'type="datetime-local"');
    showDialog(task?.reminder !== null && task?.reminder !== undefined ? 'Change reminder' : 'Set reminder',
      formBody('save-reminder', task?.id, fields, actions), source);
  }

  function saveReminder(form) {
    const values = new FormData(form);
    const task = findTask(String(values.get('task') ?? ''));
    if (!task || task.completed) return formError('Choose an active task.', form.elements.namedItem('task'));
    const timestamp = new Date(String(values.get('reminder') ?? '')).getTime();
    if (!Number.isFinite(timestamp) || timestamp <= Date.now()) {
      return formError('Choose a future reminder date and time.', form.elements.namedItem('reminder'));
    }
    task.reminder = timestamp;
    save(`Reminder saved for ${task.name}.`);
    dialog.close();
  }

  function reminderCancellation(task, source) {
    showDialog('Cancel reminder?', `<p>The reminder for “${safe(task.name)}” at ${dateLabel(task.reminder)} will be removed.</p>
      <div class="wf-form-actions od-cluster">
        ${button('close', 'Keep reminder')}
        ${button('remove-reminder', 'Cancel reminder', task.id, 'wf-button-danger')}
      </div>`, source);
  }

  function saveHours() {
    const hours = { start: startInput.value, end: finishInput.value };
    const error = byId('wf-hours-error');
    if (!data.validHours(hours)) {
      error.textContent = 'Enter a start and a later finish on the same day.';
      error.hidden = false;
      (hours.start ? finishInput : startInput).focus();
      return;
    }
    error.hidden = true;
    state.hours = hours;
    save('Working hours saved.');
  }

  function run(action, task, source) {
    const form = dialogBody.querySelector('form');
    switch (action) {
      case 'add': draftTask(source); break;
      case 'close': dialog.close(); break;
      case 'go-schedule': setTab('schedule', byId('wf-planned-title')); break;
      case 'go-attention': setTab('schedule', byId('wf-attention-title')); break;
      case 'go-reminders': setTab('reminders', byId('wf-reminders-title')); break;
      case 'view-aiva-task': aiva()?.openTask(source.dataset.taskId); break;
      case 'edit-aiva-reminder': aiva()?.openReminder(source.dataset.taskId); break;
      case 'aiva-example': {
        const description = form.elements.namedItem('description');
        description.value = 'Create an eight-slide presentation about our project by Friday.';
        form.elements.namedItem('execution').value = 'aiva';
        description.dispatchEvent(new Event('input', { bubbles: true }));
        description.focus();
        break;
      }
      case 'save-hours': saveHours(); break;
      case 'open-hours':
        setTab('schedule');
        opener = startInput;
        dialog.close();
        break;
      case 'view-task': if (task) showTask(task, source); break;
      case 'edit-task': if (task) taskEditor(task, null, source); break;
      case 'prerequisite': {
        const prerequisite = findTask(task?.prerequisite);
        if (prerequisite) showTask(prerequisite, source);
        break;
      }
      case 'interpret': {
        const values = new FormData(form);
        const description = String(values.get('description') ?? '').trim();
        if (!description) formError('Describe the task you want to add.', form.elements.namedItem('description'));
        else if (values.get('execution') === 'aiva' && aiva()) {
          dialog.close();
          requestAnimationFrame(() => aiva().createFrom(description));
        }
        else taskEditor(null, data.interpret(description, state.tasks, Date.now()));
        break;
      }
      case 'save-task': saveTask(form, false); break;
      case 'save-and-suggest': saveTask(form, true); break;
      case 'toggle-complete':
        if (task) {
          task.completed = !task.completed;
          save(`${task.name} ${task.completed ? 'completed' : 'reopened'}.`);
          showTask(task);
        }
        break;
      case 'suggest': if (task) showSuggestion(task, source); break;
      case 'next-slot': if (task && comparison?.id === task.id) showSuggestion(task, source, comparison.range.start); break;
      case 'save-duration': {
        if (!task) break;
        const duration = Number(new FormData(form).get('duration'));
        if (!Number.isInteger(duration) || duration < 1 || duration > 1440) {
          formError('Enter a duration from 1 to 1,440 minutes.', form.elements.namedItem('duration'));
          break;
        }
        task.duration = duration;
        save('Estimate saved.');
        showSuggestion(task);
        break;
      }
      case 'apply-slot': if (task) applySlot(form, task); break;
      case 'set-reminder': reminderEditor(undefined, source); break;
      case 'edit-reminder': if (task) reminderEditor(task, source); break;
      case 'save-reminder': saveReminder(form); break;
      case 'cancel-reminder':
        if (task && task.reminder !== null) reminderCancellation(task, source);
        break;
      case 'remove-reminder':
        if (task && task.reminder !== null) {
          task.reminder = null;
          save(`Reminder canceled for ${task.name}.`);
          dialog.close();
        }
        break;
    }
  }

  root.addEventListener('workflow-open', () => {
    aiva()?.returnToWorkflow(false);
    search.value = '';
    filter.value = 'active';
    startInput.value = state.hours.start;
    finishInput.value = state.hours.end;
    byId('wf-hours-error').hidden = true;
    setTab('tasks');
    render();
  });

  for (const tab of tabs) {
    const control = byId(`wf-tab-${tab}`);
    control.addEventListener('click', () => setTab(tab));
    control.addEventListener('keydown', (event) => {
      const index = tabs.indexOf(tab);
      const keys = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      };
      if (!Object.hasOwn(keys, event.key)) return;
      event.preventDefault();
      const next = tabs[keys[event.key]];
      setTab(next, byId(`wf-tab-${next}`));
    });
  }

  root.addEventListener('click', (event) => {
    const control = event.target instanceof Element ? event.target.closest('button[data-wf-action]') : null;
    if (control) run(control.dataset.wfAction, findTask(control.dataset.taskId), control);
  });
  search.addEventListener('input', render);
  dialog.addEventListener('input', (event) => {
    if (!(event.target instanceof HTMLTextAreaElement) || event.target.name !== 'description') return;
    const suggestion = byId('wf-execution-recommendation');
    if (!suggestion) return;
    suggestion.hidden = !event.target.value.trim();
    suggestion.textContent = window.aivaWorkflowFiles?.suggestsAiva(event.target.value)
      ? 'Suggested: Let AIVA do it.' : 'Suggested: I’ll do it.';
  });
  filter.addEventListener('change', render);
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement) || event.isComposing) return;
    const field = event.target;
    if (field === startInput || field === finishInput) {
      event.preventDefault();
      saveHours();
    } else if (['text', 'number'].includes(field.type) && field.form?.dataset.wfForm) {
      event.preventDefault();
      run(field.form.dataset.wfForm, findTask(field.form.dataset.taskId), null);
    }
  });
  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.target;
    if (form instanceof HTMLFormElement && form.dataset.wfForm) {
      run(form.dataset.wfForm, findTask(form.dataset.taskId), null);
    }
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    comparison = null;
    const oldAction = opener?.dataset.wfAction;
    const oldId = opener?.dataset.taskId;
    const replacement = oldAction && Array.from(root.querySelectorAll('button[data-wf-action]'))
      .find((item) => item.dataset.wfAction === oldAction && item.dataset.taskId === oldId && !item.closest('[hidden], dialog'));
    const original = opener?.isConnected && !opener.closest('[hidden], dialog') ? opener : null;
    (original || replacement || byId(`wf-tab-${activeTab}`)).focus();
    opener = null;
  });
  window.aivaWorkflowBridge = {
    state, render, setTab,
    openManual(id, source) {
      const task = findTask(id);
      if (task) showTask(task, source);
    },
    moveManual(id, range, moveReminder) {
      const task = findTask(id);
      if (!task?.slot) return false;
      if (moveReminder && task.reminder !== null) task.reminder += range.start - task.slot.start;
      task.slot = range;
      save(`${task.name} rescheduled.`);
      return true;
    },
  };
}());
