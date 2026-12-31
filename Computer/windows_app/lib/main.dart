import 'dart:async';

import 'package:material_ui/material_ui.dart';

import 'agent.dart';
import 'devices.dart';
import 'graphite.dart';
import 'picar.dart';
import 'settings.dart';
import 'workflow/client.dart';
import 'workflow/page.dart';

void main() => runApp(AivaApp(agent: Agent(), planner: PlannerClient()));

class AivaApp extends StatelessWidget {
  final Agent agent;
  final PlannerClient? planner;
  const AivaApp({super.key, required this.agent, this.planner});

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'AIVA Connect',
    debugShowCheckedModeBanner: false,
    theme: graphiteTheme(),
    home: Dashboard(agent: agent, planner: planner),
  );
}

class Dashboard extends StatefulWidget {
  final Agent agent;
  final PlannerClient? planner;
  const Dashboard({super.key, required this.agent, this.planner});
  @override
  State<Dashboard> createState() => _DashboardState();
}

class _DashboardState extends State<Dashboard> with WidgetsBindingObserver {
  Agent get agent => widget.agent;
  Json? config, pending, session;
  List<Json> phones = [];
  bool online = false, lan = false, busy = false, polling = false;
  Destination current = Destination.overview;
  final scroll = ScrollController();
  final offsets = <Destination, double>{};
  final visited = {Destination.overview};
  late final planner = Planner(widget.planner ?? PlannerClient());
  int settingsVersion = 0;
  bool get scrolled => scroll.hasClients && scroll.offset > 50;
  bool awayFromTop = false;
  void scrollTop([double offset = 0]) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && scroll.hasClients)
        scroll.jumpTo(offset.clamp(0, scroll.position.maxScrollExtent));
    });
    WidgetsBinding.instance.scheduleFrame();
  }

  void navigate(Destination next) {
    if (next == Destination.settings && config == null) return;
    FocusManager.instance.primaryFocus?.unfocus();
    if (scroll.hasClients) offsets[current] = scroll.offset;
    final same = current == next;
    setState(() {
      current = next;
      visited.add(next);
    });
    scrollTop(same ? 0 : offsets[next] ?? 0);
    if (next == Destination.workflow && !planner.ready && !planner.loading)
      planner.perform('snapshot');
  }

  void planChanged() {
    if (mounted) setState(() {});
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && planner.ready) planner.tick();
  }

  int generation = 0;
  String? problem, code;
  Timer? timer, expiry;
  String? pollError;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    scroll.addListener(() {
      if (mounted && awayFromTop != scrolled) {
        setState(() => awayFromTop = scrolled);
      }
    });
    planner.addListener(planChanged);
    if (widget.planner != null)
      WidgetsBinding.instance.addPostFrameCallback((_) async {
        if (!mounted) return;
        if (!planner.loading && !planner.ready)
          await planner.perform('recover');
        if (mounted &&
            current == Destination.workflow &&
            !planner.ready &&
            planner.error == null)
          planner.perform('snapshot');
      });
    agent.onExit = () {
      if (!mounted || busy && !online) return;
      setState(() {
        reset();
        problem =
            'The local agent closed unexpectedly. Start it again to reconnect.';
      });
    };
    timer = Timer.periodic(const Duration(seconds: 2), (_) => refresh());
    run(() => connect(false));
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    planner.dispose();
    scroll.dispose();
    agent.onExit = null;
    timer?.cancel();
    expiry?.cancel();
    unawaited(agent.stop());
    super.dispose();
  }

  void reset() {
    generation++;
    online = lan = false;
    pending = session = null;
    code = pollError = null;
    phones = [];
    expiry?.cancel();
  }

  Future<void> run(Future<void> Function() action) async {
    if (busy) return;
    setState(() {
      busy = true;
      problem = null;
      generation++;
    });
    try {
      await action();
    } catch (error) {
      problem = error.toString().replaceFirst('Exception: ', '');
    } finally {
      if (mounted) {
        setState(() => busy = false);
        await refresh();
      }
    }
  }

  Future<void> connect(bool sharing) async {
    setState(reset);
    try {
      config = await agent.start(sharing);
      online = true;
      lan = sharing;
    } catch (_) {
      config ??= await agent.command('settings');
      rethrow;
    }
  }

  Future<void> refresh() async {
    if (!online || busy || polling) return;
    polling = true;
    final pollGeneration = generation;
    try {
      final results = await Future.wait([
        agent.local('/pairing'),
        agent.local('/desktop/status'),
      ]);
      if (!mounted || pollGeneration != generation) return;
      setState(() {
        pending = results.first['pending'];
        if (pending != null) code = null;
        phones = List<Json>.from(results.first['controllers']);
        session = results.last;
        pollError = null;
      });
    } catch (_) {
      if (mounted && pollGeneration == generation)
        setState(
          () => pollError =
              'Cannot confirm session status. Retry or stop the agent.',
        );
    } finally {
      polling = false;
    }
  }

  Future<void> createCode() async {
    final result = await agent.local('/pairing/code', method: 'POST');
    if (!mounted || !online) return;
    code = result['code'];
    pending = null;
    expiry?.cancel();
    expiry = Timer(Duration(seconds: result['expires_in_seconds']), () {
      if (mounted) setState(() => code = null);
    });
  }

  Future<void> revoke(Json phone) async {
    final revokeGeneration = generation;
    final label = deviceLabel(phone, phones);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Revoke access?'),
        content: Text(
          '$label will have to pair again. Any screen session for this device will end.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Revoke access'),
          ),
        ],
      ),
    );
    if (confirmed == true &&
        mounted &&
        revokeGeneration == generation &&
        phones.any((p) => p['id'] == phone['id']))
      await run(() async {
        await agent.local(
          '/controllers/${Uri.encodeComponent(phone['id'])}',
          method: 'DELETE',
        );
        if (mounted)
          ScaffoldMessenger.of(
            context,
          ).showSnackBar(SnackBar(content: Text('Access revoked for $label.')));
      });
  }

  String scopes(Json item) {
    const labels = {
      'system.read': 'System information',
      'files.read': 'Read files',
      'screen.view': 'View screen',
      'screen.control': 'Control screen',
    };
    final permissions = item['permissions'] as List;
    return permissions.isEmpty
        ? 'No additional permissions'
        : permissions.map((p) => labels[p] ?? p).join('  ·  ');
  }

  Widget pairing(Json request) {
    final approved = request['approved'] == true;
    void decide(bool allow) => run(() async {
      await agent.local(
        '/pairing/${request['id']}/decision',
        method: 'POST',
        body: {'approve': allow},
      );
    });
    return Section(
      approved ? 'Waiting for the phone to finish pairing' : 'Pairing request',
      Icons.phonelink_lock,
      [
        Text(
          request['name'],
          style: const TextStyle(fontWeight: FontWeight.bold),
        ),
        Text(scopes(request)),
        const SizedBox(height: 14),
        Wrap(
          spacing: 12,
          children: [
            if (!approved)
              FilledButton(
                onPressed: busy || pollError != null
                    ? null
                    : () => decide(true),
                child: const Text('Approve'),
              ),
            OutlinedButton(
              onPressed: busy ? null : () => decide(false),
              child: const Text('Decline'),
            ),
          ],
        ),
      ],
      highlighted: true,
    );
  }

  Widget screen() {
    final active = session?['active'] == true;
    final control = session?['control_enabled'] == true;
    final waiting = session?['pending'] == true;
    final sharing = active || waiting;
    String summary = session == null
        ? 'Checking session status…'
        : 'No active session. Windows will ask before sharing.';
    if (waiting) summary = 'A request is waiting for Windows approval.';
    if (active) {
      final end = DateTime.fromMillisecondsSinceEpoch(
        (session!['expires_at'] * 1000).round(),
      );
      summary =
          '${session!['controller_name']} · ${control ? 'View, mouse and keyboard' : 'View only'} · Ends ${TimeOfDay.fromDateTime(end).format(context)}';
    }
    return ScreenStrip(
      summary: pollError ?? summary,
      showStop: sharing || pollError != null,
      onStop: busy
          ? null
          : () => run(() async {
              await agent.local('/desktop/stop', method: 'POST');
            }),
    );
  }

  Widget computer() => LayoutBuilder(
    builder: (context, box) {
      final scaler = MediaQuery.textScalerOf(context);
      final compact = box.maxWidth < 600 || scaler.scale(15) > 20;
      final artWidth = compact ? 0.0 : (box.maxWidth * .57).clamp(0.0, 498.0);
      final detailsWidth = box.maxWidth - artWidth;
      bool fits(String value, TextStyle style, {double inset = 0}) =>
          TextPainter.computeWidth(
            text: TextSpan(
              text: value,
              style: DefaultTextStyle.of(context).style.merge(style),
            ),
            textDirection: Directionality.of(context),
            textScaler: scaler,
          ) <=
          detailsWidth - inset;

      final String name = config?['name'] ?? 'This computer';
      final nameStyle = TextStyle(
        fontSize: compact ? 30 : 40,
        fontWeight: FontWeight.w600,
        color: ink,
        height: 1.2,
      );
      final displayStyle = nameStyle.copyWith(fontFamily: displayFont);
      final String url = online ? config!['url'] : '';
      const addressStyle = TextStyle(
        fontSize: 17,
        color: ink,
        fontWeight: FontWeight.w400,
      );
      final linkStyle = addressStyle.copyWith(
        fontFamily: 'Consolas',
        fontSize: 15,
      );
      const linkPadding = EdgeInsets.symmetric(horizontal: 11, vertical: 8);
      const linkIcon = 18.0, linkGap = 9.0;
      final linkInset = linkPadding.horizontal + linkIcon + linkGap + 2;
      final decoratedAddress =
          online &&
          scaler.scale(15) == 15 &&
          (compact ||
              (fits(url, addressStyle) &&
                  fits(url, linkStyle, inset: linkInset)));
      final details = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            name,
            style:
                compact || (fits(name, nameStyle) && fits(name, displayStyle))
                ? displayStyle
                : nameStyle,
          ),
          const SizedBox(height: 12),
          Text(
            online
                ? (lan
                      ? 'Phone address · HTTPS on private Wi-Fi'
                      : 'Only this PC can connect.\nEnable Wi-Fi to pair a phone.')
                : 'The agent is stopped.',
            style: const TextStyle(
              color: Color(0xffc7c7c7),
              fontSize: 16,
              height: 1.5,
            ),
          ),
          if (decoratedAddress)
            Padding(
              padding: const EdgeInsets.only(top: 16, bottom: 15),
              child: Container(
                padding: linkPadding,
                decoration: shell(color: dock, radius: 9),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.link, size: linkIcon, color: muted),
                    const SizedBox(width: linkGap),
                    Flexible(child: SelectableText(url, style: linkStyle)),
                  ],
                ),
              ),
            )
          else if (online)
            Padding(
              padding: const EdgeInsets.only(top: 20, bottom: 26),
              child: SelectableText(url, style: addressStyle),
            )
          else
            const SizedBox(height: 20),
          Wrap(
            spacing: 12,
            runSpacing: 8,
            children: [
              FilledButton.icon(
                onPressed: busy
                    ? null
                    : () => run(() => connect(online && !lan)),
                icon: Icon(
                  !online
                      ? Icons.play_arrow
                      : lan
                      ? Icons.wifi_off
                      : Icons.wifi,
                ),
                label: Text(
                  !online
                      ? 'Start locally'
                      : lan
                      ? 'Switch to local only'
                      : 'Enable Wi-Fi',
                ),
              ),
              if (online)
                OutlinedButton.icon(
                  icon: const Icon(Icons.stop_circle_outlined),
                  onPressed: busy
                      ? null
                      : () => run(() async {
                          setState(reset);
                          await agent.stop();
                        }),
                  label: const Text('Stop agent'),
                ),
            ],
          ),
          if (online)
            const Padding(
              padding: EdgeInsets.only(top: 20),
              child: Text(
                'Switching modes ends active sessions.\nPaired devices are remembered.',
                style: caption,
              ),
            ),
        ],
      );
      return DecoratedBox(
        decoration: BoxDecoration(
          gradient: compact
              ? null
              : const RadialGradient(
                  center: Alignment(.46, 0),
                  radius: .55,
                  colors: [Color(0xff252525), canvas],
                ),
        ),
        child: Row(
          children: [
            Expanded(
              child: Padding(
                padding: EdgeInsets.symmetric(vertical: compact ? 24 : 30),
                child: details,
              ),
            ),
            if (!compact) SizedBox(width: artWidth, child: const PiCarViewer()),
          ],
        ),
      );
    },
  );

  Widget pairCode() => Padding(
    padding: const EdgeInsets.symmetric(vertical: 20),
    child: ActionRow(
      details: Row(
        children: [
          Container(
            decoration: shell(color: dock, radius: 9),
            padding: const EdgeInsets.all(7),
            child: Image.asset(
              'assets/pair.png',
              width: 22,
              height: 22,
              excludeFromSemantics: true,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Pair a device', style: heading),
                const SizedBox(height: 4),
                if (code != null) ...[
                  SelectableText(
                    code!,
                    style: const TextStyle(
                      fontSize: 32,
                      letterSpacing: 6,
                      fontWeight: FontWeight.bold,
                      color: ink,
                    ),
                  ),
                  const Text('One use · expires in five minutes'),
                ] else
                  const Text(
                    'Generate a one-time code, then review the requested permissions.',
                  ),
              ],
            ),
          ),
        ],
      ),
      action: OutlinedButton.icon(
        icon: const Icon(Icons.add),
        onPressed: busy || pollError != null ? null : () => run(createCode),
        label: Text(code == null ? 'Create pairing code' : 'Replace code'),
      ),
    ),
  );

  Widget overview() => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      computer(),
      if (online) ...[
        const Divider(),
        pairCode(),
        const Divider(),
        const SizedBox(height: 16),
        Row(
          children: [
            const Flexible(child: Text('Paired devices', style: heading)),
            const SizedBox(width: 12),
            tag('${phones.length}'),
          ],
        ),
        const SizedBox(height: 12),
        if (phones.isEmpty)
          panel(const Center(child: Text('No paired devices yet.'))),
        for (final phone in phones)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: panel(
              ActionRow(
                breakpoint: 400,
                details: Row(
                  children: [
                    iconTile(Icons.phone_android_outlined),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(deviceLabel(phone, phones), style: itemTitle),
                          const SizedBox(height: 3),
                          Text(scopes(phone), style: caption),
                        ],
                      ),
                    ),
                  ],
                ),
                action: TextButton(
                  onPressed: busy ? null : () => revoke(phone),
                  child: const Text('Revoke'),
                ),
              ),
              padding: 10,
            ),
          ),
        const SizedBox(height: 17),
      ],
    ],
  );

  Widget destination(Destination d, Widget child) => Visibility(
    key: ValueKey(d),
    visible: d == current,
    maintainState: true,
    child: ExcludeFocus(excluding: d != current, child: child),
  );

  Widget page(double inset) => ConstrainedBox(
    constraints: BoxConstraints(
      maxWidth: current == Destination.settings ? 900 : 1120,
    ),
    child: Padding(
      padding: EdgeInsets.symmetric(horizontal: inset),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (problem != null ||
              pending != null ||
              current != Destination.overview)
            const SizedBox(height: 24),
          if (problem != null)
            Section('Action needed', Icons.info_outline, [
              SelectableText(problem!),
            ], highlighted: true),
          if (pending != null) pairing(pending!),
          destination(Destination.overview, overview()),
          if (visited.contains(Destination.devices))
            destination(
              Destination.devices,
              DevicesPane(
                phones: phones,
                online: online,
                loading: session == null,
                stale: pollError != null,
                code: code,
                create:
                    busy ||
                        pollError != null ||
                        pending != null ||
                        session == null
                    ? null
                    : () => run(createCode),
                openOverview: () => navigate(Destination.overview),
                retry: refresh,
                revoke: busy || pollError != null ? null : revoke,
              ),
            ),
          if (visited.contains(Destination.workflow))
            destination(
              Destination.workflow,
              WorkflowPage(planner: planner, top: () => scrollTop()),
            ),
          if (visited.contains(Destination.settings) && config != null)
            destination(
              Destination.settings,
              SettingsPane(
                key: ValueKey(settingsVersion),
                config: config!,
                busy: busy,
                agent: agent,
                onCertificate: (action) => run(() async {
                  if (lan) await connect(false);
                  config = await agent.command(action);
                }),
                onSave: (data) => run(() async {
                  config = await agent.command('save', data);
                  if (!mounted) return;
                  settingsVersion++;
                  navigate(Destination.overview);
                  await connect(false);
                }),
              ),
            ),
        ],
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final alert = planner.alert;
    final size = MediaQuery.sizeOf(context);
    final inset = size.width < 720 ? 22.0 : 42.0;
    final pinStatus =
        size.height >= 540 && MediaQuery.textScalerOf(context).scale(15) <= 20;
    final status = online
        ? WindowBand(inset: inset, color: dock, child: screen())
        : const SizedBox.shrink();
    final content = Column(children: [if (!pinStatus) status, page(inset)]);
    final footer = WindowBand(
      inset: inset,
      child: const Padding(
        padding: EdgeInsets.symmetric(vertical: 15),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.info_outline, size: 16, color: muted),
            SizedBox(width: 10),
            Flexible(
              child: Text(
                'Closing AIVA stops this agent and ends screen access.',
                style: caption,
              ),
            ),
          ],
        ),
      ),
    );
    return Scaffold(
      backgroundColor: current == Destination.overview
          ? canvas
          : pageBackground,
      body: Column(
        children: [
          Stack(
            children: [
              WindowBand(
                inset: inset,
                child: AppHeader(
                  online: online,
                  lan: lan,
                  busy: busy,
                  current: current,
                  canConfigure: !busy && config != null,
                  navigate: navigate,
                ),
              ),
              if (busy)
                const Positioned(
                  left: 0,
                  right: 0,
                  bottom: 0,
                  child: LinearProgressIndicator(minHeight: 2),
                ),
            ],
          ),
          if (pinStatus) status,
          if (awayFromTop &&
              (pending != null ||
                  problem != null ||
                  (!pinStatus &&
                      (session?['active'] == true ||
                          session?['pending'] == true ||
                          pollError != null))))
            TextButton.icon(
              onPressed: () => scrollTop(),
              icon: const Icon(Icons.arrow_upward),
              label: Text(
                pending != null
                    ? 'Review pairing request'
                    : problem != null
                    ? 'Review error'
                    : 'Review screen access',
              ),
            ),
          if (alert != null)
            WindowBand(
              inset: inset,
              color: raised,
              child: Semantics(
                liveRegion: true,
                child: Row(
                  children: [
                    iconTile(Icons.notifications_active_outlined),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextButton(
                        onPressed: () {
                          planner.openId = alert['id'];
                          navigate(Destination.workflow);
                          scrollTop();
                        },
                        child: Text(
                          'Reminder: ${alert['title']}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: 'Snooze 10 minutes',
                      onPressed: planner.loading
                          ? null
                          : () => planner.perform('snooze', {
                              'id': alert['id'],
                              'occurrence': alert['occurrence'],
                            }),
                      icon: const Icon(Icons.snooze),
                    ),
                    IconButton(
                      tooltip: 'Dismiss reminder',
                      onPressed: planner.loading
                          ? null
                          : () => planner.perform('dismiss', {
                              'id': alert['id'],
                              'occurrence': alert['occurrence'],
                            }),
                      icon: const Icon(Icons.close),
                    ),
                  ],
                ),
              ),
            ),
          Expanded(
            child: LayoutBuilder(
              builder: (context, box) => SingleChildScrollView(
                controller: scroll,
                child: ConstrainedBox(
                  constraints: BoxConstraints(minHeight: box.maxHeight),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [content, footer],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
