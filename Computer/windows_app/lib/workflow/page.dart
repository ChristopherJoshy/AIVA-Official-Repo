import 'package:material_ui/material_ui.dart';

import '../agent.dart';
import '../graphite.dart';
import 'client.dart';
import 'editor.dart';
import 'schedule.dart';

enum ViewMode {
  today('Today'),
  tasks('Tasks'),
  schedule('Schedule'),
  reminders('Reminders');

  final String label;
  const ViewMode(this.label);
}

class WorkflowPage extends StatefulWidget {
  final Planner planner;
  final VoidCallback top;
  const WorkflowPage({super.key, required this.planner, required this.top});
  @override
  State<WorkflowPage> createState() => _WorkflowPageState();
}

class _WorkflowPageState extends State<WorkflowPage> {
  Planner get p => widget.planner;
  final search = TextEditingController();
  final editor = GlobalKey();
  ViewMode mode = ViewMode.today;
  String status = 'All tasks', priority = 'All priorities', order = 'Deadline';
  String? selected;
  bool editing = false, detail = false;
  Json? original;
  String get today => dayKey(p.now);
  String get query => search.text.trim().toLowerCase();

  @override
  void dispose() {
    search.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    openAlert();
  }

  @override
  void didUpdateWidget(WorkflowPage oldWidget) {
    super.didUpdateWidget(oldWidget);
    openAlert();
  }

  void openAlert() {
    if (p.openId != null && !editing) {
      showTask(p.openId!);
      p.openId = null;
    }
  }

  void showTask(String id) {
    editing = false;
    selected = id;
    detail = true;
    mode = ViewMode.tasks;
    search.clear();
    status = 'All tasks';
    priority = 'All priorities';
  }

  void edit(Json? task) {
    setState(() {
      editing = true;
      original = task;
      p.error = null;
    });
    widget.top();
  }

  void tab(ViewMode next) {
    setState(() {
      mode = next;
      detail = false;
      selected = null;
      search.clear();
      p.error = null;
    });
    widget.top();
  }

  bool isToday(Json t) =>
      t['due'].startsWith(today) ||
      (t['start'] != '' &&
          t['start'].substring(0, 10).compareTo(today) <= 0 &&
          t['end'].compareTo('$today 00:00') > 0);
  bool blocked(Json t) =>
      (t['deps'] as List).any((k) => p.task(k)?['done'] == false);
  bool overdue(Json t) =>
      !t['done'] && t['due'] != '' && t['due'].compareTo(wall(p.now)) < 0;
  String when(String value) {
    if (value.isEmpty) return 'Not set';
    final date = DateTime.parse(value);
    if (value.startsWith(today)) return 'Today at ${value.substring(11)}';
    return '${MaterialLocalizations.of(context).formatShortDate(date)} ${value.substring(11)}';
  }

  String _scheduledTime(Json task) {
    final start = task['start'] as String;
    if (start.isEmpty) return 'Not scheduled';
    final end = task['end'] as String;
    final startLabel = start.startsWith(today)
        ? start.substring(11)
        : when(start);
    final sameDay = end.substring(0, 10) == start.substring(0, 10);
    final endLabel = sameDay ? end.substring(11) : when(end);
    return '$startLabel – $endLabel';
  }

  Future<void> action(String op, Json task) async {
    if (op == 'delete' &&
        !await confirm(
          context,
          'Delete this task?',
          '“${task['title']}” and its reminder will be removed.',
          'Delete',
        ))
      return;
    if (!mounted) return;
    final result = await p.perform(op, {
      'id': task['id'],
      'occurrence': task['occurrence'],
    });
    if (!mounted) return;
    if (result == null) {
      widget.top();
      return;
    }
    setState(() {
      selected = result['selected'];
      if (selected == null) detail = false;
    });
  }

