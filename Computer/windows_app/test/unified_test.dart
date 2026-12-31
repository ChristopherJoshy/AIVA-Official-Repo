import 'dart:math';

import 'package:aiva_windows/main.dart';
import 'package:aiva_windows/picar.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'dashboard_test.dart' show TestAgent;
import 'workspaces_test.dart' show MemoryClient, link, tap, window;

class LongNameAgent extends TestAgent {
  static const name = 'AIVA Conference Room Presentation Computer';

  @override
  Future<Map<String, dynamic>> start(bool lan) async => {
    ...await super.start(lan),
    'name': name,
  };
}

void main() {
  testWidgets('Overview sizes PiCar-X to the available space and text scale', (
    t,
  ) async {
    window(t);
    addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
    const placeholder = SizedBox();
    await t.pumpWidget(placeholder);
    await t.runAsync(
      () => precacheImage(
        const AssetImage('assets/picar.png'),
        t.element(find.byWidget(placeholder)),
      ),
    );
    final agent = TestAgent();
    await t.pumpWidget(AivaApp(agent: agent, planner: MemoryClient()));
    await t.pumpAndSettle();
    final viewer = find.byType(PiCarViewer);
    final bounds = t.getRect(viewer);
    expect(bounds.right, 918);
    expect(bounds.width, 498);
    expect(bounds.height, closeTo(382, 1));
    expect(bounds.top, closeTo(271.5, 1));

    agent.request = {
      'id': 'abc',
      'name': 'Test phone',
      'permissions': ['files.read', 'screen.view', 'system.read'],
    };
    await t.pump(const Duration(seconds: 2));
    await t.pumpAndSettle();
    expect(find.text('Pairing request'), findsOneWidget);
    expect(t.getRect(viewer), bounds.shift(const Offset(0, 240)));
    agent.request = null;
    await t.pump(const Duration(seconds: 2));
    await t.pumpAndSettle();
    expect(t.getRect(viewer), bounds);
    for (final (size, available, top) in const [
      (Size(720, 600), 636, 361.0),
      (Size(644, 600), 600, 368.8),
      (Size(1350, 780), 1036, null),
    ]) {
      t.view.physicalSize = size;
      await t.pumpAndSettle();
      final rect = t.getRect(viewer);
      expect(rect.width, closeTo(min(498, available * .57), .01));
      expect(rect.right, closeTo((size.width + available) / 2, .01));
      if (top != null) expect(rect.top, closeTo(top, .1));
      expect(t.takeException(), isNull);
    }
    t.platformDispatcher.textScaleFactorTestValue = 2;
    await t.pumpAndSettle();
    expect(viewer, findsNothing);
    t.platformDispatcher.clearTextScaleFactorTestValue();
    t.view.physicalSize = const Size(643, 600);
    await t.pumpAndSettle();
    expect(viewer, findsNothing);
    expect(find.text('Enable Wi-Fi'), findsOneWidget);
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('screen status keeps PiCar-X at the baseline vertical position', (
    t,
  ) async {
    window(t);
    addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
    const placeholder = SizedBox();
    await t.pumpWidget(placeholder);
    await t.runAsync(
      () => precacheImage(
        const AssetImage('assets/picar.png'),
        t.element(find.byWidget(placeholder)),
      ),
    );
    final agent = TestAgent();
    await t.pumpWidget(AivaApp(agent: agent));
    await t.pumpAndSettle();
    final viewer = find.byType(PiCarViewer);
    Future<void> settle() async {
      await t.pump(const Duration(seconds: 2));
      await t.pumpAndSettle();
    }

    t.view.physicalSize = const Size(720, 600);
    await t.pumpAndSettle();
    agent.screen = {
      'active': true,
      'controller_name': 'Test phone',
      'control_enabled': false,
      'expires_at': 2000000000,
    };
    await settle();
    expect(find.text('Stop screen access'), findsOneWidget);
    expect(t.getRect(viewer).top, closeTo(386.96, .1));

    agent.screen = {'active': false, 'pending': true};
    await settle();
    expect(
      find.text('A request is waiting for Windows approval.'),
      findsOneWidget,
    );
    expect(t.getRect(viewer).top, closeTo(386.96, .1));

    agent.screen = {'active': false};
    agent.failPoll = true;
    await settle();
    expect(
      find.text('Cannot confirm session status. Retry or stop the agent.'),
      findsOneWidget,
    );
    expect(t.getRect(viewer).top, closeTo(408.96, .1));

    agent.failPoll = false;
    agent.screen = {
      'active': true,
      'controller_name': 'Test phone',
      'control_enabled': false,
      'expires_at': 2000000000,
    };
    t.view.physicalSize = const Size(644, 600);
    t.platformDispatcher.textScaleFactorTestValue = 1.1;
    await settle();
    expect(t.getRect(viewer).top, closeTo(463.33, .1));
    expect(t.takeException(), isNull);
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('scaled text keeps the original address layout and placement', (
    t,
  ) async {
    window(t);
    addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
    const placeholder = SizedBox();
    await t.pumpWidget(placeholder);
    await t.runAsync(
      () => precacheImage(
        const AssetImage('assets/picar.png'),
        t.element(find.byWidget(placeholder)),
      ),
    );
    t.view.physicalSize = const Size(960, 900);
    await t.pumpWidget(AivaApp(agent: LongNameAgent()));
    await t.pumpAndSettle();
    final address = find.byType(SelectableText);
    expect(find.byIcon(Icons.link), findsOneWidget);
    expect(t.widget<SelectableText>(address).style?.fontFamily, 'Consolas');

    t.platformDispatcher.textScaleFactorTestValue = 1.25;
    await t.pumpAndSettle();
    expect(find.byIcon(Icons.link), findsNothing);
    expect(t.widget<SelectableText>(address).style?.fontSize, 17);
    expect(
      t.widget<SelectableText>(address).style?.fontFamily,
      isNot('Consolas'),
    );
    expect(t.getRect(find.byType(PiCarViewer)).top, closeTo(435.5, .1));

    t.platformDispatcher.textScaleFactorTestValue = 1.3;
    await t.pumpAndSettle();
    expect(find.byIcon(Icons.link), findsNothing);
    expect(t.widget<SelectableText>(address).style?.fontSize, 17);
    expect(t.takeException(), isNull);
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('the calendar keeps the week together and adapts to text size', (
    t,
  ) async {
    window(t);
    addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
    await t.pumpWidget(AivaApp(agent: TestAgent(), planner: MemoryClient()));
    await tap(t, link('My Workflow'));
    await tap(t, link('Schedule'));
    final days = find.byType(ChoiceChip);
    expect(days, findsNWidgets(7));
    expect(t.getTopLeft(days.first).dy, t.getTopLeft(days.last).dy);
    await tap(t, days.last);
    t.view.physicalSize = const Size(536, 445);
    t.platformDispatcher.textScaleFactorTestValue = 2;
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    expect(
      t.getTopLeft(days.last).dy,
      greaterThan(t.getTopLeft(days.first).dy),
    );
    expect(t.widget<ChoiceChip>(days.last).selected, isTrue);
    await t.pumpWidget(const SizedBox());
  });

  testWidgets(
    'selected device permissions survive resizing with a live session',
    (t) async {
      window(t);
      addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
      const name =
          'Conference room presentation controller with external keyboard';
      final agent = TestAgent()
        ..screen = {
          'active': true,
          'controller_name': name,
          'control_enabled': true,
          'expires_at': 2000000000,
        };
      agent.phones.addAll([
        {'id': 'first', 'name': 'Tablet', 'permissions': <String>[]},
        {
          'id': 'second',
          'name': name,
          'permissions': ['screen.view', 'screen.control'],
        },
      ]);
      await t.pumpWidget(AivaApp(agent: agent, planner: MemoryClient()));
      await tap(t, link('Devices & Access'));
      await tap(t, find.text(name));
      for (final (size, scale, compact) in const [
        (Size(720, 600), 1.0, true),
        (Size(536, 445), 2.0, true),
        (Size(1350, 780), 1.0, false),
      ]) {
        t.view.physicalSize = size;
        t.platformDispatcher.textScaleFactorTestValue = scale;
        await t.pumpAndSettle();
        expect(t.takeException(), isNull);
        expect(find.text('Allowed'), findsNWidgets(2));
        expect(find.text('Not granted'), findsNWidgets(2));
        expect(find.text(name), compact ? findsOneWidget : findsNWidgets(2));
        expect(find.textContaining('View, mouse and keyboard'), findsOneWidget);
        expect(find.text('Stop screen access'), findsOneWidget);
        expect(find.text('Back'), compact ? findsOneWidget : findsNothing);
      }
      expect(agent.calls, ['local']);
      await t.pumpWidget(const SizedBox());
    },
  );
}
