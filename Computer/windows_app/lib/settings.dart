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

  Widget computerFields() => LayoutBuilder(
    builder: (context, box) {
      final scale = MediaQuery.textScalerOf(context).scale(15) / 15;
      final stacked = box.maxWidth < 560 * scale;
      final portWidth = stacked ? box.maxWidth : 208 * scale;
      const spacing = 16.0;
      return Wrap(
        spacing: spacing,
        runSpacing: spacing,
        children: [
          SizedBox(
            width: stacked ? box.maxWidth : box.maxWidth - portWidth - spacing,
            child: TextField(
              controller: name,
              enabled: !widget.busy,
              maxLength: 64,
              decoration: const InputDecoration(labelText: 'Display name'),
            ),
          ),
          SizedBox(
            width: portWidth,
            child: TextField(
              controller: port,
              enabled: !widget.busy,
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              maxLength: 5,
              decoration: const InputDecoration(
                labelText: 'Agent port',
                helperText: 'Default: 8765',
                helperMaxLines: 2,
              ),
            ),
          ),
        ],
      );
    },
  );

  @override
  Widget build(BuildContext context) {
    final ca = widget.config['ca'] as String?;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text('Settings', style: pageTitle),
        space,
        Section('Computer', Icons.laptop_windows, [computerFields()]),
        Section('Read-only folders', Icons.folder_outlined, [
          const Text(
            'Only devices with file permission can read selected folders. Remove all folders to turn off file sharing.',
          ),
          const SizedBox(height: 12),
          for (final root in roots)
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.folder_outlined, color: muted),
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
          gap,
          panel(
            Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 16,
              runSpacing: 12,
              children: [
                const Text(
                  'Saving restarts in local-only mode and ends current sessions.',
                  style: whiteText,
                ),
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
              ],
            ),
          ),
        ]),
        Section('Wi-Fi and HTTPS', Icons.shield_outlined, [
          const Text(
            'Use a trusted Private Wi-Fi network. Allow only the phone’s IP through Windows Firewall on the agent port. AIVA does not change firewall rules.',
          ),
          gap,
          if (ca != null) ...[
            const Text(
              'Trust only this public CA certificate on your phone. Never copy private keys.',
            ),
            const SizedBox(height: 8),
            panel(
              SelectableText(
                ca,
                style: const TextStyle(color: ink, fontWeight: FontWeight.w600),
              ),
              padding: 12,
            ),
            gap,
            const Text(
              'Refresh after a Wi-Fi address change. Refreshing stops Wi-Fi access and keeps the same CA.',
            ),
          ] else
            const Text('Create a local certificate before enabling Wi-Fi.'),
          gap,
          Align(
            alignment: Alignment.centerLeft,
            child: OutlinedButton(
              onPressed: widget.busy
                  ? null
                  : () =>
                        widget.onCertificate(ca == null ? 'create' : 'refresh'),
              child: Text(
                ca == null
                    ? 'Create HTTPS certificates'
                    : 'Refresh server certificate',
              ),
            ),
          ),
        ]),
      ],
    );
  }
}
