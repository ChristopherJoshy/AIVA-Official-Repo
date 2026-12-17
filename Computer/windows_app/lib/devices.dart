import 'package:material_ui/material_ui.dart';

import 'agent.dart';
import 'graphite.dart';

String deviceLabel(Json phone, List<Json> phones) {
  final name = phone['name'] as String;
  final matches = phones.where((p) => p['name'] == name);
  if (matches.length < 2) return name;
  final id = phone['id'] as String;
  for (var suffixLength = 6; suffixLength < id.length; suffixLength += 2) {
    final suffix = id.substring(id.length - suffixLength);
    final matchingIds = matches.where(
      (p) => (p['id'] as String).endsWith(suffix),
    );
    if (matchingIds.length == 1) return '$name · $suffix';
  }
  return '$name · $id';
}

class DevicesPane extends StatefulWidget {
  final List<Json> phones;
  final bool online, stale, loading;
  final String? code;
  final VoidCallback? create;
  final VoidCallback openOverview, retry;
  final ValueChanged<Json>? revoke;
  const DevicesPane({
    super.key,
    required this.phones,
    required this.online,
    required this.stale,
    required this.loading,
    required this.create,
    required this.openOverview,
    required this.retry,
    required this.code,
    required this.revoke,
  });
  @override
  State<DevicesPane> createState() => _DevicesPaneState();
}

class _DevicesPaneState extends State<DevicesPane> {
  String? selected;
  bool detail = false;
  @override
  void didUpdateWidget(DevicesPane oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!widget.phones.any((p) => p['id'] == selected)) {
      selected = widget.phones.firstOrNull?['id'];
      detail = false;
    }
  }

  @override
  void initState() {
    super.initState();
    selected = widget.phones.firstOrNull?['id'];
  }

  static const grants = {
    'system.read': 'System information',
    'files.read': 'Read shared files',
    'screen.view': 'Request screen viewing',
    'screen.control': 'Request mouse and keyboard control',
  };

  String time(num? seconds, {bool relative = false}) {
    if (seconds == null) return 'unavailable';
    final date = DateTime.fromMillisecondsSinceEpoch((seconds * 1000).round());
    final local = MaterialLocalizations.of(context);
    final today = DateUtils.dateOnly(DateTime.now());
    final clock = TimeOfDay.fromDateTime(date).format(context);
    if (relative && DateUtils.isSameDay(date, today)) return 'today at $clock';
    if (relative &&
        DateUtils.isSameDay(
          date,
          DateTime(today.year, today.month, today.day - 1),
        ))
      return 'yesterday at $clock';
    return '${local.formatMediumDate(date)} ${date.year}  ·  $clock';
  }

  Widget permissions(Json phone) {
    final scopes = List<String>.from(phone['permissions']);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          deviceLabel(phone, widget.phones),
          style: heading.copyWith(fontSize: 21),
        ),
        const SizedBox(height: 6),
        Text('Paired ${time(phone['paired_at'])}'),
        space,
        const Divider(),
        space,
        subheading(Icons.lock_outline, 'Permissions'),
        gap,
        for (final scope in {...grants.keys, ...scopes})
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 7),
            child: Row(
              children: [
                Expanded(child: Text(grants[scope] ?? scope, style: whiteText)),
                const SizedBox(width: 12),
                Text(
                  scopes.contains(scope) ? 'Allowed' : 'Not granted',
                  style: TextStyle(
                    color: scopes.contains(scope) ? ink : muted,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
        space,
        const Text('Windows asks again for each screen session.'),
        space,
        const Divider(),
        space,
        ActionRow(
          breakpoint: 420,
          details: const Text(
            'To change permissions, revoke access and pair this device again.',
          ),
          action: OutlinedButton(
            onPressed: widget.revoke == null
                ? null
                : () => widget.revoke!(phone),
            child: const Text('Revoke access'),
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final wide = widePane(context, box);
      final phones = widget.phones;
      final chosen = phones.where((p) => p['id'] == selected).firstOrNull;
      final active = wide || detail ? chosen : null;
      final list = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 12,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              const Icon(Icons.devices_outlined, size: 21, color: ink),
              const Text('Paired devices', style: heading),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 2,
                ),
                decoration: BoxDecoration(
                  color: const Color(0xff303030),
                  borderRadius: BorderRadius.circular(15),
                ),
                child: Text(
                  '${phones.length}',
                  style: const TextStyle(
                    color: ink,
                    fontWeight: FontWeight.w600,
                    fontSize: 13,
                  ),
                ),
              ),
            ],
          ),
          space,
          for (final p in phones)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: SelectRow(
                selected: active == p,
                onTap: () => setState(() {
                  selected = p['id'];
                  detail = true;
                }),
                leading: const Icon(Icons.devices_outlined, size: 24),
                title: deviceLabel(p, phones),
                subtitle:
                    'Last seen ${time(p['last_seen_at'], relative: true)}',
              ),
            ),
          gap,
          const Divider(),
          gap,
          const Text(
            'Last seen is the most recent recorded contact. It does not indicate a live connection.',
          ),
        ],
      );
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ActionRow(
            details: const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Devices & Access', style: pageTitle),
                SizedBox(height: 8),
                Text('Review which devices can access this computer.'),
              ],
            ),
            action: widget.online
                ? OutlinedButton.icon(
                    onPressed: widget.create,
                    icon: const Icon(Icons.add),
                    label: Text(
                      widget.code == null
                          ? 'Create pairing code'
                          : 'Replace code',
                    ),
                  )
                : OutlinedButton(
                    onPressed: widget.openOverview,
                    child: const Text('Open Overview'),
                  ),
          ),
          if (widget.code != null) ...[
            gap,
            SelectableText(
              widget.code!,
              style: const TextStyle(
                fontSize: 30,
                letterSpacing: 6,
                fontWeight: FontWeight.bold,
                color: ink,
              ),
            ),
            const Text(
              'One use · expires in five minutes. Use private Wi-Fi to pair a phone.',
            ),
          ],
          space,
          const Divider(),
          const SizedBox(height: 30),
          if (widget.stale) ...[
            ActionRow(
              details: const Text(
                'Cannot confirm current access. Any devices shown are from the last successful check.',
              ),
              action: OutlinedButton(
                onPressed: widget.retry,
                child: const Text('Retry'),
              ),
            ),
            gap,
          ],
          if (!widget.online)
            const Text('Start the agent in Overview to review access.')
          else if (widget.loading && !widget.stale)
            const Text('Checking paired devices…')
          else if (phones.isNotEmpty)
            TwoPanes(
              wide: wide,
              showDetail: detail && chosen != null,
              back: () => setState(() => detail = false),
              list: list,
              ratio: .42,
              detail: active == null
                  ? const SizedBox.shrink()
                  : permissions(active),
            )
          else if (!widget.stale) ...[
            subheading(Icons.devices_outlined, 'No paired devices yet'),
            gap,
            const Text(
              'Enable private Wi-Fi from Overview, create a code and enter it on your phone. Review the request on this PC before approving.',
            ),
          ],
          space,
        ],
      );
    },
  );
}
