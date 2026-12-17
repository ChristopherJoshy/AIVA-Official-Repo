from datetime import datetime, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo


class Problem(Exception):
    pass


def require(condition, message):
    if not condition:
        raise Problem(message)


def stamp(value, zone):
    if not value:
        return None
    try:
        wall = datetime.strptime(value, '%Y-%m-%d %H:%M')
    except (ValueError, TypeError):
        raise Problem('Use a real date and time: YYYY-MM-DD HH:MM.') from None
    require(1971 <= wall.year <= 9998, 'Choose a year between 1971 and 9998.')
    choices = {int(wall.replace(tzinfo=zone, fold=i).timestamp()) for i in (0, 1)}
    valid = [t for t in choices if datetime.fromtimestamp(t, zone).replace(tzinfo=None) == wall]
    require(len(valid) == 1, 'This time is skipped or repeated by daylight saving. Choose a different time.')
    return valid[0]


def display(value, zone):
    return datetime.fromtimestamp(value, zone).strftime('%Y-%m-%d %H:%M') if value else ''


def interval(task):
    return task['start'], task['start'] + task['minutes'] * 60


def late(task):
    if not task['start'] or not task['due']:
        return 0
    return max(0, (interval(task)[1] - task['due']) // 60)


def hours(data):
    days = data['days']
    require(isinstance(days, list) and days and all(type(day) is int and 1 <= day <= 7 for day in days),
            'Choose at least one working day.')
    try:
        times = [datetime.strptime(data[k], '%H:%M').strftime('%H:%M') for k in ('from', 'until')]
    except (ValueError, TypeError):
        raise Problem('Use 24-hour working times, for example 09:00 and 17:30.') from None
    require(times[0] < times[1], 'Working hours must end after they start.')
    return {'days': sorted(set(days)), 'from': times[0], 'until': times[1]}


def windows(state, now):
    zone = ZoneInfo(state['zone'])
    settings = state['hours']
    today = datetime.fromtimestamp(now, zone).date()
    for offset in range(7):
        day = today + timedelta(days=offset)
        if day.isoweekday() in settings['days']:
            yield tuple(stamp(f'{day} {settings[k]}', zone) for k in ('from', 'until'))


def validate(tasks):
    """Check prerequisite order, dependency cycles and overlapping open work."""
    finished = set()
    slots = []
    for task in tasks.values():
        for dep in task['deps']:
            require(dep in tasks, 'This is a prerequisite. Remove it from dependent tasks before deleting.')
            before = tasks[dep]
            if not before['done']:
                require(not task['done'], 'Complete prerequisites first, or reopen dependent tasks first.')
                if task['start']:
                    require(before['start'] and interval(before)[1] <= task['start'],
                            f'Schedule “{task["title"]}” after “{before["title"]}”.')
        if task['start'] and not task['done']:
            slots.append((*interval(task), task['title']))
    while len(finished) < len(tasks):
        ready = {k for k, t in tasks.items() if k not in finished and finished.issuperset(t['deps'])}
        require(ready, 'Dependencies cannot form a cycle.')
        finished.update(ready)
    slots.sort()
    for previous, current in zip(slots, slots[1:]):
        require(previous[1] <= current[0], f'“{previous[2]}” overlaps “{current[2]}”. Choose another time.')


def set_reminder(task, when, now):
    require(not when or when > now, 'Choose a future reminder time or clear the reminder.')
    task['reminder'] = when
    task['occurrence'] = uuid4().hex if when else None


def edit(state, fields, now):
    tasks = state['tasks']
    key = fields.get('id') or uuid4().hex
    require(not fields.get('id') or key in tasks, 'This task no longer exists.')
    old = tasks.get(key, {})
    title, project = fields['title'].strip(), fields.get('project', '').strip()
    require(1 <= len(title) <= 160, 'Enter a title of 1–160 characters.')
    require(len(project) <= 80, 'Project names must be at most 80 characters.')
    priority = fields.get('priority', 'Normal')
    require(priority in ('Low', 'Normal', 'High'), 'Select a valid priority.')
    deps = fields.get('deps', [])
    require(isinstance(deps, list) and all(d in tasks and d != key for d in deps), 'Select valid prerequisites.')
    zone = ZoneInfo(state['zone'])
    start, due = (stamp(fields.get(k), zone) for k in ('start', 'due'))
    old_alarm = old.get('reminder')
    reminder = old_alarm if fields.get('reminder') == display(old_alarm, zone) else stamp(fields.get('reminder'), zone)
    minutes = fields.get('minutes')
    require((minutes is None and not start) or (type(minutes) is int and 1 <= minutes <= 1440),
            'Provide 1–1440 minutes for scheduled work.')
    task = dict(id=key, title=title, project=project, priority=priority, deps=sorted(set(deps)),
                done=old.get('done', False), minutes=minutes, start=start, due=due,
                reminder=old.get('reminder'), occurrence=old.get('occurrence'),
                pinned=bool(start and fields.get('pinned')))
    require(not task['done'] or not reminder, 'Reopen this task before setting reminders.')
    if reminder != old_alarm:
        set_reminder(task, reminder, now)
    require(not late(task) or fields.get('allowLate') is True, 'Confirm the late finish or choose an earlier time.')
    tasks[key] = task
    return key


def view(state):
    zone = ZoneInfo(state['zone'])
    rows = []
    for task in state['tasks'].values():
        fields = {k: display(task[k], zone) for k in ('start', 'due', 'reminder')}
        rows.append({**task, **fields, 'alarm': task['reminder'], 'late': late(task),
                     'end': display(interval(task)[1], zone) if task['start'] else ''})
    return {'tasks': rows, 'hours': state['hours'], 'zone': state['zone'], 'revision': state['revision']}
