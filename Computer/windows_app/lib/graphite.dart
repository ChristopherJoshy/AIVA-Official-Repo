import 'package:material_ui/material_ui.dart';

const canvas = Color(0xff141414);
const chrome = Color(0xff101010);
const raised = Color(0xff202020);
const ink = Color(0xfff5f5f5);
const muted = Color(0xffb8b8b8);
const rule = Color(0xff373737);
const heading = TextStyle(
  fontSize: 19,
  fontWeight: FontWeight.w600,
  color: ink,
);
const caption = TextStyle(
  fontSize: 13.5,
  height: 1.55,
  color: Color(0xffaaaaaa),
);

ThemeData graphiteTheme() {
  const colors = ColorScheme.dark(
    primary: ink,
    onPrimary: chrome,
    secondary: ink,
    onSecondary: chrome,
    surface: canvas,
    onSurface: ink,
    onSurfaceVariant: muted,
    surfaceContainer: raised,
    surfaceContainerHigh: raised,
    surfaceContainerHighest: rule,
    surfaceTint: Colors.transparent,
    outline: Color(0xff888888),
    outlineVariant: rule,
    error: ink,
  );
  const shape = RoundedRectangleBorder(
    borderRadius: BorderRadius.all(Radius.circular(10)),
  );
  const action = TextStyle(
    fontSize: 15,
    fontWeight: FontWeight.w500,
    letterSpacing: 0,
  );
  final theme = ThemeData(colorScheme: colors, fontFamily: 'Segoe UI');
  return theme.copyWith(
    scaffoldBackgroundColor: canvas,
    textTheme: theme.textTheme.copyWith(
      bodyMedium: const TextStyle(
        fontFamily: 'Segoe UI',
        fontSize: 14.5,
        height: 1.5,
        color: muted,
      ),
    ),
    dividerTheme: const DividerThemeData(color: rule, thickness: 1, space: 1),
    inputDecorationTheme: const InputDecorationTheme(
      filled: true,
      fillColor: raised,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.all(Radius.circular(9)),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        shape: shape,
        textStyle: action.copyWith(fontWeight: FontWeight.w600),
        visualDensity: VisualDensity.standard,
        minimumSize: const Size(88, 45),
        padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 12),
        iconSize: 20,
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: ink,
        backgroundColor: raised,
        shape: shape,
        visualDensity: VisualDensity.standard,
        minimumSize: const Size(88, 44),
        iconSize: 20,
        textStyle: action,
        padding: const EdgeInsets.symmetric(horizontal: 19, vertical: 12),
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: ink,
        shape: shape,
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 10),
        textStyle: action,
        iconSize: 21,
      ),
    ),
    textSelectionTheme: const TextSelectionThemeData(
      selectionColor: Colors.white30,
      cursorColor: ink,
    ),
  );
}

class Section extends StatelessWidget {
  final String title;
  final IconData icon;
  final List<Widget> children;
  final bool highlighted;
  const Section(
    this.title,
    this.icon,
    this.children, {
    super.key,
    this.highlighted = false,
  });

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 24),
    padding: highlighted
        ? const EdgeInsets.all(20)
        : const EdgeInsets.only(bottom: 24),
    decoration: highlighted
        ? BoxDecoration(
            color: raised,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: Colors.white38),
          )
        : const BoxDecoration(
            border: Border(bottom: BorderSide(color: rule)),
          ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Icon(icon, color: ink),
            const SizedBox(width: 12),
            Expanded(child: Text(title, style: heading)),
          ],
        ),
        const SizedBox(height: 18),
        ...children,
      ],
    ),
  );
}

class ActionRow extends StatelessWidget {
  final Widget details, action;
  final double breakpoint;
  const ActionRow({
    super.key,
    required this.details,
    required this.action,
    this.breakpoint = 600,
  });

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final stacked =
          box.maxWidth <
          breakpoint * MediaQuery.textScalerOf(context).scale(15) / 15;
      if (stacked)
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [details, const SizedBox(height: 14), action],
        );
      return Row(
        children: [
          Expanded(child: details),
          const SizedBox(width: 16),
          action,
        ],
      );
    },
  );
}

enum Destination {
  overview('Overview'),
  workflow('My Workflow'),
  devices('Devices & Access'),
  settings('Settings');

  final String label;
  const Destination(this.label);
}

