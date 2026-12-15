(function () {
  'use strict';

  const storageKey = 'aiva.workflow.v1';
  const minute = 60000;
  const priorityOrder = { high: 0, medium: 1, low: 2 };
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

  function validTime(value) {
    return Number.isFinite(value) && Number.isFinite(new Date(value).getTime());
  }

  function validHours(hours) {
    return Boolean(hours && /^([01]\d|2[0-3]):[0-5]\d$/.test(hours.start)
      && /^([01]\d|2[0-3]):[0-5]\d$/.test(hours.end) && hours.start < hours.end);
  }

  function validTask(task) {
    return Boolean(task && typeof task.id === 'string' && typeof task.name === 'string'
      && typeof task.project === 'string' && Object.hasOwn(priorityOrder, task.priority)
      && typeof task.completed === 'boolean'
      && (task.prerequisite === null || typeof task.prerequisite === 'string')
      && (task.deadline === null || validTime(task.deadline))
      && (task.reminder === null || validTime(task.reminder))
      && (task.duration === null || (Number.isInteger(task.duration) && task.duration > 0 && task.duration <= 1440))
      && (task.slot === null || (task.slot && validTime(task.slot.start)
        && validTime(task.slot.end) && task.slot.start < task.slot.end)));
  }

  function load() {
    const initial = { tasks: [], hours: { start: '09:00', end: '17:00' } };
    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey));
      if (!saved || !Array.isArray(saved.tasks) || !validHours(saved.hours)) return initial;
      const ids = new Set();
      const tasks = saved.tasks.filter((task) => {
        if (!validTask(task) || ids.has(task.id)) return false;
        ids.add(task.id);
        return true;
      });
      return { tasks, hours: saved.hours };
    } catch {
      return initial;
    }
  }

  function store(state) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  function pad(number) {
    return String(number).padStart(2, '0');
  }

  function localInputTime(timestamp) {
    if (timestamp === null || !validTime(timestamp)) return '';
    const date = new Date(timestamp);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function localInputDate(timestamp) {
    return localInputTime(timestamp).slice(0, 10);
  }

  function dateAt(day, time) {
    const [hour, min] = time.split(':').map(Number);
    const result = new Date(day);
    result.setHours(hour, min, 0, 0);
    return result.getTime();
  }

  function workWindow(day, hours) {
    return { start: dateAt(day, hours.start), end: dateAt(day, hours.end) };
  }

  function overlaps(first, second) {
    return first.start < second.end && second.start < first.end;
  }

  function isBlocked(task, tasks) {
    const prerequisite = tasks.find((item) => item.id === task.prerequisite);
    return Boolean(prerequisite && !prerequisite.completed);
  }

  function canChoosePrerequisite(taskId, prerequisiteId, tasks) {
    const seen = new Set([taskId]);
    let next = prerequisiteId;
    while (next) {
      if (seen.has(next)) return false;
      seen.add(next);
      next = tasks.find((task) => task.id === next)?.prerequisite;
    }
    return true;
  }

  function issuesFor(task, state, now) {
    if (task.completed) return [];
    const issues = [];
    if (isBlocked(task, state.tasks)) issues.push('blocked');
    if (task.deadline !== null && task.deadline < now) issues.push('overdue');
    if (!task.slot) {
      issues.push('unscheduled');
      return issues;
    }
    if (task.slot.end <= now) {
      issues.push('missed');
    } else if (task.deadline !== null && task.slot.end > task.deadline) {
      issues.push('late');
    }
    if (state.tasks.some((item) => item.id !== task.id && !item.completed && item.slot && overlaps(item.slot, task.slot))) {
      issues.push('conflict');
    }
    const window = workWindow(task.slot.start, state.hours);
    if (task.slot.start < window.start || task.slot.end > window.end) issues.push('outside');
    if (task.duration && task.slot.end - task.slot.start !== task.duration * minute) issues.push('duration');
    return issues;
  }

  function sortedTasks(tasks) {
    return [...tasks].sort((first, second) => (
      priorityOrder[first.priority] - priorityOrder[second.priority]
      || (first.deadline ?? Infinity) - (second.deadline ?? Infinity)
      || first.name.localeCompare(second.name)
    ));
  }

  function canUseSlot(task, range, state, now) {
    if (!task.duration || isBlocked(task, state.tasks) || range.start < now) return false;
    const window = workWindow(range.start, state.hours);
    return range.start >= window.start && range.end <= window.end
      && range.end - range.start === task.duration * minute
      && !state.tasks.some((item) => item.id !== task.id && !item.completed && item.slot && overlaps(item.slot, range));
  }

  function suggestSlot(task, state, now, after = null) {
    if (!task.duration || isBlocked(task, state.tasks)) return null;
    const duration = task.duration * minute;
    const increment = 15 * minute;
    const roundUp = (timestamp) => Math.ceil(timestamp / increment) * increment;
    const bookings = state.tasks
      .filter((item) => item.id !== task.id && !item.completed && item.slot && item.slot.end > now)
      .map((item) => item.slot)
      .sort((a, b) => a.start - b.start);
    const day = new Date(now);
    for (let offset = 0; offset < 30; offset += 1) {
      const window = workWindow(day, state.hours);
      let start = roundUp(Math.max(window.start, now + minute, after === null ? 0 : after + increment));
      while (start + duration <= window.end) {
        const candidate = { start, end: start + duration };
        const conflict = bookings.find((booking) => overlaps(candidate, booking));
        if (conflict) {
          start = roundUp(conflict.end);
        } else if (task.slot?.start !== start) {
          return candidate;
        } else {
          start += increment;
        }
      }
      day.setDate(day.getDate() + 1);
    }
    return null;
  }

  function parseDeadline(phrase, now) {
    const date = new Date(now);
    const iso = phrase.match(/^(\d{4})-(\d\d)-(\d\d)/);
    if (iso) {
      date.setFullYear(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
      if (date.getFullYear() !== Number(iso[1]) || date.getMonth() !== Number(iso[2]) - 1
        || date.getDate() !== Number(iso[3])) return null;
    } else if (phrase.startsWith('tomorrow')) {
      date.setDate(date.getDate() + 1);
    } else if (phrase.startsWith('in ')) {
      date.setDate(date.getDate() + Number(phrase.match(/\d+/)[0]));
    } else if (!phrase.startsWith('today')) {
      const weekday = days.indexOf(phrase.match(/[a-z]+/g).find((word) => days.includes(word)));
      if (weekday < 0) return null;
      const delta = (weekday - date.getDay() + 7) % 7;
      date.setDate(date.getDate() + (phrase.startsWith('next ') && delta === 0 ? 7 : delta));
    }
    const clock = phrase.match(/(?:\s+(?:at\s+|by\s+)?|t)(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/);
    if (!clock || phrase.startsWith('in ')) return dateAt(date, '23:59');
    let hour = Number(clock[1]);
    if (clock[3]) {
      if (hour < 1 || hour > 12) return null;
      hour = (hour % 12) + (clock[3] === 'pm' ? 12 : 0);
    }
    if (hour > 23) return null;
    return dateAt(date, `${pad(hour)}:${clock[2] ?? '00'}`);
  }

  function interpret(source, tasks, now) {
    let name = source;
    const priority = name.match(/\b(?:(high|medium|low)\s+priority|priority\s*:?\s*(high|medium|low))\b/i);
    if (priority) name = name.replace(priority[0], '');
    const due = name.match(/\b(?:due\s+|deadline\s*:?\s*|by\s+)?((?:today|tomorrow|in\s+\d+\s+days?|(?:next\s+)?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|\d{4}-\d{2}-\d{2})(?:(?:\s+(?:at\s+|by\s+)?|T)\d{1,2}(?::[0-5]\d)?\s*(?:am|pm)?)?)(?![\w:])/i);
    const deadline = due ? parseDeadline(due[1].toLowerCase().trimEnd(), now) : null;
    if (validTime(deadline)) name = name.replace(due[0], '');
    const effort = name.match(/\b(?:for\s+|takes?\s+|duration\s*:?\s*|estimated\s+)?(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b(?:\s+(\d+)\s*(?:minutes?|mins?|m)\b)?/i);
    let duration = null;
    if (effort) {
      const multiplier = /^h/i.test(effort[2]) ? 60 : 1;
      const minutes = Math.round(Number(effort[1]) * multiplier + Number(effort[3] ?? 0));
      if (minutes > 0 && minutes <= 1440) {
        duration = minutes;
        name = name.replace(effort[0], '');
      }
    }
    const project = name.match(/\b(?:for\s+)?project\s*:?\s*([^,;\n]+?)(?=\s+(?:after|prerequisite)\b|[,;\n]|$)/i);
    if (project) name = name.replace(project[0], '');
    const requirement = name.match(/\b(?:after|prerequisite\s*:)\s*([^,;\n]+)/i);
    if (requirement) name = name.replace(requirement[0], '');
    const prerequisiteName = requirement?.[1].trim();
    const prerequisite = prerequisiteName
      ? tasks.find((task) => task.name.toLowerCase() === prerequisiteName.toLowerCase())?.id ?? null
      : null;

    return {
      name: name.replace(/\s+/g, ' ').replace(/\s+[,;]\s*|[,;]\s*[,;]/g, ' ').replace(/^[,;\s]+|[,;\s]+$/g, '').trim(),
      priority: (priority?.[1] ?? priority?.[2] ?? 'medium').toLowerCase(),
      deadline,
      duration,
      project: project?.[1].trim() ?? '',
      prerequisite,
      missingPrerequisite: prerequisiteName && !prerequisite ? prerequisiteName : '',
    };
  }

  window.aivaWorkflowData = {
    load, store, validHours, canChoosePrerequisite, localInputTime, localInputDate,
    sortedTasks, issuesFor, isBlocked, suggestSlot, canUseSlot, interpret, minute,
  };
}());
