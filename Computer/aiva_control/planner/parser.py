import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from .models import Problem, require, stamp

_WEEKDAYS = r'monday|tuesday|wednesday|thursday|friday|saturday|sunday'


def parse(text, state, now):
    require(0 < len(text.strip()) <= 800, 'Describe a task in up to 800 characters.')
    zone = ZoneInfo(state['zone'])
    today = datetime.fromtimestamp(now, zone).date()
    warnings = []
    draft = {}

    def take(pattern, field):
        nonlocal text
        matches = list(re.finditer(pattern, text, re.I))
        if len(matches) > 1:
            warnings.append(f'Choose one {field}.')
        elif matches:
            match = matches[0]
            text = text[:match.start()] + ' ' + text[match.end():]
            return match

    dates = r'\b(today|tomorrow|\d{4}-\d\d-\d\d)\b'
    ambiguous_date = len(re.findall(dates, text, re.I)) > 1 or bool(re.search(
        rf'\b(?:{_WEEKDAYS}|next week)\b', text, re.I))
    day = take(dates, 'date')
    target = today
    if day:
        word = day[1].lower()
        try:
            if word == 'tomorrow':
                target = today + timedelta(days=1)
            elif word != 'today':
                target = date.fromisoformat(word)
        except ValueError:
            ambiguous_date = True
            warnings.append('Check the calendar date.')
    priority = take(r'\b(low|normal|high)[ -]priority\b', 'priority')
    if priority:
        draft['priority'] = priority[1].title()
    duration = take(r'(?<![\d.\-])\b(?:for\s+)?(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b', 'duration')
    if duration:
        minutes = float(duration[1]) * (60 if duration[2].lower().startswith('h') else 1)
        if minutes.is_integer() and 1 <= minutes <= 1440:
            draft['minutes'] = int(minutes)
        else:
            warnings.append('Enter 1–1440 whole minutes.')
    for field, prefix in [('reminder', r'remind me(?: at)?|reminder(?: at)?'), ('due', 'by|due at|due'), ('start', 'at')]:
        match = take(rf'\b(?:{prefix})\s+(\d{{1,2}})(?::(\d\d))?(?:\s*([ap]m))?\b', field)
        if not match or ambiguous_date:
            continue
        hour = int(match[1])
        if match[3] and 1 <= hour <= 12:
            hour = hour % 12 + (12 if match[3].lower() == 'pm' else 0)
        elif match[3] or (not match[2] and 1 <= hour <= 12):
            warnings.append(f'Confirm the {field} time with AM or PM.')
            continue
        value = f'{target} {hour:02}:{match[2] or "00"}'
        try:
            stamp(value, zone)
            draft[field] = value
        except Problem as exc:
            warnings.append(str(exc))
    if ambiguous_date:
        warnings.append('Set the intended dates and times manually.')
    elif day and not any(k in draft for k in ('due', 'start')):
        warnings.append(f'Choose a start or deadline for {target}.')
    if 'start' in draft and 'minutes' not in draft:
        warnings.append('Enter a duration for the work slot.')
    if re.search(rf'\b(?:{_WEEKDAYS}|by|at|after|depends on|remind me)\b', text, re.I):
        warnings.append('Check the remaining words for times or prerequisites.')
    draft['title'] = re.sub(r'\s+', ' ', text).strip(' ,.;')
    return {'draft': draft, 'warnings': warnings}
