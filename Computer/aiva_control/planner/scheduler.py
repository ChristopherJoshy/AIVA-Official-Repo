import math
from copy import deepcopy
from datetime import datetime
from uuid import uuid4
from zoneinfo import ZoneInfo

from .models import display, interval, late, require, set_reminder, validate, windows

_GRID_MINUTES = 15
_GRID_SECONDS = _GRID_MINUTES * 60
_PROPOSAL_LIFETIME_SECONDS = 300


def candidates(state, keys, strict, now):
    tasks = state['tasks']
    require(0 < len(keys) <= 20 and len(set(keys)) == len(keys), 'Select 1–20 different tasks.')
    require(all(k in tasks and not tasks[k]['done'] and not tasks[k]['pinned'] for k in keys),
            'Select open, unpinned tasks only.')
    fixed = [t for k, t in tasks.items() if k not in keys and not t['done']]
    occupied = [interval(t) for t in fixed if t['start']]
    zone = ZoneInfo(state['zone'])
    ranges = list(windows(state, now))
    for key in sorted(keys):
        task = tasks[key]
        require(task['minutes'], f'Enter a duration for “{task["title"]}”.')
        earliest, latest = math.ceil(now), math.inf
        for dep in task['deps']:
            before = tasks[dep]
            if not before['done'] and dep not in keys:
                require(before['start'], f'Include or schedule “{before["title"]}” first.')
                earliest = max(earliest, interval(before)[1])
        for other in fixed:
            if key in other['deps'] and other['start']:
                latest = min(latest, other['start'])
        if strict and task['due']:
            latest = min(latest, task['due'])
        options = []
        for left, right in ranges:
            for start in range(left, right, 60):
                if start < earliest or (start // 60) % _GRID_MINUTES:
                    continue
                finish = start + task['minutes'] * 60
                if finish > min(right, latest):
                    break
                wall = datetime.fromtimestamp(start, zone)
                if wall.replace(fold=0).utcoffset() != wall.replace(fold=1).utcoffset():
                    continue
                if all(start >= busy_end or finish <= busy_start for busy_start, busy_end in occupied):
                    options.append(start)
        require(options, f'No available slot for “{task["title"]}” in the next seven days. Check hours, dependencies and deadlines.')
        yield key, options


def solve(state, keys, strict, now):
    """Use one binary column per candidate start, with exactly one start per task."""
    options = dict(candidates(state, keys, strict, now))
    from scipy.optimize import Bounds, LinearConstraint, milp
    from scipy.sparse import coo_matrix

    tasks = state['tasks']
    columns = {}
    busy = {}
    weights = {'Low': 1, 'Normal': 2, 'High': 4}
    costs, rows, cols, values, lower, upper = [], [], [], [], [], []

    def constraint(items, low, high):
        for index, value in items:
            rows.append(len(lower))
            cols.append(index)
            values.append(value)
        lower.append(low)
        upper.append(high)

    order = sorted(options, key=lambda key: (-weights[tasks[key]['priority']], key))
    for rank, key in enumerate(order):
        starts = options[key]
        task = tasks[key]
        columns[key] = {}
        for start in starts:
            column = len(costs)
            columns[key][column] = start
            for tick in range(start, start + 60 * task['minutes'], _GRID_SECONDS):
                busy.setdefault(tick, []).append((column, 1))
            penalty = weights[task['priority']] * late({**task, 'start': start})
            moved = int(bool(task['start'] and task['start'] != start))
            earlier = (start - now) / (8 * 86400) * (1 - rank / 40) / (len(keys) + 1)
            costs.append(penalty * (len(keys) + 1) + moved + earlier)
        constraint(((column, 1) for column in columns[key]), 1, 1)
    for items in busy.values():
        constraint(items, 0, 1)
    for key in options:
        for dep in tasks[key]['deps']:
            if dep in options:
                terms = [(column, (start - now) / 60) for column, start in columns[key].items()]
                terms.extend((column, (now - start) / 60) for column, start in columns[dep].items())
                constraint(terms, tasks[dep]['minutes'], math.inf)
    matrix = coo_matrix((values, (rows, cols)), shape=(len(lower), len(costs))).tocsc()
    result = milp(costs, integrality=1, bounds=Bounds(0, 1), constraints=LinearConstraint(matrix, lower, upper),
                  options={'time_limit': 2.0, 'mip_rel_gap': 0.0})
    require(result.status != 2, 'These tasks cannot all fit together. Change working hours or select fewer tasks.')
    require(result.success, 'Planning took too long. Select fewer tasks or schedule manually.')
    return {
        key: next(start for column, start in choices.items() if result.x[column] > .5)
        for key, choices in columns.items()
    }


def place(state, slots, strict, now, shift=False):
    tasks = state['tasks']
    for key, starts in candidates(state, list(slots), strict, now):
        require(slots[key] in starts, 'A slot is no longer available. Generate a fresh proposal.')
    for key, start in slots.items():
        task = tasks[key]
        if shift and task['reminder'] and task['start'] and start != task['start']:
            set_reminder(task, task['reminder'] + start - task['start'], now)
        task['start'] = start
    validate(tasks)


def propose(state, keys, strict, now):
    slots = solve(state, keys, strict, now)
    require(set(keys) == set(slots), 'Incomplete schedule. Try again.')
    preview = deepcopy(state)
    place(preview, slots, strict, now)
    zone = ZoneInfo(state['zone'])
    changes = []
    for key, start in sorted(slots.items(), key=lambda x: x[1]):
        task = preview['tasks'][key]
        old = state['tasks'][key]['start']
        shifted = task['reminder'] + start - old if task['reminder'] and old and old != start else None
        changes.append({'id': key, 'start': display(start, zone), 'end': display(interval(task)[1], zone),
                        'shifted': display(shifted, zone), 'late': late(task)})
    return {'id': uuid4().hex, 'revision': state['revision'], 'slots': slots, 'strict': strict,
            'changes': changes, 'expires': now + _PROPOSAL_LIFETIME_SECONDS}
