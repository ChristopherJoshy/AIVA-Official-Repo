import 'package:aiva_windows/picar.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  testWidgets(
    'orbit, tilt and wheel zoom stay inside the viewer and reset together',
    (tester) async {
      final scroll = ScrollController();
      addTearDown(scroll.dispose);
      final poses = <(double, double, double, double, double)>[];
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              controller: scroll,
              child: Column(
                children: [
                  SizedBox(
                    width: 498,
                    child: PiCarViewer(
                      showPose: (yaw, pitch, zoom, x, y) {
                        poses.add((yaw, pitch, zoom, x, y));
                        return 1;
                      },
                    ),
                  ),
                  const SizedBox(height: 1000),
                ],
              ),
            ),
          ),
        ),
      );
      final model = find.byType(PiCarViewer);
      Future<void> drag(Offset delta) async {
        final mouse = await tester.startGesture(
          tester.getCenter(model),
          kind: PointerDeviceKind.mouse,
        );
        for (int i = 0; i < 8; i++) {
          await mouse.moveBy(delta / 8);
          await tester.pump(const Duration(milliseconds: 16));
        }
        await mouse.up();
        await tester.pumpAndSettle();
      }

      await drag(const Offset(-160, 0));
      expect(poses.last.$1, greaterThan(poses.first.$1 + 1));
      await drag(const Offset(0, -120));
      expect(poses.last.$2, lessThan(0));
      expect(scroll.offset, 0);
      await tester.sendEventToBinding(
        PointerScrollEvent(
          position: tester.getCenter(model) + const Offset(70, 0),
          scrollDelta: const Offset(0, -120),
        ),
      );
      await tester.pump();
      expect(poses.last.$3, greaterThan(1));
      expect(poses.last.$4, lessThan(0));
      await tester.sendKeyEvent(LogicalKeyboardKey.home);
      await tester.pumpAndSettle();
      expect(poses.last, poses.first);
      expect(find.byTooltip('Reset 3D view'), findsNothing);
    },
  );
}
