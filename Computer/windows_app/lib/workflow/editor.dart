import 'package:material_ui/material_ui.dart';

import '../agent.dart';
import '../graphite.dart';
import 'client.dart';

String dayKey(DateTime value) => value.toIso8601String().substring(0, 10);
String clockKey(DateTime value) => value.toIso8601String().substring(11, 16);
String wall(DateTime value) => '${dayKey(value)} ${clockKey(value)}';

Future<bool> confirm(
  BuildContext context,
  String title,
  String body,
  String action, {
  String cancel = 'Cancel',
}) async =>
    await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title),
        content: Text(body),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text(cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(action),
          ),
        ],
      ),
    ) ??
    false;

class TaskEditor extends StatefulWidget {
  final Planner planner;
  final Json? original;
  final VoidCallback cancel;
  final ValueChanged<String> saved;
  const TaskEditor({
    super.key,
    required this.planner,
    required this.original,
    required this.cancel,
    required this.saved,
  });
  @override
  State<TaskEditor> createState() => _TaskEditorState();
}

class _TaskEditorState extends State<TaskEditor> {
  Planner get planner => widget.planner;
  Json get original => widget.original ?? {};
  late final fields = {
    for (final key in [
      'title',
      'project',
      'minutes',
      'start',
      'due',
      'reminder',
    ])
      key: TextEditingController(text: original[key]?.toString() ?? ''),
  };
  final capture = TextEditingController();
  late String priority = original['priority'] ?? 'Normal';
  late bool pinned = original['pinned'] == true;
  late final deps = Set<String>.from(original['deps'] ?? []);
  String? message;
  bool dirty = false;

  @override
  void dispose() {
    for (final field in fields.values) {
      field.dispose();
    }
    capture.dispose();
    super.dispose();
  }

  Future<void> readDraft() async {
    if (capture.text.trim().isEmpty) return;
    if (fields.values.any((f) => f.text.isNotEmpty) &&
        !await confirm(
          context,
          'Replace draft fields?',
          'Keep the project and dependencies. Replace the title, priority and times with the interpreted request.',
          'Replace',
        ))
      return;
    if (!mounted) return;
    final result = await planner.perform('parse', {'text': capture.text});
    if (!mounted || result == null) return;
    final draft = result['draft'] as Json;
    setState(() {
      for (final k in fields.keys.where((k) => k != 'project')) {
        fields[k]!.text = draft[k]?.toString() ?? '';
      }
      priority = draft['priority'] ?? 'Normal';
      pinned = false;
      dirty = true;
      message = [
        'Review the interpreted fields before saving.',
        ...result['warnings'],
      ].join(' ');
    });
  }