class PageLink extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback? onTap;
  const PageLink(this.label, this.selected, this.onTap, {super.key});

  @override
  Widget build(BuildContext context) => Semantics(
    selected: selected,
    child: TextButton(
      onPressed: onTap,
      style: TextButton.styleFrom(
        minimumSize: const Size(44, 44),
        padding: EdgeInsets.zero,
        foregroundColor: selected ? ink : muted,
      ),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 11),
        decoration: BoxDecoration(
          border: Border(
            bottom: BorderSide(
              width: 2,
              color: selected ? ink : Colors.transparent,
            ),
          ),
        ),
        child: Text(label, style: const TextStyle(fontWeight: FontWeight.w600)),
      ),
    ),
  );
}

class AppHeader extends StatelessWidget {
  final bool online, lan, busy, canConfigure;
  final Destination current;
  final ValueChanged<Destination> navigate;
  const AppHeader({
    super.key,
    required this.online,
    required this.lan,
    required this.busy,
    required this.current,
    required this.navigate,
    required this.canConfigure,
  });

  @override
  Widget build(BuildContext context) {
    final status = online
        ? (lan ? 'Wi-Fi enabled' : 'Local only')
        : busy
        ? 'Connecting…'
        : 'Stopped';
    final width = MediaQuery.sizeOf(context).width;
    final textSize = MediaQuery.textScalerOf(context).scale(15);
    final compact = width.clamp(0, 1120) < textSize * 55 + 84;
    final small = width < textSize * 30 + 60;
    final back = compact && current == Destination.settings;
    final target = back ? Destination.overview : Destination.settings;
    final actionIcon = Icon(back ? Icons.arrow_back : Icons.settings_outlined);
    final onPressed = canConfigure ? () => navigate(target) : null;
    final settingsSelected = current == Destination.settings && !back;
    return Container(
      constraints: const BoxConstraints(minHeight: 75),
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Wrap(
        alignment: WrapAlignment.spaceBetween,
        runAlignment: WrapAlignment.center,
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: 16,
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (compact)
                PopupMenuButton<Destination>(
                  tooltip: 'Navigate',
                  icon: const Icon(Icons.menu),
                  initialValue: current,
                  onSelected: navigate,
                  itemBuilder: (context) => [
                    for (final d in Destination.values)
                      PopupMenuItem(
                        value: d,
                        enabled: d != Destination.settings || canConfigure,
                        child: Text(d.label),
                      ),
                  ],
                ),
              if (!small)
                Image.asset(
                  'assets/hub.png',
                  width: 32,
                  height: 32,
                  excludeFromSemantics: true,
                ),
              if (!small) const SizedBox(width: 12),
              if (!small)
                const Flexible(
                  child: Text(
                    'AIVA Connect',
                    style: TextStyle(
                      color: ink,
                      fontWeight: FontWeight.w600,
                      fontSize: 21,
                    ),
                  ),
                ),
            ],
          ),
          if (!compact)
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                for (final d in Destination.values)
                  if (d != Destination.settings) ...[
                    if (d != Destination.overview) const SizedBox(width: 39),
                    PageLink(d.label, current == d, () => navigate(d)),
                  ],
              ],
            ),
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                online ? Icons.circle : Icons.circle_outlined,
                size: 8,
                color: ink,
              ),
              const SizedBox(width: 10),
              Flexible(
                child: Text(
                  status,
                  style: const TextStyle(fontSize: 15, color: ink),
                ),
              ),
              Container(
                width: 1,
                height: 22,
                color: rule,
                margin: const EdgeInsets.only(left: 24, right: 14),
              ),
              if (small)
                IconButton(
                  tooltip: target.label,
                  onPressed: onPressed,
                  icon: actionIcon,
                )
              else
                Semantics(
                  selected: settingsSelected,
                  child: TextButton.icon(
                    onPressed: onPressed,
                    icon: actionIcon,
                    label: Text(
                      target.label,
                      style: TextStyle(
                        decoration: settingsSelected
                            ? TextDecoration.underline
                            : TextDecoration.none,
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

const pageTitle = TextStyle(
  fontSize: 30,
  fontWeight: FontWeight.w600,
  color: ink,
  height: 1.25,
);
const itemTitle = TextStyle(
  fontSize: 16,
  fontWeight: FontWeight.w600,
  color: ink,
);
const whiteText = TextStyle(color: ink);
const gap = SizedBox(height: 16);
const space = SizedBox(height: 24);

Widget subheading(IconData icon, String value) => Row(
  children: [
    Icon(icon, size: 20, color: ink),
    const SizedBox(width: 14),
    Flexible(child: Text(value, style: heading)),
  ],
);

bool widePane(BuildContext context, BoxConstraints box) =>
    box.maxWidth >= 820 && MediaQuery.textScalerOf(context).scale(15) <= 20;

class TwoPanes extends StatelessWidget {
  final Widget list, detail;
  final bool wide, showDetail;
  final VoidCallback back;
  final double ratio;
  const TwoPanes({
    super.key,
    required this.list,
    required this.detail,
    required this.wide,
    required this.showDetail,
    required this.back,
    this.ratio = .57,
  });
  @override
  Widget build(BuildContext context) {
    if (!wide)
      return !showDetail
          ? list
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                TextButton.icon(
                  onPressed: back,
                  icon: const Icon(Icons.arrow_back),
                  label: const Text('Back'),
                ),
                gap,
                detail,
              ],
            );
    return LayoutBuilder(
      builder: (context, box) {
        final width = (box.maxWidth - 60) * ratio;
        return Stack(
          children: [
            Positioned(
              left: width + 29,
              top: 0,
              bottom: 0,
              child: Container(width: 1, color: rule),
            ),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(width: width, child: list),
                const SizedBox(width: 60),
                Expanded(child: detail),
              ],
            ),
          ],
        );
      },
    );
  }
}

