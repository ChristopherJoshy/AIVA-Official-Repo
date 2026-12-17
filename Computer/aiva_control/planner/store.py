import json
import sqlite3
from pathlib import Path

import win32crypt
from tzlocal import get_localzone_name

from .models import Problem, edit, hours, require, set_reminder, validate, view
from .scheduler import place


def private_path(settings):
    base = settings.data_dir
    folder = base / '.planner'
    path = folder / 'planner.sqlite3'
    require(folder.resolve() == folder and path.resolve() == path, 'Choose a local, unlinked planner folder.')
    prefs = base / 'windows.json'
    roots = json.loads(prefs.read_text('utf8')).get('roots', []) if prefs.exists() else settings.allowed_roots
    require(not any(Path(root).resolve().is_relative_to(folder) for root in roots),
            'Remove the private planner folder from Settings before using My Workflow.')
    return path


def update(state, op, data, now, proposal):
    tasks = state['tasks']
    if op == 'save':
        return edit(state, data['task'], now)
    if op == 'hours':
        state['hours'] = hours(data)
        return None
    if op == 'apply':
        require(proposal and proposal['id'] == data['proposal'] and proposal['revision'] == state['revision']
                and now < proposal['expires'], 'This proposal expired. Generate another schedule.')
        require(not any(row['late'] for row in proposal['changes']) or data.get('allowLate') is True,
                'Confirm the late finish before applying.')
        place(state, proposal['slots'], proposal['strict'], now, data.get('shift') is True)
        return None
    key = data['id']
    require(key in tasks, 'This task no longer exists.')
    task = tasks[key]
    if op == 'delete':
        del tasks[key]
        return None
    if op in ('complete', 'reopen'):
        task['done'] = op == 'complete'
        if task['done']:
            set_reminder(task, None, now)
    elif op in ('dismiss', 'snooze'):
        require(task['occurrence'] and task['occurrence'] == data['occurrence'], 'This reminder has changed.')
        set_reminder(task, int(now) + 600 if op == 'snooze' else None, now)
    else:
        raise Problem('Unsupported planner action.')
    return key


class Store:
    def __init__(self, path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(path, timeout=2)
        self.db.execute('PRAGMA foreign_keys=ON')
        with self.db:
            self.db.execute('BEGIN IMMEDIATE')
            version = self.db.execute('PRAGMA user_version').fetchone()[0]
            require(version in (0, 1), 'A newer version of AIVA is required for this planner.')
            if version == 0:
                self.db.execute('CREATE TABLE planner (id INTEGER PRIMARY KEY CHECK(id=1), payload BLOB NOT NULL)')
                self.db.execute('PRAGMA user_version=1')
                self.write({'zone': get_localzone_name(), 'revision': 0, 'tasks': {}, 'receipts': {},
                            'hours': {'days': [1, 2, 3, 4, 5], 'from': '09:00', 'until': '17:00'}})

    def read(self):
        encrypted = self.db.execute('SELECT payload FROM planner WHERE id=1').fetchone()[0]
        try:
            return json.loads(win32crypt.CryptUnprotectData(encrypted, None, None, None, 1)[1])
        except Exception:
            raise Problem('Cannot unlock this planner. Use the original Windows account or restore a backup.') from None

    def write(self, state):
        raw = json.dumps(state, ensure_ascii=False).encode('utf8')
        require(len(raw) < 2_000_000, 'Planner is full. Remove old completed tasks first.')
        encrypted = win32crypt.CryptProtectData(raw, 'AIVA Planner', None, None, None, 1)
        self.db.execute('INSERT OR REPLACE INTO planner VALUES (1, ?)', (encrypted,))

    def change(self, request, now, proposal=None):
        with self.db:
            self.db.execute('BEGIN IMMEDIATE')
            state = self.read()
            token = request['request']
            receipts = state['receipts']
            if token in receipts:
                return {**view(state), 'selected': receipts[token]}
            require(request['revision'] == state['revision'], 'Your plan changed. Refresh before trying again.')
            selected = update(state, request['op'], request['data'], now, proposal)
            validate(state['tasks'])
            state['revision'] += 1
            receipts[token] = selected
            if len(receipts) > 64:
                del receipts[next(iter(receipts))]
            result = view(state)
            self.write(state)
        return {**result, 'selected': selected}