  Future<void> pick(String key) async {
    final value =
        DateTime.tryParse(fields[key]!.text) ??
        DateTime.now().add(const Duration(hours: 1));
    final date = await showDatePicker(
      context: context,
      initialDate: value.year < 1971 || value.year > 9998
          ? DateTime.now()
          : value,
      firstDate: DateTime(1971),
      lastDate: DateTime(9998, 12, 31),
    );
    if (!mounted || date == null) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(value),
      initialEntryMode: TimePickerEntryMode.input,
    );
    if (!mounted || time == null) return;
    setState(() {
      fields[key]!.text = wall(
        DateTime(date.year, date.month, date.day, time.hour, time.minute),
      );
      dirty = true;
    });
  }

  Future<void> save() async {
    final data = <String, dynamic>{
      for (final f in fields.entries) f.key: f.value.text.trim(),
      'id': original['id'],
      'priority': priority,
      'pinned': pinned,
      'deps': deps.toList(),
    };
    final duration = int.tryParse(data['minutes']);
    if (data['title'].isEmpty ||
        (data['minutes'].isNotEmpty && duration == null)) {
      setState(
        () =>
            message = 'Enter a task title and use whole minutes for duration.',
      );
      return;
    }
    data['minutes'] = duration;
    if (original['id'] != null) {
      final savedTask = planner.task(original['id']);
      if (savedTask?['occurrence'] != original['occurrence'] &&
          data['reminder'] == original['reminder']) {
        data['reminder'] = savedTask?['reminder'] ?? '';
      }
    }
    final before = DateTime.tryParse(original['start'] ?? ''),
        start = DateTime.tryParse(data['start']),
        due = DateTime.tryParse(data['due']),
        alarm = DateTime.tryParse(data['reminder']);
    if (start != null &&
        duration != null &&
        duration > 0 &&
        duration <= 1440 &&
        due != null &&
        start.add(Duration(minutes: duration)).isAfter(due)) {
      if (!await confirm(
        context,
        'Finish after the deadline?',
        'This work slot ends after the deadline. The deadline will stay the same.',
        'Save late',
      ))
        return;
      data['allowLate'] = true;
    }
    if (!mounted) return;
    if (before != null &&
        start != null &&
        start != before &&
        alarm != null &&
        original['reminder'] == data['reminder']) {
      final shifted = wall(alarm.add(start.difference(before)));
      if (await confirm(
        context,
        'Move the reminder too?',
        'Current: ${data['reminder']}\nShifted: $shifted',
        'Shift reminder',
        cancel: 'Keep current',
      ))
        data['reminder'] = shifted;
    }
    if (!mounted) return;
    final saved = await planner.perform('save', {'task': data});
    if (mounted && saved != null) widget.saved(saved['selected']);
  }

  Widget field(String key, String label, {int? limit, bool date = false}) =>
      Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: TextField(
          controller: fields[key],
          maxLength: limit,
          enabled: !planner.loading,
          keyboardType: key == 'minutes'
              ? TextInputType.number
              : TextInputType.text,
          onChanged: (_) => setState(() {
            dirty = true;
            message = null;
          }),
          decoration: InputDecoration(
            labelText: label,
            hintText: date ? 'YYYY-MM-DD HH:MM' : null,
            counterText: '',
            suffixIcon: !date
                ? null
                : Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (fields[key]!.text.isNotEmpty)
                        IconButton(
                          tooltip: 'Clear $label',
                          onPressed: () => setState(() {
                            fields[key]!.clear();
                            dirty = true;
                          }),
                          icon: const Icon(Icons.clear, size: 18),
                        ),
                      IconButton(
                        tooltip: 'Choose $label',
                        onPressed: () => pick(key),
                        icon: const Icon(
                          Icons.calendar_month_outlined,
                          size: 20,
                        ),
                      ),
                    ],
                  ),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final other = planner.tasks.where((t) => t['id'] != original['id']);
    final creating = widget.original == null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        subheading(
          creating ? Icons.add_task : Icons.edit_note,
          creating ? 'New task' : 'Edit task',
        ),
        gap,
        if (creating) ...[
          TextField(
            controller: capture,
            maxLines: 3,
            minLines: 2,
            maxLength: 800,
            onChanged: (_) => dirty = true,
            decoration: const InputDecoration(
              labelText: 'Describe a task (optional)',
              alignLabelWithHint: true,
              hintText:
                  'Prepare slides tomorrow by 5 pm, 90 min, high priority',
              counterText: '',
            ),
          ),
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton.icon(
              onPressed: planner.loading ? null : readDraft,
              icon: const Icon(Icons.auto_fix_high_outlined, size: 18),
              label: const Text('Fill from text'),
            ),
          ),
          const SizedBox(height: 8),
          const Divider(),
          gap,
        ],
        if (message != null) ...[
          panel(Text(message!, style: whiteText), padding: 12),
          gap,
        ],
        field('title', 'Task name', limit: 160),
        field('project', 'Project', limit: 80),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final value in ['Low', 'Normal', 'High'])
              ChoiceChip(
                label: Text(value),
                selected: priority == value,
                shape: const RoundedRectangleBorder(
                  borderRadius: BorderRadius.all(Radius.circular(10)),
                ),
                selectedColor: ink,
                checkmarkColor: chrome,
                labelStyle: TextStyle(
                  color: priority == value ? chrome : ink,
                  fontWeight: FontWeight.w600,
                ),
                onSelected: (_) => setState(() {
                  priority = value;
                  dirty = true;
                }),
              ),
          ],
        ),
        gap,
        const Divider(),
        gap,
        field('minutes', 'Duration (minutes)'),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Icon(Icons.schedule, size: 18, color: muted),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                'Local time · ${planner.zone}  ·  YYYY-MM-DD HH:MM',
                style: caption,
              ),
            ),
          ],
        ),
        gap,
        field('due', 'Deadline', date: true),
        field('start', 'Scheduled start', date: true),
        if (fields['start']!.text.isNotEmpty) ...[
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Pin this slot'),
            value: pinned,
            onChanged: (v) => setState(() {
              pinned = v!;
              dirty = true;
            }),
          ),
          const SizedBox(height: 8),
        ],
        if (original['done'] != true) ...[
          field('reminder', 'Reminder', date: true),
          if (fields['start']!.text.isNotEmpty)
            TextButton(
              onPressed: () {
                final start = DateTime.tryParse(fields['start']!.text);
                if (start != null)
                  setState(() {
                    fields['reminder']!.text = wall(
                      start.subtract(const Duration(minutes: 15)),
                    );
                    dirty = true;
                  });
              },
              child: const Text('Remind 15 minutes before start'),
            ),
        ],
        if (other.isNotEmpty)
          ExpansionTile(
            tilePadding: EdgeInsets.zero,
            title: Text('Depends on (${deps.length})', style: itemTitle),
            children: [
              for (final t in other)
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(t['title']),
                  subtitle: Text(
                    [
                      if (t['project'] != '') t['project'],
                      t['done'] ? 'Done' : 'Open',
                      (t['id'] as String).substring(0, 6),
                    ].join(' · '),
                    style: caption,
                  ),
                  value: deps.contains(t['id']),
                  onChanged: (v) => setState(() {
                    if (v!) {
                      deps.add(t['id']);
                    } else {
                      deps.remove(t['id']);
                    }
                    dirty = true;
                  }),
                ),
            ],
          ),
        if (message != null && fields['title']!.text.trim().isEmpty)
          Text('Enter a task name before saving.', style: whiteText),
        if (planner.error != null) ...[
          gap,
          Text(planner.error!, style: whiteText),
        ],
        gap,
        const Divider(),
        gap,
        Wrap(
          alignment: WrapAlignment.end,
          spacing: 12,
          runSpacing: 8,
          children: [
            TextButton(
              onPressed: planner.loading
                  ? null
                  : () async {
                      if (!dirty ||
                          await confirm(
                            context,
                            'Discard this draft?',
                            'Your saved tasks will stay as they are.',
                            'Discard',
                          )) {
                        if (mounted) widget.cancel();
                      }
                    },
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: planner.loading ? null : save,
              child: const Text('Save task'),
            ),
          ],
        ),
        space,
      ],
    );
  }
}
