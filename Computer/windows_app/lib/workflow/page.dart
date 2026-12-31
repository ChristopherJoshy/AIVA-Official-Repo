import 'package:material_ui/material_ui.dart';

import '../agent.dart';
import '../graphite.dart';
import 'client.dart';
import 'editor.dart';
import 'schedule.dart';

enum ViewMode {
  today('Today', Icons.today_outlined),
  tasks('Tasks', Icons.checklist),
  schedule('Schedule', Icons.calendar_month_outlined),
  reminders('Reminders', Icons.notifications_none);

  final String label;
  final IconData icon;
  const ViewMode(this.label, this.icon);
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

  String? taskIssue(Json task) {
    if (mode == ViewMode.reminders) return p.due(task) ? 'Due' : null;
    if (task['done'] == true) return null;
    if (overdue(task)) return 'Overdue';
    return blocked(task) ? 'Blocked' : null;
  }

  Widget taskRow(Json t, Json? active, bool wide) {
    final alarm = mode == ViewMode.reminders;
    final done = t['done'] == true;
    final issue = taskIssue(t);
    final title = t['title'] as String;
    final info = <String>[
      if (alarm) ...[
        when(t['reminder']),
      ] else ...[
        if (done)
          'Completed'
        else if (issue == null && t['priority'] != 'Normal')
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
      padding: const EdgeInsets.only(bottom: 8),
      child: SelectRow(
        selected: active == t,
        subdued: done,
        title: title,
        badge: issue == null ? null : tag(issue, strong: true),
        subtitle: info.isEmpty && issue == null
            ? 'Unscheduled'
            : info.join('  ·  '),
        onTap: () {
          setState(() {
            selected = t['id'];
            detail = true;
          });
          if (!wide) widget.top();
        },
        leading: alarm
            ? iconTile(
                issue != null
                    ? Icons.notifications_active_outlined
                    : Icons.notifications_outlined,
              )
            : Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (mode == ViewMode.today &&
                      MediaQuery.textScalerOf(context).scale(15) <= 20)
                    SizedBox(
                      width: MediaQuery.textScalerOf(context).scale(14) * 4,
                      child: Text(
                        t['start'] == '' ? '—' : t['start'].substring(11),
                        style: caption.copyWith(
                          color: done || t['start'] == '' ? muted : ink,
                          fontWeight: FontWeight.w600,
                        ),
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
    borderRadius: BorderRadius.circular(10),
    child: Ink(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: surface,
        border: Border.all(color: rule),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Flexible(child: Text(value, style: whiteText)),
          const SizedBox(width: 8),
          const Icon(Icons.expand_more, size: 16, color: muted),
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
          ActionRow(
            breakpoint: 320,
            details: subheading(Icons.schedule, 'Today’s plan'),
            action: tag('$completed completed'),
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
            spacing: 8,
            runSpacing: 8,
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
          const SizedBox(height: 8),
          Padding(
            padding: const EdgeInsets.only(left: 32),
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
          if (mode != ViewMode.tasks) ...[
            const SizedBox(height: 8),
            TextButton(
              onPressed: () => tab(ViewMode.tasks),
              child: const Text('View all tasks'),
            ),
          ],
        ],
      );
    final done = t['done'] == true;
    final reminder = mode == ViewMode.reminders;
    final deps = List<String>.from(t['deps']).map(p.task).whereType<Json>();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(t['title'], style: itemTitle.copyWith(fontSize: 21)),
        const SizedBox(height: 8),
        if (t['project'] != '')
          Row(
            children: [
              const Icon(Icons.folder_outlined, size: 16, color: muted),
              const SizedBox(width: 8),
              Expanded(child: Text(t['project'])),
            ],
          )
        else
          Align(
            alignment: Alignment.centerLeft,
            child: tag(
              done
                  ? 'Completed'
                  : blocked(t)
                  ? 'Waiting for prerequisites'
                  : 'Open task',
            ),
          ),
        gap,
        const Divider(),
        const SizedBox(height: 8),
        property('Priority', t['priority']),
        property(
          'Duration',
          t['minutes'] == null ? 'Not set' : '${t['minutes']} min',
          bright: t['minutes'] != null,
        ),
        property(
          t['pinned'] ? 'Pinned' : 'Scheduled',
          _scheduledTime(t),
          bright: t['start'] != '',
        ),
        property('Deadline', when(t['due']), bright: t['due'] != ''),
        property('Reminder', when(t['reminder']), bright: t['reminder'] != ''),
        if (deps.isNotEmpty)
          property(
            'Depends on',
            deps
                .map((d) => '${d['title']} · ${d['done'] ? 'Done' : 'Open'}')
                .join('\n'),
          ),
        if (t['late'] > 0) ...[
          const SizedBox(height: 8),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Icons.error_outline, size: 20),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Scheduled finish is ${t['late']} minutes after the deadline.',
                  style: whiteText,
                ),
              ),
            ],
          ),
        ],
        const SizedBox(height: 12),
        const Divider(),
        gap,
        Wrap(
          spacing: 8,
          runSpacing: 8,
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
      final compact =
          box.maxWidth < MediaQuery.textScalerOf(context).scale(15) * 40;
      final short = MediaQuery.sizeOf(context).height < 540;
      final title = Text(
        'My Workflow',
        style: compact ? pageTitle.copyWith(fontSize: 24) : pageTitle,
      );
      final date = Text(
        '${MaterialLocalizations.of(context).formatFullDate(p.now)}   ·   $count open ${count == 1 ? 'task' : 'tasks'} today',
        style: compact ? caption : null,
      );
      final create = FilledButton.icon(
        onPressed: !p.ready || editing || p.loading ? null : () => edit(null),
        icon: const Icon(Icons.add),
        label: const Text('New task'),
      );
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (compact) ...[
            Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 12,
              runSpacing: 8,
              children: [title, create],
            ),
            const SizedBox(height: 8),
            date,
          ] else
            ActionRow(
              details: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [title, const SizedBox(height: 8), date],
              ),
              action: create,
            ),
          short ? gap : space,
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
              runSpacing: 12,
              children: [
                segments([
                  for (final v in ViewMode.values)
                    PageLink(
                      v.label,
                      mode == v,
                      editing || p.loading ? null : () => tab(v),
                      icon: v.icon,
                    ),
                ]),
                SizedBox(
                  width: wide ? 296 : box.maxWidth,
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
                      prefixIcon: const Icon(Icons.search, size: 20),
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
            short ? const SizedBox(height: 12) : gap,
            const Divider(),
            short ? gap : space,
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
