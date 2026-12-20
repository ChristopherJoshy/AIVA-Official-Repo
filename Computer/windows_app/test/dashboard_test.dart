import 'package:aiva_windows/agent.dart';
import 'package:aiva_windows/main.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

class TestAgent extends Agent {
  final calls = <String>[];
  Json? request;
  Json screen = {'active': false};
  final phones = <Json>[];
  bool failWiFi = false;
  bool failPoll = false;

  @override
  Future<Json> start(bool lan) async {
    calls.add(lan ? 'lan' : 'local');
    if (lan && failWiFi) throw Exception('Network is not Private');
    return {
      'name': 'Test PC',
      'port': 8765,
      'roots': <String>[],
      'url': 'http://127.0.0.1:8765',
    };
  }

  @override
  Future<void> stop() async {
    calls.add('stop');
  }

  @override
  Future<Json> local(String path, {String method = 'GET', Json? body}) async {
    if (path == '/pairing') return {'pending': request, 'controllers': phones};
    if (path == '/desktop/status') {
      if (failPoll) throw Exception('Status unavailable');
      return screen;
    }
    calls.add('$method $path ${body?['approve']}');
    if (path == '/pairing/code')
      return {'code': '01234567', 'expires_in_seconds': 300};
    if (path == '/pairing/abc/decision') request = null;
    if (path == '/desktop/stop') screen = {'active': false};
    return {};
  }
}

Future<void> click(WidgetTester tester, String label) async {
  final button = find.text(label);
  await tester.ensureVisible(button);
  await tester.pumpAndSettle();
  await tester.tap(button);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets(
    'resize and an incoming request preserve Settings and session actions',
    (tester) async {
      final agent = TestAgent();
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.binding.setSurfaceSize(const Size(960, 814));
      await tester.pumpWidget(AivaApp(agent: agent));
      await tester.pumpAndSettle();
      await click(tester, 'Settings');
      await tester.enterText(find.byType(TextField).first, 'Draft PC name');
      agent.request = {
        'id': 'abc',
        'name': 'Pairing phone',
        'permissions': ['files.read'],
        'approved': true,
      };
      agent.screen = {
        'active': true,
        'controller_name': 'Other phone',
        'control_enabled': true,
        'expires_at': 2000000000,
      };
      await tester.pump(const Duration(seconds: 2));
      await tester.binding.setSurfaceSize(const Size(524, 440));
      await tester.pumpAndSettle();
      expect(find.text('Draft PC name'), findsOneWidget);
      expect(find.textContaining('View, mouse and keyboard'), findsOneWidget);
      expect(find.text('Approve'), findsNothing);
      expect(agent.calls, ['local']);
      await click(tester, 'Decline');
      expect(agent.calls.last, 'POST /pairing/abc/decision false');
      await tester.binding.setSurfaceSize(const Size(1350, 780));
      await tester.pumpAndSettle();
      await click(tester, 'Stop screen access');
      expect(agent.calls.last, 'POST /desktop/stop null');
      expect(find.text('Draft PC name'), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets(
    'unknown session status blocks approvals but still permits stopping',
    (tester) async {
      final agent = TestAgent()
        ..request = {
          'id': 'abc',
          'name': 'Phone',
          'permissions': ['screen.view'],
          'approved': false,
        };
      await tester.pumpWidget(AivaApp(agent: agent));
      await tester.pumpAndSettle();
      agent.failPoll = true;
      await tester.pump(const Duration(seconds: 2));
      await tester.pumpAndSettle();
      expect(find.textContaining('Cannot confirm session'), findsOneWidget);
      expect(find.textContaining('No active session'), findsNothing);
      await click(tester, 'Approve');
      await click(tester, 'Create pairing code');
      expect(agent.calls, ['local']);
      await click(tester, 'Stop screen access');
      expect(agent.calls.last, 'POST /desktop/stop null');
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets('approval, screen stop and revocation are separate actions', (
    tester,
  ) async {
    final agent = TestAgent();
    await tester.pumpWidget(AivaApp(agent: agent));
    await tester.pumpAndSettle();
    expect(agent.calls, ['local']);
    await click(tester, 'Create pairing code');
    expect(find.text('01234567'), findsOneWidget);
    agent.request = {
      'id': 'abc',
      'name': 'Phone',
      'permissions': ['screen.view'],
      'approved': false,
    };
    await tester.pump(const Duration(seconds: 2));
    await tester.pumpAndSettle();
    expect(find.text('01234567'), findsNothing);
    expect(find.text('View screen'), findsOneWidget);
    await click(tester, 'Approve');
    expect(agent.calls.last, 'POST /pairing/abc/decision true');
    agent.phones.add({
      'name': 'Phone',
      'id': 'xyz',
      'permissions': ['screen.view'],
    });
    agent.screen = {
      'active': true,
      'controller_name': 'Phone',
      'control_enabled': false,
      'expires_at': 2000000000,
    };
    await tester.pump(const Duration(seconds: 2));
    await tester.pumpAndSettle();
    expect(find.textContaining('View only'), findsOneWidget);
    await click(tester, 'Stop screen access');
    expect(agent.calls.last, 'POST /desktop/stop null');
    await click(tester, 'Revoke');
    await click(tester, 'Cancel');
    expect(agent.calls.last, 'POST /desktop/stop null');
    await click(tester, 'Revoke');
    await click(tester, 'Revoke access');
    expect(agent.calls.last, 'DELETE /controllers/xyz null');
    await tester.pumpWidget(const SizedBox());
    expect(agent.calls.last, 'stop');
  });

  testWidgets('failed Wi-Fi start never displays an active network', (
    tester,
  ) async {
    final agent = TestAgent()..failWiFi = true;
    await tester.pumpWidget(AivaApp(agent: agent));
    await tester.pumpAndSettle();
    await click(tester, 'Enable Wi-Fi');
    expect(find.text('Wi-Fi enabled'), findsNothing);
    expect(find.text('Network is not Private'), findsOneWidget);
    await click(tester, 'Start locally');
    await click(tester, 'Settings');
    expect(find.text('Read-only folders'), findsOneWidget);
    expect(find.text('Create HTTPS certificates'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}
