import 'package:material_ui/material_ui.dart';

import '../agent.dart';
import '../graphite.dart';
import 'client.dart';
import 'editor.dart';

class Schedule extends StatefulWidget {
  final Planner planner;
  final ValueChanged<Json> open;
  final String search;
  final VoidCallback top;
  const Schedule({
    super.key,
    required this.planner,
    required this.open,
    required this.search,
    required this.top,
  });
  @override
  State<Schedule> createState() => _ScheduleState();
}

class _ScheduleState extends State<Schedule> {
  Planner get p => widget.planner;
  final selected = <String>{};
  late final days = Set<int>.from(p.hours['days']);
  late final from = TextEditingController(text: p.hours['from']);
  late final until = TextEditingController(text: p.hours['until']);
  int offset = 0;
  bool strict = false, shift = false, accept = false;
  Json? proposal;
  static const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  @override
  void dispose() {
    from.dispose();
    until.dispose();
    super.dispose();
  }

  Future<void> suggest() async {
    final result = await p.perform('propose', {
      'keys': selected.toList(),
      'strict': strict,
    });
    if (!mounted) return;
    setState(() {
      proposal = result;
      accept = false;
      shift = false;
    });
    widget.top();
  }

  Future<void> apply() async {
    final result = await p.perform('apply', {
      'proposal': proposal!['id'],
      'shift': shift,
      'allowLate': accept,
    });
    if (!mounted) return;
    if (result != null) {
      setState(() {
        proposal = null;
        selected.clear();
      });
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Schedule saved.')));
    }
    widget.top();
  }

  List<Widget> _reviewChange(Json change) {
    final task = p.task(change['id']);
    final start = task?['start'];
    return [
      const Divider(),
      gap,
      Text(task?['title'] ?? 'Task unavailable', style: itemTitle),
      const SizedBox(height: 8),
      property(
        'Current start',
        start == '' ? 'Not scheduled' : start ?? '—',
        bright: false,
      ),
      property(
        'Proposed',
        '${change['start']} – ${change['end'].substring(11)}',
      ),
      if (change['late'] > 0)
        property('After deadline', '${change['late']} min'),
      if (change['shifted'] != '')
        property(
          'Reminder',
          shift ? change['shifted'] : task?['reminder'] ?? '—',
        ),
      gap,
    ];
  }

