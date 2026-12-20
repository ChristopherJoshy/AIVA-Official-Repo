from copy import deepcopy
from datetime import datetime
from itertools import product
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest

pytest.importorskip('scipy')
pytest.importorskip('win32crypt')
pytest.importorskip('tzlocal')

from aiva_control.planner.models import Problem, edit, interval, stamp, validate
from aiva_control.planner.parser import parse
from aiva_control.planner.scheduler import place, propose, solve
from aiva_control.planner.store import Store

ZONE = ZoneInfo('Asia/Kolkata')
NOW = datetime(2026, 12, 17, 8, 0, tzinfo=ZONE).timestamp()
DAY = '2026-12-17 '


@pytest.fixture
def state():
    return {'tasks': {}, 'zone': ZONE.key, 'revision': 0, 'hours': {'days': [4], 'from': '09:00', 'until': '11:00'}}


def test_capture_review_ambiguity_and_local_time(state):
    result = parse('Prepare review slides tomorrow by 5 pm, 90 min, high priority, remind me at 1:45 pm.', state, NOW)
    assert result == {'draft': {'title': 'Prepare review slides', 'minutes': 90, 'due': '2026-12-18 17:00',
                                'priority': 'High', 'reminder': '2026-12-18 13:45'}, 'warnings': []}
    assert not state['tasks']
    assert parse('Meet Friday at five', state, NOW)['warnings']
    assert parse('Read by 5', state, NOW)['warnings']
    for wrong in ['Friday', '2026-11-31', 'today or tomorrow']:
        parsed = parse(f'Read {wrong} by 5 pm', state, NOW)
        assert parsed['warnings'] and 'due' not in parsed['draft']
    for value in ('2026-03-08 02:15', '2026-11-01 01:15', '2026-11-31 04:00'):
        with pytest.raises(Problem):
            stamp(value, ZoneInfo('America/New_York'))


def test_priority_and_precedence_with_fixed_work_and_hard_deadline(state):
    low, high = [edit(state, dict(title=name, minutes=60, due=DAY+'10:00', priority=name), NOW) for name in ('Low','High')]
    keys = [low, high]
    assert propose(state, keys, False, NOW)['changes'][0]['id'] == high
    assert not any(t['start'] for t in state['tasks'].values())
    state['tasks'][high]['deps'] = [low]
    changes = propose(state, keys, False, NOW)['changes']
    assert [(item['id'], item['late']) for item in changes] == [(low, 0), (high, 60)]
    with pytest.raises(Problem):
        solve(state, keys, True, NOW)
    edit(state, dict(title='Fixed', minutes=15, start=DAY+'09:30'), NOW)
    with pytest.raises(Problem):
        solve(state, keys, False, NOW)
    edit(state, dict(title='Fixed 2', minutes=15, start=DAY+'10:15'), NOW)
    with pytest.raises(Problem, match='No available slot'):
        solve(state, [low], False, NOW)


def test_unscheduled_priority_breaks_ties_without_moving_pins(state):
    edit(state, dict(title='Pinned', start=DAY+'09:00', minutes=15, pinned=True), NOW)
    keys = [edit(state, dict(title=level, minutes=30, priority=level), NOW) for level in ('Normal','High','Low')]
    proposal = propose(state, keys, False, NOW)
    assert [item['id'] for item in proposal['changes']] == [keys[1], keys[0], keys[2]]
    assert proposal['changes'][0]['start'] == DAY+'09:15'


@pytest.mark.parametrize('durations', [(30, 45), (16, 29), (45, 60), (60, 45)])
def test_solver_matches_exhaustive_weighted_lateness(state, durations):
    low, high = [edit(state, dict(title=name, minutes=minutes, priority=name, due=DAY+'09:30'), NOW)
                 for name, minutes in zip(('Low','High'), durations)]
    def cost(a, b):
        return max(0, a+durations[0]-30) + 4*max(0, b+durations[1]-30)
    best = min(cost(a, b) for a, b in product(range(0,120,15), repeat=2)
               if max(a+durations[0], b+durations[1]) <= 120 and (a+durations[0]<=b or b+durations[1]<=a))
    slots = solve(state, [low,high], False, NOW)
    assert cost(*[(slots[key]-NOW-3600)//60 for key in (low,high)]) == best
    with pytest.raises(Problem):
        place(deepcopy(state), {low:slots[low], high:slots[low]}, False, NOW)
    with pytest.raises(Problem):
        place(deepcopy(state), slots, False, min(slots.values())+1)


def test_fixed_intervals_and_cycle(state):
    a, b = [edit(state, dict(title='Duplicate', minutes=n), NOW) for n in (30,45)]
    edit(state, dict(title='Appointment', start=DAY+'09:30', minutes=45), NOW)
    first = solve(state, [a, b], False, NOW)
    place(state, first, False, NOW)
    assert interval(state['tasks'][a])[1] == NOW + 5400
    assert first[b] == NOW + 8100
    for key, dep in [(a,b), (b,a)]:
        state['tasks'][key].update(start=None, deps=[dep])
    with pytest.raises(Problem, match='cycle'):
        validate(state['tasks'])


def test_encrypted_store_replay_conflict_and_atomic_reminders(tmp_path):
    path = tmp_path/'test.sqlite3'
    store = Store(path)
    state = store.read()
    state['zone'] = ZONE.key
    with store.db:
        store.write(state)
    def change(op, revision, **data):
        return store.change(dict(op=op, request=uuid4().hex, revision=revision, data=data), NOW)
    req = dict(op='save', request='unique', revision=0, data={'task':dict(title='Private notes', reminder=DAY+'10:00')})
    first = store.change(req, NOW)
    assert store.change(req, NOW) == first
    key = first['selected']
    occurrence = first['tasks'][0]['occurrence']
    with pytest.raises(Problem):
        change('delete', 0, id=key)
    updated = change('snooze', 1, id=key, occurrence=occurrence)
    assert updated['tasks'][0]['alarm'] == NOW + 600
    assert updated['tasks'][0]['occurrence'] != occurrence
    with pytest.raises(Problem):
        change('dismiss', 2, id=key, occurrence=occurrence)
    dep = change('save', 2, task=dict(title='Second', deps=[key]))['selected']
    with pytest.raises(Problem):
        change('complete', 3, id=dep)
    with pytest.raises(Problem):
        change('delete', 3, id=key)
    change('complete', 3, id=key)
    store.db.close()
    assert b'Private notes' not in path.read_bytes()
    store = Store(path)
    assert not store.read()['tasks'][key]['reminder']
    assert change('reopen', 4, id=key)['tasks'][0]['alarm'] is None
    store.db.close()
