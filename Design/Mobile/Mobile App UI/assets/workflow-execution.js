(function () {
  'use strict';

  const files = window.aivaWorkflowFiles;
  const manualData = window.aivaWorkflowData;
  const minute = 60000;
  const storageKey = 'aiva.execution.v1';
  const eventLabels = {
    reminder: 'Task reminder due',
    starting: 'Execution about to begin',
    missing: 'Missing information',
    interrupted: 'Task execution interrupted',
    risk: 'Deadline at risk',
    ready: 'Draft ready for review',
    revised: 'Revision completed',
    saved: 'File saved successfully',
  };
  const status = {
    info: 'Awaiting Information', approval: 'Awaiting Approval', scheduled: 'Scheduled',
    queued: 'Queued', running: 'Generating', paused: 'Paused', blocked: 'Blocked',
    ready: 'Draft Ready for Review', revision: 'Revision Requested', approved: 'Approved',
    complete: 'Completed', failed: 'Failed', cancelled: 'Cancelled',
  };
  const resting = new Set([status.complete, status.cancelled]);
  const reserved = new Set([status.scheduled, status.queued, status.running, status.paused]);
  const rank = { high: 0, medium: 1, low: 2 };
  const initialSteps = [
    'Review source documents', 'Understand the project context', 'Generate the presentation outline',
    'Create slide content', 'Generate the presentation file', 'Prepare the draft for user review',
  ];
  const emptyRun = () => ({ cursor: 0, started: null, elapsed: 0, activeSince: null, nextAt: null, outline: [], content: null, version: null });
  const identifier = () => globalThis.crypto?.randomUUID?.() ?? `aiva-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  function read() {
    const defaults = { jobs: [], blueprints: [], notifications: [], preferences: {}, last: null };
    try {
      const current = JSON.parse(localStorage.getItem(storageKey));
      if (!current || !Array.isArray(current.jobs)) return defaults;
      return {
        ...defaults, ...current,
        jobs: current.jobs.filter((job) => job?.id && job.brief && Array.isArray(job.steps) && Array.isArray(job.versions)
          && Array.isArray(job.activity) && job.run && Object.values(status).includes(job.status)),
        blueprints: Array.isArray(current.blueprints) ? current.blueprints : [],
        notifications: Array.isArray(current.notifications) ? current.notifications : [],
      };
    } catch { return defaults; }
  }

  const state = read();
  let listening = () => {};
  let manual = () => ({ tasks: [], hours: { start: '09:00', end: '17:00' } });
  let busy = false;
  let lastTick = Date.now();

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  function changed() {
    listening(persist());
  }

  function event(job, kind, message) {
    if (state.preferences[kind] === false) return;
    state.notifications.unshift({ id: identifier(), jobId: job.id, category: kind, title: eventLabels[kind], message, time: Date.now(), read: false });
    state.notifications = state.notifications.slice(0, 80);
  }

  function log(job, text) {
    job.activity.unshift({ time: Date.now(), text });
    if (job.activity.length > 100) job.activity.length = 100;
  }

  function enter(job, value, message, eventKind) {
    job.status = value;
    job.updated = Date.now();
    if (message) log(job, message);
    if (eventKind) event(job, eventKind, message);
    changed();
  }

  function create(text, from) {
    const interpreted = manualData.interpret(text, manual().tasks, Date.now());
    const kind = files.kindFor(text);
    const count = text.match(/\b(\d{1,2}|six|seven|eight|nine|ten|twelve)[ -]slides?\b/i);
    const spelled = { six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
    const slides = count ? Number(count[1]) || spelled[count[1].toLowerCase()] : 8;
    const about = text.match(/\b(?:about|on)\s+(.+?)(?=\s+\b(?:by|due|deadline)\b|[.,]|$)/i);
    const base = {
      objective: text, kind, title: '', topic: about?.[1] ?? '', project: interpreted.project,
      audience: '', slides: Math.max(1, Math.min(25, slides)), sources: [], style: 'editorial',
      format: files.types[kind].formats[0], priority: interpreted.priority, deadline: interpreted.deadline,
      duration: interpreted.duration ?? (kind === 'presentation' ? 45 : 25),
      prerequisite: interpreted.prerequisite ?? '', instructions: '',
    };
    if (kind !== 'presentation') base.title = interpreted.name.slice(0, 110);
    const brief = from ? { ...base, ...from.brief, objective: text || from.brief.objective, deadline: interpreted.deadline, sources: [], prerequisite: '' } : base;
    const steps = from ? [...from.steps] : stepsFor(brief.kind);
    const job = {
      id: identifier(), brief, steps, status: status.info, slot: null, proposal: null, reminder: null,
      activity: [], run: emptyRun(), versions: [], selectedVersion: null, revisions: [],
      approval: null, saved: null, created: Date.now(), updated: Date.now(), order: Date.now(), warning: '', scenario: '',
    };
    state.jobs.unshift(job);
    state.last = { view: 'brief', id: job.id };
    changed();
    return job;
  }

  function stepsFor(kind) {
    return kind === 'presentation' ? [...initialSteps] : [
      'Review source materials', 'Understand the task context', 'Generate the draft outline',
      `Create the ${files.types[kind].label.toLowerCase()} content`, 'Generate the deliverable file', 'Prepare the draft for user review',
    ];
  }

  function find(id) { return state.jobs.find((job) => job.id === id); }

  function prerequisite(job) {
    const id = job.brief.prerequisite;
    if (!id) return null;
    const jobMatch = find(id);
    if (jobMatch) return { id, name: jobMatch.brief.title, done: jobMatch.status === status.complete, ai: true };
    const task = manual().tasks.find((item) => item.id === id);
    return task ? { id, name: task.name, done: task.completed, ai: false } : { id, name: 'Unavailable prerequisite', done: false, ai: false };
  }

  function missing(job) {
    const brief = job.brief;
    const requirements = [];
    if (!brief.title.trim()) requirements.push('Title');
    if (!brief.topic.trim()) requirements.push('Topic or purpose');
    if (['presentation', 'email'].includes(brief.kind) && !brief.audience.trim()) requirements.push(brief.kind === 'email' ? 'Recipient' : 'Target audience');
    if (!Number.isInteger(brief.duration) || brief.duration < 1 || brief.duration > 1440) requirements.push('Execution estimate');
    if (!Number.isFinite(brief.deadline)) requirements.push('Deadline');
    if (brief.kind === 'spreadsheet' && !files.usedSources(brief).some((source) => source.type === 'CSV')) requirements.push('Readable CSV file');
    if (['presentation', 'document', 'report'].includes(brief.kind) && !files.usedSources(brief).length) requirements.push('Readable source material');
    if (brief.kind === 'presentation' && (!Number.isInteger(brief.slides) || brief.slides < 1 || brief.slides > 25)) requirements.push('Slide count from 1 to 25');
    return requirements;
  }

  function reservations(excluded = []) {
    const all = [
      ...manual().tasks.map((task) => ({ ...task, ai: false })),
      ...state.jobs.map((job) => ({ id: job.id, name: job.brief.title, slot: job.slot, deadline: job.brief.deadline,
        priority: job.brief.priority, completed: !reserved.has(job.status), reminder: job.reminder, ai: true })),
    ];
    return all.filter((task) => !task.completed && task.slot && !excluded.includes(task.id)).sort((a, b) => a.slot.start - b.slot.start);
  }

  function conflicts(range, excluded = []) {
    if (!range) return [];
    return reservations(excluded).filter(({ slot }) => range.start < slot.end && slot.start < range.end);
  }

  function propose(job, { outside = false, from = Date.now() + 8000, exclude = [], extra = [] } = {}) {
    if (!Number.isInteger(job.brief.duration) || job.brief.duration < 1 || job.brief.duration > 1440) return null;
    const span = job.brief.duration * minute;
    const day = new Date(from);
    const windows = manual().hours;
    const blocked = [...reservations([job.id, ...exclude]).map((task) => task.slot), ...extra].sort((a, b) => a.start - b.start);
    for (let offset = 0; offset < 30; offset += 1) {
      const start = new Date(day);
      const end = new Date(day);
      const [startHour, startMin] = windows.start.split(':').map(Number);
      const [endHour, endMin] = windows.end.split(':').map(Number);
      start.setHours(startHour, startMin, 0, 0);
      end.setHours(endHour, endMin, 0, 0);
      if (outside) { start.setHours(0, 0, 0, 0); end.setHours(24, 0, 0, 0); }
      let cursor = Math.max(start.getTime(), from);
      for (const range of blocked) {
        if (range.end <= cursor) continue;
        if (cursor + span <= range.start) break;
        cursor = Math.max(cursor, range.end);
      }
      if (cursor + span <= end.getTime()) return { start: cursor, end: cursor + span };
      day.setDate(day.getDate() + 1);
    }
    return null;
  }

  function risks(job, range) {
    const details = [];
    if (!range) details.push('There is no open window in the next 30 days.');
    const dep = prerequisite(job);
    if (dep && !dep.done) details.push(`Prerequisite still open: ${dep.name}.`);
    if (range && job.brief.deadline && range.end > job.brief.deadline) details.push('Estimated completion is after the deadline.');
    if (range && conflicts(range, [job.id]).length) details.push('The execution window overlaps another task.');
    return details;
  }

  function recordWarning(job, message) {
    if (job.warning !== message) log(job, message);
    job.warning = message;
    changed();
  }

  function approve(job, range, immediate = false) {
    job.slot = range;
    job.proposal = range;
    job.approval = Date.now();
    job.warning = '';
    job.startNotified = false;
    job.riskNotified = false;
    job.run = emptyRun();
    job.revision = null;
    enter(job, immediate ? status.queued : status.scheduled, immediate ? 'Plan approved and queued to run now.' : 'Plan approved and scheduled.');
  }

  function freezeRun(job, ended = Date.now()) {
    if (job.run.activeSince !== null) job.run.elapsed += Math.max(0, ended - job.run.activeSince);
    job.run.activeSince = null;
    job.run.nextAt = null;
    job.runToken = '';
  }

  function pause(job, note = 'Execution was paused.', interrupted = false, ended = Date.now()) {
    freezeRun(job, ended);
    enter(job, status.paused, note, interrupted ? 'interrupted' : undefined);
  }

  function start(job) {
    const now = Date.now();
    const blockers = missing(job);
    if (blockers.length) {
      job.warning = `Provide ${blockers.join(', ').toLowerCase()}.`;
      enter(job, status.info, job.warning, 'missing');
      return;
    }
    const dep = prerequisite(job);
    if (dep && !dep.done) {
      job.warning = `Waiting for “${dep.name}”.`;
      enter(job, status.blocked, job.warning, 'missing');
      return;
    }
    if (!job.approval) {
      enter(job, status.approval, 'The execution plan needs approval.');
      return;
    }
    const remaining = job.run.cursor ? (job.steps.length - job.run.cursor) * 2600 : job.brief.duration * minute;
    if (!job.revision && job.brief.deadline < now + remaining - 2000) {
      job.warning = 'Estimated completion now falls after the deadline. Review the schedule before continuing.';
      enter(job, status.blocked, job.warning, 'risk');
      return;
    }
    job.run.started ??= now;
    job.run.activeSince = now;
    job.run.nextAt = now + 2600;
    job.runToken = identifier();
    job.warning = '';
    enter(job, status.running, job.run.cursor ? 'Execution resumed from the saved step.' : 'Local simulation started.');
  }

  function resume(job) {
    if (state.jobs.some((item) => item.id !== job.id && item.status === status.running)) {
      enter(job, status.queued, 'Resume queued behind the active task.');
    } else start(job);
  }

  function retry(job) {
    job.scenario = '';
    job.warning = '';
    enter(job, status.queued, 'Execution queued to retry the last incomplete step.');
  }

  function cancel(job) {
    freezeRun(job);
    enter(job, status.cancelled, 'Execution canceled.');
  }

  function queueRevision(job, instructions, slide, version, regenerate = false) {
    job.revision = { instructions, slide, version, regenerate };
    job.revisions.push({ instructions, slide, sourceVersion: version, time: Date.now() });
    job.run = emptyRun();
    job.warning = '';
    enter(job, status.revision, regenerate ? 'Regeneration requested.' : 'Revision instructions saved.');
  }

  function runRevision(job) {
    if (job.approval && job.revision) enter(job, status.queued, 'Revision queued.');
  }

  async function advance(job) {
    const run = job.run;
    const token = job.runToken;
    if (job.scenario === 'interrupt') {
      job.scenario = '';
      pause(job, 'The local simulation was interrupted. Resume from the last completed step.', true);
      return;
    }
    if (job.scenario === 'fail' && run.cursor >= 3) {
      job.scenario = '';
      freezeRun(job);
      job.warning = 'The simulated generation step failed. Retry to continue from this step.';
      enter(job, status.failed, job.warning, 'interrupted');
      return;
    }
    let message;
    switch (run.cursor) {
      case 0:
        if (missing(job).length) { freezeRun(job); enter(job, status.info, 'A required source or brief detail is unavailable.', 'missing'); return; }
        message = files.usedSources(job.brief).length ? 'Source material reviewed for the local draft.' : 'Task brief reviewed.';
        break;
      case 1: message = 'Project context and audience applied to the brief.'; break;
      case 2: run.outline = files.buildOutline(job.brief); message = 'Deliverable outline created.'; break;
      case 3: {
        const revision = job.revision;
        const parent = revision && job.versions.find((version) => version.number === revision.version);
        run.content = parent && !revision.regenerate
          ? files.revise(parent.content, revision.instructions, revision.slide)
          : files.buildContent(job.brief, run.outline);
        message = job.brief.kind === 'presentation' ? 'Slide content generated in the simulation.' : 'Draft content prepared locally.';
        break;
      }
      case 4: {
        const number = Math.max(0, ...job.versions.map((version) => version.number)) + 1;
        const version = { number, title: job.brief.title, outline: run.outline, content: run.content,
          format: job.brief.format, date: Date.now(), bytes: 0, approved: null, discarded: false,
          instructions: job.revision?.instructions ?? '', sourceVersion: job.revision?.version ?? null };
        const blob = await files.buildFile(version);
        if (job.status !== status.running || job.runToken !== token) return;
        version.bytes = blob.size;
        run.version = version;
        message = `${version.format.toUpperCase()} file rendered locally.`;
        break;
      }
      case 5:
        run.cursor += 1;
        freezeRun(job);
        run.version.elapsed = run.elapsed;
        job.versions.push(run.version);
        job.selectedVersion = run.version.number;
        enter(job, status.ready, 'Draft prepared for review.', job.revision ? 'revised' : 'ready');
        return;
    }
    if (job.status !== status.running || job.runToken !== token) return;
    run.cursor += 1;
    const now = Date.now();
    run.elapsed += now - run.activeSince;
    run.activeSince = now;
    run.nextAt = now + 2600;
    job.updated = now;
    log(job, message);
    changed();
  }

  async function tick() {
    if (busy) return;
    const now = Date.now();
    if (now - lastTick > 45000) {
      for (const job of state.jobs.filter((item) => item.status === status.running)) {
        pause(job, 'The app was suspended. Resume to continue from the saved step.', true, lastTick);
      }
    }
    lastTick = now;
    for (const job of state.jobs.filter((item) => !resting.has(item.status) && item.reminder && item.reminder <= now && item.reminder !== item.reminderNotified)) {
      job.reminderNotified = job.reminder;
      event(job, 'reminder', `Reminder for ${job.brief.title || 'your AIVA task'}.`);
      changed();
    }
    for (const job of state.jobs.filter((item) => item.status === status.scheduled && item.slot)) {
      if (!job.startNotified && job.slot.start - now <= minute) {
        job.startNotified = true;
        event(job, 'starting', `${job.brief.title} is approaching its scheduled start.`);
        changed();
      }
      if (job.slot.start <= now) enter(job, status.queued, 'Scheduled start reached.');
    }
    for (const job of state.jobs.filter((item) => [status.scheduled, status.queued, status.running, status.paused].includes(item.status) && item.slot)) {
      const forecast = job.status === status.running ? now + (job.steps.length - job.run.cursor) * 2600 : Math.max(now, job.slot.start) + job.brief.duration * minute;
      if (!job.riskNotified && job.brief.deadline && forecast > job.brief.deadline) {
        job.riskNotified = true;
        event(job, 'risk', `${job.brief.title} may finish after its deadline.`);
        changed();
      }
    }
    const active = state.jobs.find((job) => job.status === status.running);
    if (!active) {
      const next = state.jobs.filter((job) => job.status === status.queued)
        .sort((a, b) => a.order - b.order || rank[a.brief.priority] - rank[b.brief.priority])[0];
      if (next) start(next);
      return;
    }
    if (active.run.nextAt > now) return;
    busy = true;
    try { await advance(active); }
    catch (error) {
      if (active.status === status.running) {
        freezeRun(active);
        active.warning = error instanceof Error ? error.message : 'Generation could not continue. Retry the task.';
        enter(active, status.failed, active.warning, 'interrupted');
      }
    } finally { busy = false; }
  }

  function startQueue(getManual, notify) {
    manual = getManual;
    listening = notify;
    for (const job of state.jobs.filter((item) => item.status === status.running)) {
      job.run.activeSince = null;
      pause(job, 'The app restarted. Resume to continue from the last completed step.', true);
    }
    window.setInterval(tick, 950);
  }

  window.aivaWorkflowExecution = {
    state, status, resting, reserved, eventLabels, rank, create, find, stepsFor, prerequisite, missing,
    reservations, conflicts, propose, risks, changed, persist, event, log, enter, recordWarning, approve, pause,
    resume, retry, cancel, queueRevision, runRevision, startQueue, minute,
  };
}());
