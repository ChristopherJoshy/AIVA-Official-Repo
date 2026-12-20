import 'dart:async';
import 'dart:convert';
import 'dart:io';

typedef Json = Map<String, dynamic>;

class Agent {
  final String executable;
  final Map<String, String>? environment;
  Agent({String? path, this.environment})
    : executable =
          path ??
          File(Platform.resolvedExecutable).parent.uri
              .resolve('AivaAgent/AivaAgent.exe')
              .toFilePath();

  Process? _process;
  HttpClient? _client;
  late Uri _origin;
  void Function()? onExit;

  Json _decode(String line) {
    final value = jsonDecode(line) as Json;
    if (value['error'] != null) throw Exception(value['error']);
    return value;
  }

  Future<Json> command(String action, [Json? data]) async {
    final child = await Process.start(executable, [
      action,
    ], environment: environment);
    unawaited(child.stderr.drain<void>());
    final output = child.stdout.transform(utf8.decoder).join();
    if (data != null) child.stdin.add(utf8.encode('${jsonEncode(data)}\n'));
    await child.stdin.close();
    final result = await output;
    if (result.isEmpty)
      throw Exception('The AIVA helper could not complete $action.');
    return _decode(result);
  }

  Future<Json> start(bool lan) async {
    await stop();
    final child = await Process.start(executable, [
      lan ? 'lan' : 'local',
    ], environment: environment);
    _process = child;
    unawaited(child.stderr.drain<void>());
    child.exitCode.then((_) {
      if (_process != child) return;
      _process = null;
      _client?.close(force: true);
      _client = null;
      onExit?.call();
    });
    try {
      final line = await child.stdout
          .transform(utf8.decoder)
          .transform(const LineSplitter())
          .first
          .timeout(const Duration(seconds: 30));
      final ready = _decode(line);
      _origin = Uri(
        scheme: lan ? 'https' : 'http',
        host: '127.0.0.1',
        port: ready['port'],
      );
      final trust = lan
          ? (SecurityContext()..setTrustedCertificates(ready['ca']))
          : null;
      _client = HttpClient(context: trust)..findProxy = (_) => 'DIRECT';
      final health = await _send('/api/v1/health');
      if (health['service'] != 'aiva-control-agent' ||
          health['device_id'] != ready['id'] ||
          _process != child) {
        throw Exception('Could not verify the local AIVA agent.');
      }
      return ready;
    } catch (_) {
      await stop();
      rethrow;
    }
  }

  Future<void> stop() async {
    final child = _process;
    _process = null;
    _client?.close(force: true);
    _client = null;
    if (child == null) return;
    unawaited(child.stdin.close().catchError((_) {}));
    try {
      await child.exitCode.timeout(const Duration(seconds: 6));
    } on TimeoutException {
      child.kill();
      await child.exitCode;
    }
  }

  Future<Json> local(String path, {String method = 'GET', Json? body}) => _send(
    '/api/v1/local$path',
    method: method,
    body: body,
  ).timeout(const Duration(seconds: 5));

  Future<Json> _send(String path, {String method = 'GET', Json? body}) async {
    final client = _client;
    if (client == null) throw Exception('Agent stopped.');
    final request = await client
        .openUrl(method, _origin.resolve(path))
        .timeout(const Duration(seconds: 5));
    request.followRedirects = false;
    request.headers.set('Origin', _origin.origin);
    request.headers.set('X-AIVA-Local', '1');
    if (body != null) {
      request.headers.contentType = ContentType.json;
      request.write(jsonEncode(body));
    }
    final response = await request.close().timeout(const Duration(seconds: 5));
    final text = await utf8.decoder.bind(response).join();
    final data = text.isEmpty ? <String, dynamic>{} : _decode(text);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(
        data['detail'] ?? 'Request failed (${response.statusCode}).',
      );
    }
    return data;
  }
}