  Widget review() {
    final changes = List<Json>.from(proposal!['changes']);
    final late = changes.any((c) => c['late'] > 0);
    final stale =
        proposal!['revision'] != p.revision ||
        proposal!['expires'] * 1000 <= p.now.millisecondsSinceEpoch;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        subheading(Icons.event_available_outlined, 'Suggested schedule'),
        const SizedBox(height: 8),
        Text(
          stale
              ? 'Your plan changed or the proposal expired. Generate a new suggestion.'
              : 'Within working hours · Dependencies checked · No overlaps',
          style: stale ? whiteText : null,
        ),
        space,
        for (final change in changes) ..._reviewChange(change),
        if (changes.any((c) => c['shifted'] != ''))
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            value: shift,
            onChanged: (v) => setState(() => shift = v!),
            title: const Text('Shift reminders with moved work'),
          ),
        if (late)
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            value: accept,
            onChanged: (v) => setState(() => accept = v!),
            title: const Text('Accept finishes after deadlines'),
          ),
        gap,
        Wrap(
          spacing: 12,
          runSpacing: 8,
          children: [
            TextButton(
              onPressed: p.loading
                  ? null
                  : () => setState(() => proposal = null),
              child: const Text('Keep current'),
            ),
            FilledButton(
              onPressed: stale || p.loading || (late && !accept) ? null : apply,
              child: const Text('Apply schedule'),
            ),
          ],
        ),
      ],
    );
  }

  Widget weekPicker(List<DateTime> week) => LayoutBuilder(
    builder: (context, box) {
      final dayWidth = MediaQuery.textScalerOf(context).scale(12) * 3.5;
      final columns = box.maxWidth >= 7 * dayWidth + 48 ? 7 : 4;
      final width = ((box.maxWidth - (columns - 1) * 8) / columns)
          .floorToDouble();
      return Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (int i = 0; i < week.length; i++)
            SizedBox(
              width: width,
              child: ChoiceChip(
                padding: const EdgeInsets.symmetric(vertical: 8),
                labelPadding: EdgeInsets.zero,
                shape: const RoundedRectangleBorder(
                  borderRadius: BorderRadius.all(Radius.circular(10)),
                ),
                backgroundColor: surface,
                selectedColor: ink,
                showCheckmark: false,
                label: SizedBox(
                  width: width,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        names[week[i].weekday - 1],
                        style: TextStyle(
                          fontSize: 12,
                          color: i == offset ? chrome : muted,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        '${week[i].day}',
                        style: heading.copyWith(
                          fontSize: 20,
                          color: i == offset ? chrome : ink,
                        ),
                      ),
                    ],
                  ),
                ),
                selected: i == offset,
                onSelected: (_) => setState(() => offset = i),
              ),
            ),
        ],
      );
    },
  );

  Widget hoursFields() => LayoutBuilder(
    builder: (context, box) {
      final stacked =
          box.maxWidth < MediaQuery.textScalerOf(context).scale(15) * 22;
      final width = stacked ? box.maxWidth : (box.maxWidth - 12) / 2;
      return Wrap(
        spacing: 12,
        runSpacing: 12,
        children: [
          SizedBox(
            width: width,
            child: TextField(
              controller: from,
              decoration: const InputDecoration(labelText: 'From (HH:MM)'),
            ),
          ),
          SizedBox(
            width: width,
            child: TextField(
              controller: until,
              decoration: const InputDecoration(labelText: 'Until (HH:MM)'),
            ),
          ),
        ],
      );
    },
  );

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final week = [
        for (int i = 0; i < 7; i++)
          DateTime(p.now.year, p.now.month, p.now.day + i),
      ];
      final date = dayKey(week[offset]);
      final tasks = p.tasks
          .where(
            (t) => '${t['title']} ${t['project']}'.toLowerCase().contains(
              widget.search,
            ),
          )
          .toList();
      final appointments =
          tasks
              .where(
                (t) =>
                    t['start'] != '' &&
                    t['start'].substring(0, 10).compareTo(date) <= 0 &&
                    (t['end'] as String).compareTo('$date 00:00') > 0,
              )
              .toList()
            ..sort((a, b) => a['start'].compareTo(b['start']));
      final available = tasks.where((t) => !t['done'] && !t['pinned']);
      final calendar = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          subheading(Icons.calendar_month_outlined, 'Next seven days'),
          gap,
          weekPicker(week),
          space,
          Text(
            MaterialLocalizations.of(context).formatFullDate(week[offset]),
            style: itemTitle,
          ),
          const SizedBox(height: 12),
          if (appointments.isEmpty)
            const Text('No work scheduled for this day.'),
          for (final t in appointments) ...[
            SelectRow(
              selected: false,
              subdued: t['done'],
              onTap: () => widget.open(t),
              leading: Icon(
                t['done']
                    ? Icons.check_circle_outline
                    : t['pinned']
                    ? Icons.push_pin_outlined
                    : Icons.schedule,
                size: 20,
                color: t['done'] ? muted : ink,
              ),
              title: t['title'],
              subtitle:
                  '${t['start'].substring(11)} – ${t['end'].substring(11)}${t['pinned'] ? ' · Pinned' : ''}${t['late'] > 0 ? ' · Late' : ''}',
            ),
            const SizedBox(height: 8),
          ],
          gap,
          const Divider(),
          ExpansionTile(
            tilePadding: EdgeInsets.zero,
            title: const Text('Working hours', style: itemTitle),
            subtitle: Text(
              '${p.hours['from']} – ${p.hours['until']}  ·  ${p.zone}',
              style: caption,
            ),
            children: [
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (int d = 1; d <= 7; d++)
                    FilterChip(
                      label: Text(names[d - 1]),
                      selected: days.contains(d),
                      shape: const RoundedRectangleBorder(
                        borderRadius: BorderRadius.all(Radius.circular(10)),
                      ),
                      selectedColor: ink,
                      checkmarkColor: chrome,
                      labelStyle: TextStyle(
                        color: days.contains(d) ? chrome : ink,
                      ),
                      onSelected: (yes) => setState(() {
                        if (yes) {
                          days.add(d);
                        } else {
                          days.remove(d);
                        }
                      }),
                    ),
                ],
              ),
              gap,
              hoursFields(),
              gap,
              OutlinedButton(
                onPressed: p.loading
                    ? null
                    : () async {
                        final result = await p.perform('hours', {
                          'days': days.toList(),
                          'from': from.text,
                          'until': until.text,
                        });
                        if (!mounted) return;
                        if (result != null)
                          ScaffoldMessenger.of(this.context).showSnackBar(
                            const SnackBar(
                              content: Text('Working hours saved.'),
                            ),
                          );
                        else
                          widget.top();
                      },
                child: const Text('Save hours'),
              ),
              gap,
            ],
          ),
        ],
      );
      final planning = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          subheading(Icons.auto_awesome_outlined, 'Plan work'),
          const SizedBox(height: 12),
          const Text(
            'Choose open tasks. Pinned and unselected time slots stay fixed. Review the proposal before saving.',
          ),
          gap,
          if (available.isEmpty) const Text('No matching unpinned tasks.'),
          for (final t in available)
            CheckboxListTile(
              contentPadding: const EdgeInsets.symmetric(
                horizontal: 8,
                vertical: 4,
              ),
              shape: const RoundedRectangleBorder(
                borderRadius: BorderRadius.all(Radius.circular(10)),
              ),
              tileColor: selected.contains(t['id']) ? raised : null,
              controlAffinity: ListTileControlAffinity.leading,
              value: selected.contains(t['id']),
              onChanged: p.loading
                  ? null
                  : (v) => setState(() {
                      if (v!) {
                        selected.add(t['id']);
                      } else {
                        selected.remove(t['id']);
                      }
                    }),
              title: Text(t['title'], style: itemTitle),
              subtitle: Text(
                '${t['minutes'] == null ? 'Needs duration' : '${t['minutes']} min'} · ${t['start'] == '' ? 'Unscheduled' : t['start']}',
                style: caption,
              ),
              secondary: IconButton(
                tooltip: 'Open task',
                icon: const Icon(Icons.chevron_right),
                onPressed: () => widget.open(t),
              ),
            ),
          gap,
          const Divider(),
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            value: strict,
            onChanged: (v) => setState(() => strict = v!),
            title: const Text('Only on-time finishes'),
          ),
          gap,
          Wrap(
            spacing: 12,
            runSpacing: 8,
            children: [
              FilledButton(
                onPressed: selected.isEmpty || p.loading ? null : suggest,
                child: Text('Suggest schedule (${selected.length})'),
              ),
              if (selected.isNotEmpty)
                TextButton(
                  onPressed: () => setState(selected.clear),
                  child: const Text('Clear'),
                ),
            ],
          ),
        ],
      );
      if (proposal != null) {
        return Align(
          alignment: Alignment.topLeft,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 680),
            child: review(),
          ),
        );
      }
      return widePane(context, box)
          ? TwoPanes(
              wide: true,
              showDetail: true,
              back: () {},
              list: calendar,
              detail: planning,
              ratio: .5,
            )
          : Column(children: [calendar, const Divider(), space, planning]);
    },
  );
}
