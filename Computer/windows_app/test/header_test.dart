import 'package:aiva_windows/graphite.dart';
import 'package:aiva_windows/main.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart' show Size, SizedBox, Text;

import 'dashboard_test.dart' show TestAgent;
import 'workspaces_test.dart' show window;

class LongNameAgent extends TestAgent {
  static const name = 'AIVA Conference Room Presentation Computer';

  @override
  Future<Map<String, dynamic>> start(bool lan) async => {
    ...await super.start(lan),
    'name': name,
  };
}

void main() {
  setUpAll(() async {
    final font = FontLoader(displayFont)
      ..addFont(rootBundle.load('assets/fonts/PixelifySans.ttf'));
    await font.load();
  });

  testWidgets(
    'wrapped computer names keep the original text metrics beside PiCar-X',
    (t) async {
      window(t);
      await t.pumpWidget(AivaApp(agent: LongNameAgent()));
      await t.pumpAndSettle();
      final name = find.text(LongNameAgent.name);
      for (final width in [960.0, 720.0, 644.0]) {
        t.view.physicalSize = Size(width, 814);
        await t.pumpAndSettle();
        expect(t.widget<Text>(name).style?.fontFamily, isNot(displayFont));
        expect(t.getSize(name).height, greaterThan(48));
      }
      await t.pumpWidget(const SizedBox());
    },
  );

  testWidgets('connection labels keep the desktop header on one line', (
    t,
  ) async {
    window(t);
    addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
    await t.pumpWidget(AivaApp(agent: TestAgent()));
    await t.pumpAndSettle();
    final header = find.byType(AppHeader);
    final strip = find.byType(ScreenStrip);
    expect(find.text('Local only'), findsOneWidget);
    expect(t.getSize(header).height, 75);
    final position = t.getTopLeft(strip);
    await t.tap(find.text('Enable Wi-Fi'));
    await t.pumpAndSettle();
    expect(find.text('Wi-Fi enabled'), findsOneWidget);
    expect(t.getSize(header).height, 75);
    expect(t.getTopLeft(strip), position);
    for (final (width, scale) in [
      (909.0, 1.0),
      (980.0, 1.0),
      (981.0, 1.025),
      (1044.0, 1.1),
      (1120.0, 1.18),
    ]) {
      t.platformDispatcher.textScaleFactorTestValue = scale;
      t.view.physicalSize = Size(width, 814);
      await t.pumpAndSettle();
      expect(t.getSize(header).height, 75, reason: 'width $width');
    }
    await t.pumpWidget(const SizedBox());
  });
}
