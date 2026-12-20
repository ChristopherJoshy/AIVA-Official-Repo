import 'dart:convert';
import 'dart:io';

import 'package:aiva_windows/agent.dart';

void check(bool success, String name) {
  if (!success) throw StateError(name);
}

Future<void> main() async {
  final temp = await Directory.systemTemp.createTemp('aiva-desktop-');
  final server = await ServerSocket.bind(InternetAddress.loopbackIPv4, 0);
  final port = server.port;
  await server.close();
  final agent = Agent(
    path: File('../dist/AIVA/AivaAgent/AivaAgent.exe').absolute.path,
    environment: {
      'AIVA_DATA_DIR': temp.uri.resolve('instance').toFilePath(),
      'AIVA_PORT': '$port',
      'AIVA_ALLOWED_ROOTS': '',
    },
  );
  final phone = HttpClient()..findProxy = (_) => 'DIRECT';
  try {
    await agent.command('save', {
      'name': 'Windows desktop test',
      'port': port,
      'roots': [temp.path],
    });
    final ready = await agent.start(false);
    check(ready['name'] == 'Windows desktop test', 'Name');
    final origin = Uri.parse(ready['url']);
    check(
      origin.host == '127.0.0.1' && origin.port == port,
      'Loopback binding',
    );
    Future<Json> post(String path, Json body) async {
      final request = await phone.postUrl(origin.resolve('/api/v1/$path'));
      request.headers.contentType = ContentType.json;
      request.write(jsonEncode(body));
      final response = await request.close();
      return jsonDecode(await utf8.decoder.bind(response).join()) as Json;
    }

    final code = await agent.local('/pairing/code', method: 'POST');
    final pair = await post('pair', {
      'code': code['code'],
      'controller_name': 'Test controller',
      'permissions': ['system.read'],
    });
    final pending = (await agent.local('/pairing'))['pending'];
    check(pending['name'] == 'Test controller', 'Pending');
    await agent.local(
      '/pairing/${pending['id']}/decision',
      method: 'POST',
      body: {'approve': true},
    );
    final result = await post('pair/claim', {'ticket': pair['ticket']});
    check(result['paired'] == true, 'Pairing');
    await agent.local(
      '/controllers/${result['controller']['id']}',
      method: 'DELETE',
    );
    check((await agent.local('/pairing'))['controllers'].isEmpty, 'Revocation');
    await agent.local('/desktop/stop', method: 'POST');
    check(
      (await agent.local('/desktop/status'))['active'] == false,
      'Screen status',
    );
    stdout.writeln(
      'Dart / packaged agent: configuration, pairing, approvals, revocation and stop passed.',
    );
  } finally {
    phone.close(force: true);
    await agent.stop();
    await temp.delete(recursive: true);
  }
}