  List<Json> filtered() {
    final rows = p.tasks.where((t) {
      if (!'${t['title']} ${t['project']}'.toLowerCase().contains(query))
        return false;
      if (mode == ViewMode.today) return isToday(t) || overdue(t) || blocked(t);
      if (mode == ViewMode.reminders) return t['alarm'] != null;
      return (priority == 'All priorities' || t['priority'] == priority) &&
          (status == 'All tasks' || t['done'] == (status == 'Completed'));
    }).toList();
    int compare(Json a, Json b) {
      if (mode == ViewMode.reminders) return a['alarm'].compareTo(b['alarm']);
      if (mode == ViewMode.tasks && order == 'Priority') {
        const scores = ['High', 'Normal', 'Low'];
        final r = scores
            .indexOf(a['priority'])
            .compareTo(scores.indexOf(b['priority']));
        if (r != 0) return r;
      }
      if (mode == ViewMode.tasks && order == 'Name')
        return a['title'].toLowerCase().compareTo(b['title'].toLowerCase());
      final key = mode == ViewMode.today || order == 'Start' ? 'start' : 'due';
      String value(Json task) => task[key] == '' ? 'Z' : task[key];
      return value(a).compareTo(value(b));
    }

    rows.sort((a, b) {
      final diff = compare(a, b);
      return diff == 0 ? a['id'].compareTo(b['id']) : diff;
    });
    return rows;
  }