class SelectRow extends StatelessWidget {
  final bool selected;
  final VoidCallback onTap;
  final Widget leading;
  final String title, subtitle;
  final bool subdued;
  const SelectRow({
    super.key,
    required this.selected,
    required this.onTap,
    required this.leading,
    required this.title,
    required this.subtitle,
    this.subdued = false,
  });
  @override
  Widget build(BuildContext context) => Semantics(
    selected: selected,
    child: Material(
      color: selected ? raised : Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(9),
        side: BorderSide(
          color: selected ? const Color(0xff484848) : Colors.transparent,
        ),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(9),
        onTap: onTap,
        child: Row(
          children: [
            Container(
              height: 42,
              width: 3,
              decoration: BoxDecoration(
                color: selected ? ink : Colors.transparent,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
            const SizedBox(width: 14),
            leading,
            const SizedBox(width: 12),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 15),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: itemTitle.copyWith(color: subdued ? muted : ink),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      subtitle,
                      style: const TextStyle(fontSize: 14, color: muted),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(width: 6),
            const Icon(Icons.chevron_right, size: 19, color: muted),
            const SizedBox(width: 14),
          ],
        ),
      ),
    ),
  );
}

Widget property(String label, String value, {bool bright = true}) => Padding(
  padding: const EdgeInsets.symmetric(vertical: 6),
  child: Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(label),
      const SizedBox(width: 12),
      Expanded(
        child: Text(
          value,
          textAlign: TextAlign.end,
          style: TextStyle(
            color: bright ? ink : muted,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
    ],
  ),
);

class ScreenStrip extends StatelessWidget {
  final String summary;
  final bool showStop;
  final VoidCallback? onStop;
  const ScreenStrip({
    super.key,
    required this.summary,
    required this.showStop,
    required this.onStop,
  });

  @override
  Widget build(BuildContext context) {
    final title = Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        const Icon(Icons.desktop_windows_outlined, size: 20, color: muted),
        const SizedBox(width: 16),
        const Text(
          'Screen access',
          style: TextStyle(fontWeight: FontWeight.w600, color: ink),
        ),
      ],
    );
    final details = Semantics(
      liveRegion: true,
      child: Text(summary, style: TextStyle(color: showStop ? ink : muted)),
    );
    final content = LayoutBuilder(
      builder: (context, box) {
        if (box.maxWidth < MediaQuery.textScalerOf(context).scale(14.5) * 40) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [title, const SizedBox(height: 4), details],
          );
        }
        return Row(
          children: [
            title,
            Container(
              height: 18,
              width: 1,
              margin: const EdgeInsets.symmetric(horizontal: 20),
              color: rule,
            ),
            Expanded(child: details),
          ],
        );
      },
    );
    return Container(
      constraints: const BoxConstraints(minHeight: 54),
      alignment: Alignment.centerLeft,
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: showStop
          ? ActionRow(
              details: content,
              action: FilledButton.icon(
                onPressed: onStop,
                icon: const Icon(Icons.stop_circle_outlined),
                label: const Text('Stop screen access'),
              ),
            )
          : content,
    );
  }
}

class WindowBand extends StatelessWidget {
  final Color color;
  final Widget child;
  final double inset;
  const WindowBand({
    super.key,
    required this.child,
    required this.inset,
    this.color = chrome,
  });

  @override
  Widget build(BuildContext context) => Container(
    alignment: Alignment.center,
    decoration: BoxDecoration(
      color: color,
      border: const Border.symmetric(
        horizontal: BorderSide(color: Color(0xff2d2d2d), width: 0.5),
      ),
    ),
    child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 1120),
      child: Padding(
        padding: EdgeInsets.symmetric(horizontal: inset),
        child: SizedBox(width: double.infinity, child: child),
      ),
    ),
  );
}
