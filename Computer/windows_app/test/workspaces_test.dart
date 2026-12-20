import 'package:aiva_windows/agent.dart';
import 'package:aiva_windows/graphite.dart';
import 'package:aiva_windows/main.dart';
import 'package:aiva_windows/workflow/client.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'dashboard_test.dart' show TestAgent;

class MemoryClient extends PlannerClient {
  final calls = <String>[];
  final stored = <Json>[];
  @override
  Future<Json> call(String op, Json data, int revision) async {
    calls.add(op);
    if (op == 'save')
      stored.add({
        ...data['task'] as Json,
        'id': 'abc123',
        'done': false,
        'end': '',
        'late': 0,
      });
    if (op == 'dismiss') stored.clear();
    if (op == 'propose')
      return {
        'id': 'proposal',
        'revision': revision,
        'expires': DateTime.now().millisecondsSinceEpoch / 1000 + 300,
        'changes': [
          {
            'id': 'abc123',
            'start': '2027-01-01 09:00',
            'end': '2027-01-01 10:00',
            'late': 0,
            'shifted': '',
          },
        ],
      };
    return {
      'revision': revision + 1,
      'zone': 'Asia/Kolkata',
      'hours': {
        'days': [1, 2, 3, 4, 5],
        'from': '09:00',
        'until': '17:00',
      },
      'tasks': stored,
      'selected': 'abc123',
    };
  }
}

Future<void> tap(WidgetTester t, Finder target) async {
  await t.pumpAndSettle();
  await t.ensureVisible(target);
  await t.pumpAndSettle();
  await t.tap(target);
  await t.pumpAndSettle();
}

Finder link(String label) =>
    find.byWidgetPredicate((w) => w is PageLink && w.label == label);
void window(WidgetTester t) {
  t.view.devicePixelRatio = 1;
  t.view.physicalSize = const Size(960, 814);
  addTearDown(t.view.resetPhysicalSize);
  addTearDown(t.view.resetDevicePixelRatio);
}

Finder field(String label) => find.byWidgetPredicate(
  (w) => w is TextField && w.decoration?.labelText == label,
);

void main() {
  testWidgets(
    'one code, duplicate controller names and revocation by ID across pages',
    (t) async {
      window(t);
      final a = TestAgent();
      for (final id in ['00112233', '00445566']) {
        a.phones.add({
          'name': 'Phone',
          'id': id,
          'permissions': ['screen.view'],
          'paired_at': 1765000000,
          'last_seen_at': 1765000500,
        });
      }
      await t.pumpWidget(AivaApp(agent: a));
      await t.pumpAndSettle();
      await tap(t, find.text('Create pairing code'));
      await tap(t, link('Devices & Access'));
      expect(find.text('01234567'), findsOneWidget);
      expect(find.text('Not granted'), findsNWidgets(3));
      await tap(t, find.text('Phone · 445566'));
      await tap(t, find.text('Revoke access'));
      await tap(t, find.widgetWithText(FilledButton, 'Revoke access'));
      expect(a.calls, [
        'local',
        'POST /pairing/code null',
        'DELETE /controllers/00445566 null',
      ]);
      await t.pumpWidget(const SizedBox());
    },
  );

  testWidgets(
    'task and Settings drafts survive navigation, resize and live screen stop',
    (t) async {
      window(t);
      final a = TestAgent();
      final client = MemoryClient();
      await t.pumpWidget(AivaApp(agent: a, planner: client));
      await t.pumpAndSettle();
      await tap(t, find.text('Settings'));
      await t.enterText(field('Display name'), 'My edited PC');
      await tap(t, link('My Workflow'));
      await tap(t, find.text('New task'));
      await t.enterText(field('Task name'), 'Review slides');
      await t.enterText(field('Duration (minutes)'), '60');
      await tap(t, link('Overview'));
      await tap(t, find.text('Settings'));
      expect(find.text('My edited PC'), findsOneWidget);
      await tap(t, link('My Workflow'));
      a.screen = {
        'active': true,
        'control_enabled': false,
        'controller_name': 'Phone',
        'expires_at': 2000000000,
      };
      await t.pump(const Duration(seconds: 2));
      await t.pumpAndSettle();
      t.view.physicalSize = const Size(536, 445);
      await t.pumpAndSettle();
      expect(find.text('Review slides'), findsOneWidget);
      await tap(t, find.text('Stop screen access'));
      expect(a.calls.last, 'POST /desktop/stop null');
      t.view.physicalSize = const Size(960, 814);
      await t.pumpAndSettle();
      await tap(t, find.text('Save task'));
      expect(client.stored.single['minutes'], 60);
      expect(client.stored.single['title'], 'Review slides');
      await tap(t, link('Schedule'));
      await tap(t, find.text('Review slides'));
      await tap(t, find.text('Suggest schedule (1)'));
      expect(find.text('Suggested schedule'), findsOneWidget);
      expect(client.calls, ['recover', 'save', 'propose']);
      await tap(t, find.text('Apply schedule'));
      expect(client.calls.last, 'apply');
      await tap(t, link('Reminders'));
      expect(find.textContaining('No reminders set'), findsOneWidget);
      await t.pumpWidget(const SizedBox());
    },
  );

  testWidgets(
    'compact navigation reaches both workspaces at large text without losing the editor',
    (t) async {
      window(t);
      t.view.physicalSize = const Size(536, 445);
      t.platformDispatcher.textScaleFactorTestValue = 2;
      addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
      final agent = TestAgent();
      agent.phones.add({
        'id': 'test1234',
        'name': 'Phone',
        'permissions': ['files.read'],
      });
      await t.pumpWidget(AivaApp(agent: agent, planner: MemoryClient()));
      await t.pumpAndSettle();
      await tap(t, find.byTooltip('Navigate'));
      await tap(t, find.text('Devices & Access'));
      await tap(t, find.text('Phone'));
      expect(find.text('Revoke access'), findsOneWidget);
      await tap(t, find.byTooltip('Navigate'));
      await tap(t, find.text('My Workflow'));
      await tap(t, find.text('New task'));
      await t.enterText(field('Task name'), 'Large text');
      await tap(t, find.text('Save task'));
      expect(find.text('Large text'), findsOneWidget);
      await tap(t, link('Schedule'));
      expect(find.text('Plan work'), findsOneWidget);
      await t.pumpWidget(const SizedBox());
    },
  );

  testWidgets(
    'a due reminder is actionable from Overview before visiting My Workflow',
    (t) async {
      final client = MemoryClient()
        ..stored.add({
          'id': 'abc123',
          'title': 'Submit notes',
          'alarm': 1,
          'occurrence': 'occ1',
        });
      await t.pumpWidget(AivaApp(agent: TestAgent(), planner: client));
      await t.pumpAndSettle();
      expect(find.text('Reminder: Submit notes'), findsOneWidget);
      await tap(t, find.byTooltip('Dismiss reminder'));
      expect(client.calls, ['recover', 'dismiss']);
      expect(find.text('Reminder: Submit notes'), findsNothing);
      await t.pumpWidget(const SizedBox());
    },
  );
}