  Widget taskRow(Json t, Json? active, bool wide) {
    final alarm = mode == ViewMode.reminders;
    final done = t['done'] == true;
    final title = t['title'] as String;
    final info = <String>[
      if (alarm) ...[
        if (p.due(t)) 'Due',
        when(t['reminder']),
      ] else ...[
        if (done)
          'Completed'
        else if (overdue(t))
          'Overdue'
        else if (blocked(t))
          'Blocked'
        else if (t['priority'] != 'Normal')
          '${t['priority']} priority',
        if (t['due'] != '' && !done)
          'Due ${t['due'].startsWith(today) ? 'at ${t['due'].substring(11)}' : when(t['due'])}'
        else if (t['minutes'] != null)
          '${t['minutes']} min',
        if (mode == ViewMode.tasks && t['start'] != '') when(t['start']),
        if (t['project'] != '' && (mode != ViewMode.today || t['due'] == ''))
          t['project'],
      ],
    ];
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: SelectRow(
        selected: active == t,
        subdued: done,
        title: title,
        subtitle: info.isEmpty ? 'Unscheduled' : info.join('  ·  '),
        onTap: () {
          setState(() {
            selected = t['id'];
            detail = true;
          });
          if (!wide) widget.top();
        },
        leading: alarm
            ? const Icon(Icons.notifications_outlined)
            : Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (mode == ViewMode.today &&
                      MediaQuery.textScalerOf(context).scale(15) <= 20)
                    SizedBox(
                      width: 50,
                      child: Text(
                        t['start'] == '' ? '—' : t['start'].substring(11),
                      ),
                    ),
                  IconButton(
                    tooltip: done ? 'Reopen $title' : 'Complete $title',
                    onPressed: p.loading
                        ? null
                        : () => action(done ? 'reopen' : 'complete', t),
                    icon: Icon(
                      done ? Icons.check_circle : Icons.radio_button_unchecked,
                      size: 22,
                      color: done ? ink : muted,
                    ),
                  ),
                ],
              ),
      ),
    );
  }

  Widget filter(
    String value,
    List<String> values,
    ValueChanged<String> change,
  ) => PopupMenuButton<String>(
    initialValue: value,
    onSelected: (v) => setState(() {
      change(v);
      selected = null;
      detail = false;
    }),
    itemBuilder: (_) => [
      for (final item in values) PopupMenuItem(value: item, child: Text(item)),
    ],
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(value, style: whiteText),
          const Icon(Icons.expand_more, size: 18),
        ],
      ),
    ),
  );

  Widget taskList(List<Json> rows, Json? active, bool wide) {
    final completed = rows.where((t) => t['done']).length;
    final next = p.reminders.firstOrNull;
    final attention = rows.where((t) => overdue(t) || blocked(t)).toList();
    final reminders = mode == ViewMode.reminders;
    final due = rows.where(p.due).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (mode == ViewMode.today) ...[
          Row(
            children: [
              Expanded(child: subheading(Icons.schedule, 'Today’s plan')),
              Text('$completed completed'),
            ],
          ),
          gap,
          for (final t in rows.where((t) => !attention.contains(t)))
            taskRow(t, active, wide),
          if (attention.isNotEmpty) ...[
            gap,
            subheading(Icons.error_outline, 'Needs attention'),
            gap,
            for (final t in attention) taskRow(t, active, wide),
          ],
        ] else if (reminders) ...[
          const Text(
            'Reminders appear while AIVA is open. Missed reminders are shown next time.',
          ),
          space,
          if (due.isNotEmpty) ...[
            subheading(Icons.notifications_active_outlined, 'Due & missed'),
            gap,
            for (final t in due) taskRow(t, active, wide),
          ],
          if (due.length < rows.length) ...[
            subheading(Icons.notifications_none, 'Upcoming'),
            gap,
            for (final t in rows.where((t) => !p.due(t)))
              taskRow(t, active, wide),
          ],
        ] else ...[
          Wrap(
            spacing: 16,
            children: [
              filter(status, [
                'All tasks',
                'Open',
                'Completed',
              ], (v) => status = v),
              filter(priority, [
                'All priorities',
                'High',
                'Normal',
                'Low',
              ], (v) => priority = v),
              filter(order, [
                'Deadline',
                'Start',
                'Priority',
                'Name',
              ], (v) => order = v),
            ],
          ),
          gap,
          for (final t in rows) taskRow(t, active, wide),
        ],
        if (rows.isEmpty) ...[
          gap,
          Text(
            query != ''
                ? 'No matching tasks.'
                : reminders
                ? 'No reminders set. Edit a task to add one.'
                : mode == ViewMode.today
                ? 'Nothing scheduled or due today.'
                : p.tasks.isEmpty
                ? 'Create a task to get started.'
                : 'No tasks match these filters.',
          ),
          gap,
        ],
        if (mode == ViewMode.today && next != null) ...[
          gap,
          const Divider(),
          space,
          subheading(Icons.notifications_none, 'Next reminder'),
          const SizedBox(height: 6),
          Padding(
            padding: const EdgeInsets.only(left: 34),
            child: Text(
              '${next['reminder'].startsWith(today) ? next['reminder'].substring(11) : when(next['reminder'])}  ·  ${next['title']}',
            ),
          ),
        ],
      ],
    );
  }

  Widget taskDetail(Json? t) {
    if (t == null)
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          subheading(Icons.task_alt, 'Task details'),
          gap,
          Text(
            p.tasks.isEmpty
                ? 'Select New task to add work by typing a request or filling in the fields.'
                : 'Select a task to review its schedule, deadline and reminder.',
          ),
          if (mode != ViewMode.tasks)
            TextButton(
              onPressed: () => tab(ViewMode.tasks),
              child: const Text('View all tasks'),
            ),
        ],
      );
    final done = t['done'] == true;
    final reminder = mode == ViewMode.reminders;
    final deps = List<String>.from(t['deps']).map(p.task).whereType<Json>();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(t['title'], style: heading.copyWith(fontSize: 20)),
        const SizedBox(height: 7),
        Text(
          t['project'] != ''
              ? t['project']
              : done
              ? 'Completed'
              : blocked(t)
              ? 'Waiting for prerequisites'
              : 'Open task',
        ),
        space,
        const Divider(),
        gap,
        property('Priority', t['priority']),
        property(
          'Duration',
          t['minutes'] == null ? 'Not set' : '${t['minutes']} min',
        ),
        property(t['pinned'] ? 'Pinned' : 'Scheduled', _scheduledTime(t)),
        property('Deadline', when(t['due'])),
        property('Reminder', when(t['reminder'])),
        if (deps.isNotEmpty)
          property(
            'Depends on',
            deps
                .map((d) => '${d['title']} · ${d['done'] ? 'Done' : 'Open'}')
                .join('\n'),
          ),
        if (t['late'] > 0)
          Text('Scheduled finish is ${t['late']} minutes after the deadline.'),
        gap,
        const Divider(),
        space,
        Wrap(
          spacing: 12,
          runSpacing: 10,
          children: [
            OutlinedButton.icon(
              onPressed: p.loading ? null : () => edit(t),
              icon: const Icon(Icons.edit_outlined),
              label: const Text('Edit task'),
            ),
            if (!reminder)
              OutlinedButton.icon(
                onPressed: p.loading
                    ? null
                    : () => action(done ? 'reopen' : 'complete', t),
                icon: Icon(done ? Icons.undo : Icons.check),
                label: Text(done ? 'Reopen' : 'Mark complete'),
              ),
            if (reminder && p.due(t))
              OutlinedButton(
                onPressed: p.loading ? null : () => action('snooze', t),
                child: const Text('Snooze 10 min'),
              ),
            if (reminder)
              TextButton(
                onPressed: p.loading ? null : () => action('dismiss', t),
                child: Text(p.due(t) ? 'Dismiss' : 'Cancel reminder'),
              ),
            if (mode == ViewMode.tasks)
              TextButton.icon(
                onPressed: p.loading ? null : () => action('delete', t),
                icon: const Icon(Icons.delete_outline),
                label: const Text('Delete task'),
              ),
          ],
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final wide = widePane(context, box);
      final rows = filtered();
      final chosen = rows.where((t) => t['id'] == selected).firstOrNull;
      final active =
          chosen ??
          (wide
              ? (rows.where((t) => !t['done']).firstOrNull ?? rows.firstOrNull)
              : null);
      final count = p.tasks.where((t) => isToday(t) && !t['done']).length;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ActionRow(
            details: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('My Workflow', style: pageTitle),
                const SizedBox(height: 8),
                Text(
                  '${MaterialLocalizations.of(context).formatFullDate(p.now)}   ·   $count open ${count == 1 ? 'task' : 'tasks'} today',
                ),
              ],
            ),
            action: FilledButton.icon(
              onPressed: !p.ready || editing || p.loading
                  ? null
                  : () => edit(null),
              icon: const Icon(Icons.add),
              label: const Text('New task'),
            ),
          ),
          space,
          if (p.loading) const LinearProgressIndicator(minHeight: 2),
          if (p.error != null)
            ActionRow(
              details: Text(p.error!, style: whiteText),
              action: TextButton(
                onPressed: p.loading ? null : () => p.perform('snapshot'),
                child: const Text('Refresh'),
              ),
            ),
          if (p.ready) ...[
            Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 12,
              runSpacing: 10,
              children: [
                Wrap(
                  spacing: 40,
                  children: [
                    for (final v in ViewMode.values)
                      PageLink(
                        v.label,
                        mode == v,
                        editing || p.loading ? null : () => tab(v),
                      ),
                  ],
                ),
                SizedBox(
                  width: 298,
                  child: TextField(
                    controller: search,
                    enabled: !editing,
                    onChanged: (_) => setState(() {
                      detail = false;
                      selected = null;
                    }),
                    decoration: InputDecoration(
                      isDense: true,
                      hintText: 'Search tasks or projects',
                      prefixIcon: const Icon(Icons.search, size: 19),
                      suffixIcon: query == ''
                          ? null
                          : IconButton(
                              tooltip: 'Clear search',
                              onPressed: () => setState(search.clear),
                              icon: const Icon(Icons.close, size: 18),
                            ),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 5),
            const Divider(),
            const SizedBox(height: 30),
            if (mode == ViewMode.schedule && !editing)
              Schedule(
                planner: p,
                search: query,
                top: widget.top,
                open: (t) {
                  setState(() => showTask(t['id']));
                  widget.top();
                },
              )
            else if (editing && !wide)
              editorWidget()
            else
              TwoPanes(
                wide: wide,
                showDetail: chosen != null && detail,
                back: () => setState(() => detail = false),
                list: AbsorbPointer(
                  absorbing: editing,
                  child: ExcludeFocus(
                    excluding: editing,
                    child: taskList(rows, active, wide),
                  ),
                ),
                detail: editing ? editorWidget() : taskDetail(active),
              ),
          ],
          space,
        ],
      );
    },
  );

  Widget editorWidget() => TaskEditor(
    key: editor,
    planner: p,
    original: original,
    cancel: () {
      setState(() {
        editing = false;
        p.error = null;
      });
      widget.top();
    },
    saved: (id) {
      setState(() => showTask(id));
      widget.top();
    },
  );
}
