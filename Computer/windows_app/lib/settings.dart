import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import 'agent.dart';
import 'graphite.dart';

class SettingsPane extends StatefulWidget {
  final Json config;
  final Agent agent;
  final bool busy;
  final ValueChanged<String> onCertificate;
  final ValueChanged<Json> onSave;
  const SettingsPane({
    super.key,
    required this.config,
    required this.busy,
    required this.agent,
    required this.onCertificate,
    required this.onSave,
  });

  @override
  State<SettingsPane> createState() => _SettingsPaneState();
}

class _SettingsPaneState extends State<SettingsPane> {
  late final name = TextEditingController(text: widget.config['name']);
  late final port = TextEditingController(
    text: widget.config['port'].toString(),
  );
  late final roots = List<String>.from(widget.config['roots']);
  bool picking = false;

  @override
  void dispose() {
    name.dispose();
    port.dispose();
    super.dispose();
  }

  Future<void> pick() async {
    setState(() => picking = true);
    try {
      final folder = (await widget.agent.command('folder'))['path'] as String?;
      if (mounted && folder != null && !roots.contains(folder))
        setState(() => roots.add(folder));
    } catch (error) {
      if (mounted)
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.toString())));
    } finally {
      if (mounted) setState(() => picking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ca = widget.config['ca'] as String?;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text(
          'Settings',
          style: TextStyle(
            fontSize: 30,
            fontWeight: FontWeight.w600,
            color: ink,
          ),
        ),
        const SizedBox(height: 20),
        Section('Computer', Icons.laptop_windows, [
          TextField(
            controller: name,
            enabled: !widget.busy,
            maxLength: 64,
            decoration: const InputDecoration(labelText: 'Display name'),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: port,
            enabled: !widget.busy,
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            maxLength: 5,
            decoration: const InputDecoration(
              labelText: 'Agent port',
              helperText: 'Default: 8765',
            ),
          ),
        ]),
        Section('Read-only folders', Icons.folder_outlined, [
          const Text(
            'Only devices with file permission can read selected folders. Remove all folders to turn off file sharing.',
          ),
          for (final root in roots)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(root),
              trailing: IconButton(
                tooltip: 'Remove folder',
                onPressed: widget.busy
                    ? null
                    : () => setState(() => roots.remove(root)),
                icon: const Icon(Icons.remove_circle_outline),
              ),
            ),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              onPressed: widget.busy || picking ? null : pick,
              icon: const Icon(Icons.create_new_folder_outlined),
              label: const Text('Choose folder'),
            ),
          ),
          const SizedBox(height: 12),
          const Text(
            'Saving restarts in local-only mode and ends current sessions.',
            style: TextStyle(color: muted),
          ),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: widget.busy || picking
                ? null
                : () => widget.onSave({
                    'name': name.text,
                    'port': int.tryParse(port.text) ?? 0,
                    'roots': roots,
                  }),
            child: const Text('Save and restart'),
          ),
        ]),
        Section('Wi-Fi and HTTPS', Icons.shield_outlined, [
          const Text(
            'Use a trusted Private Wi-Fi network. Allow only the phone’s IP through Windows Firewall on the agent port. AIVA does not change firewall rules.',
          ),
          const SizedBox(height: 12),
          if (ca != null) ...[
            const Text(
              'Trust only this public CA certificate on your phone. Never copy private keys.',
            ),
            SelectableText(
              ca,
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 12),
            const Text(
              'Refresh after a Wi-Fi address change. Refreshing stops Wi-Fi access and keeps the same CA.',
            ),
          ] else
            const Text('Create a local certificate before enabling Wi-Fi.'),
          const SizedBox(height: 12),
          OutlinedButton(
            onPressed: widget.busy
                ? null
                : () => widget.onCertificate(ca == null ? 'create' : 'refresh'),
            child: Text(
              ca == null
                  ? 'Create HTTPS certificates'
                  : 'Refresh server certificate',
            ),
          ),
        ]),
      ],
    );
  }
}
