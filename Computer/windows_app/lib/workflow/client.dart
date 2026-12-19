import 'dart:async';
import 'dart:convert';
import 'dart:ffi';
import 'dart:io';
import 'dart:math';

import 'package:flutter/foundation.dart';

import '../agent.dart';

class PlannerClient {
  static const _maxRequestBytes = 64 * 1024;
  final String path;
  final Map<String, String>? environment;
  PlannerClient({String? executable, this.environment})
    : path =
          executable ??
          File(Platform.resolvedExecutable).parent.uri
              .resolve('AivaPlanner/AivaPlanner.exe')
              .toFilePath();
  Process? _child;
  final _requests = <String, Completer<Json>>{};
  bool _closed = false;
  Future<Process>? _launch;

  void _lost(Process child) {
    if (_child != child) return;
    _child = null;
    for (final completer in _requests.values) {
      if (!completer.isCompleted)
        completer.completeError(
          Exception('My Workflow stopped. Refresh to check your saved tasks.'),
        );
    }
    _requests.clear();
  }

  Future<Process> _start() async {
    try {
      final child = await Process.start(path, [], environment: environment);
      if (_closed) {
        child.kill();
        throw StateError('Closed');
      }
      _child = child;
      unawaited(child.stderr.drain<void>());
      child.stdin.done.catchError((_) => _lost(child));
      child.stdout
          .transform(utf8.decoder)
          .transform(const LineSplitter())
          .listen(
            (line) {
              try {
                final msg = jsonDecode(line) as Json;
                final request = _requests.remove(msg['request']);
                if (msg['error'] != null) {
                  request?.completeError(Exception(msg['error']));
                } else {
                  request?.complete(msg['result'] as Json);
                }
              } catch (_) {
                child.kill();
                _lost(child);
              }
            },
            onDone: () => _lost(child),
            onError: (_) => _lost(child),
          );
      return child;
    } finally {
      _launch = null;
    }
  }

  Future<Json> call(String op, Json data, int revision) async {
    final child = _child ?? await (_launch ??= _start());
    final key =
        '${DateTime.now().microsecondsSinceEpoch}-${Random.secure().nextInt(1 << 30)}';
    final bytes = utf8.encode(
      '${jsonEncode({'version': 1, 'op': op, 'data': data, 'request': key, 'revision': revision})}\n',
    );
    if (bytes.length > _maxRequestBytes) {
      throw Exception('This selection is too large.');
    }
    final result = Completer<Json>();
    _requests[key] = result;
    try {
      child.stdin.add(bytes);
      final response = await result.future.timeout(const Duration(seconds: 15));
      if (op == 'recover' && response.isEmpty) _lost(child);
      return response;
    } on TimeoutException {
      child.kill();
      _lost(child);
      throw Exception('Planner timed out. Refresh before retrying.');
    } finally {
      _requests.remove(key);
    }
  }

  void close() {
    _closed = true;
    final child = _child;
    if (child != null) {
      unawaited(child.stdin.close().catchError((_) {}));
      unawaited(
        child.exitCode.timeout(
          const Duration(seconds: 3),
          onTimeout: () {
            child.kill();
            return -1;
          },
        ),
      );
    }
  }
}

class Planner extends ChangeNotifier {
  final PlannerClient client;
  Planner(this.client);
  bool loading = false, closed = false, ready = false;
  String? error;
  List<Json> tasks = [];
  Json hours = {};
  String zone = '';
  int revision = 0;
  Timer? _clock;
  DateTime now = DateTime.now();
  String? _attention;
  String? openId;
  List<Json> get reminders =>
      tasks.where((t) => t['alarm'] != null).toList()
        ..sort((a, b) => (a['alarm'] as int).compareTo(b['alarm']));
  bool due(Json t) =>
      t['alarm'] != null &&
      t['alarm'] * Duration.millisecondsPerSecond <= now.millisecondsSinceEpoch;
  Json? get alert => reminders.where(due).firstOrNull;
  Json? task(String? id) => tasks.where((t) => t['id'] == id).firstOrNull;
  void tick() {
    if (closed) return;
    now = DateTime.now();
    final next = alert?['occurrence'];
    if (next != null && next != _attention) {
      final app = DynamicLibrary.executable();
      if (app.providesSymbol('aivaAttention'))
        app.lookupFunction<Void Function(), void Function()>('aivaAttention')();
    }
    _attention = next;
    _clock?.cancel();
    final nowMs = now.millisecondsSinceEpoch;
    const minuteMs = Duration.millisecondsPerMinute;
    var delay = minuteMs - nowMs % minuteMs;
    for (final task in reminders) {
      final remaining =
          (task['alarm'] as int) * Duration.millisecondsPerSecond - nowMs;
      if (remaining > 0) delay = min(delay, remaining);
    }
    _clock = Timer(Duration(milliseconds: delay + 50), tick);
    notifyListeners();
  }

  Future<Json?> perform(String op, [Json data = const {}]) async {
    if (closed || loading) return null;
    loading = true;
    error = null;
    notifyListeners();
    try {
      final response = await client.call(op, data, revision);
      if (closed) return null;
      if (response.containsKey('tasks')) {
        tasks = List<Json>.from(response['tasks']);
        hours = response['hours'];
        zone = response['zone'];
        revision = response['revision'];
        ready = true;
      }
      return response;
    } catch (e) {
      error = e is ProcessException
          ? 'Cannot start My Workflow. Reinstall the complete Windows app.'
          : e.toString().replaceFirst('Exception: ', '');
      return null;
    } finally {
      loading = false;
      if (!closed) tick();
    }
  }

  @override
  void dispose() {
    closed = true;
    _clock?.cancel();
    client.close();
    super.dispose();
  }
}
