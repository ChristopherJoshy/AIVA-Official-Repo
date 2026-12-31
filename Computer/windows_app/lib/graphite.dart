import 'package:material_ui/material_ui.dart';

const canvas = Color(0xff141414);
const chrome = Color(0xff101010);
const ink = Color(0xfff5f5f5);
const muted = Color(0xffb8b8b8);
const pageBackground = Color(0xff121212);
const dock = Color(0xff171717);
const surface = Color(0xff1d1d1d);
const raised = Color(0xff262626);
const rule = Color(0xff363636);
const foreground = Color(0xfff3f3f3);
const secondary = Color(0xffb1b1b1);
const focusRing = Color(0xfffafafa);
const displayFont = 'Pixelify Sans';
const heading = TextStyle(
  fontFamily: displayFont,
  fontSize: 21,
  fontWeight: FontWeight.w600,
  color: foreground,
  height: 1.2,
);
const caption = TextStyle(fontSize: 13.5, height: 1.55, color: secondary);

BoxDecoration shell({
  Color color = surface,
  Color border = rule,
  double radius = 12,
}) => BoxDecoration(
  color: color,
  border: Border.all(color: border),
  borderRadius: BorderRadius.circular(radius),
);

Widget panel(Widget child, {double padding = 16}) => Container(
  decoration: shell(),
  padding: EdgeInsets.all(padding),
  child: child,
);

Widget tag(String text, {bool strong = false}) => Container(
  decoration: shell(
    color: strong ? raised : dock,
    border: strong ? const Color(0xff686868) : rule,
    radius: 32,
  ),
  padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
  child: Text(
    text,
    style: TextStyle(
      fontFamily: displayFont,
      fontSize: 14,
      height: 1.25,
      color: strong ? foreground : secondary,
      fontWeight: FontWeight.w500,
    ),
  ),
);

Widget iconTile(IconData icon) => Container(
  width: 38,
  height: 38,
  decoration: shell(color: dock, radius: 9),
  child: Icon(icon, size: 20, color: foreground),
);

BorderSide? _focus(Set<WidgetState> states) =>
    states.contains(WidgetState.focused)
    ? const BorderSide(color: focusRing, width: 2)
    : null;

ThemeData graphiteTheme() {
  const colors = ColorScheme.dark(
    primary: Color(0xffededed),
    onPrimary: chrome,
    secondary: ink,
    onSecondary: chrome,
    surface: pageBackground,
    onSurface: foreground,
    onSurfaceVariant: muted,
    surfaceContainerLow: dock,
    surfaceContainer: raised,
    surfaceContainerHigh: raised,
    surfaceContainerHighest: rule,
    surfaceTint: Colors.transparent,
    outline: Color(0xff888888),
    outlineVariant: rule,
    error: foreground,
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
    scaffoldBackgroundColor: pageBackground,
    focusColor: Colors.white24,
    hoverColor: Colors.white10,
    textTheme: theme.textTheme.copyWith(
      bodyMedium: const TextStyle(
        fontFamily: 'Segoe UI',
        fontSize: 14.5,
        height: 1.5,
        color: secondary,
      ),
    ),
    dividerTheme: const DividerThemeData(color: rule, thickness: 1, space: 1),
    inputDecorationTheme: const InputDecorationTheme(
      filled: true,
      fillColor: surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 15, vertical: 15),
      enabledBorder: OutlineInputBorder(
        borderSide: BorderSide(color: Color(0xff767676)),
        borderRadius: BorderRadius.all(Radius.circular(10)),
      ),
      focusedBorder: OutlineInputBorder(
        borderSide: BorderSide(color: focusRing, width: 2),
        borderRadius: BorderRadius.all(Radius.circular(10)),
      ),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.all(Radius.circular(10)),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style:
          FilledButton.styleFrom(
            shape: shape,
            textStyle: action.copyWith(fontWeight: FontWeight.w600),
            visualDensity: VisualDensity.standard,
            minimumSize: const Size(88, 45),
            padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 12),
            iconSize: 20,
            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          ).copyWith(
            side: WidgetStateProperty.resolveWith(_focus),
            backgroundColor: WidgetStateProperty.resolveWith((states) {
              if (states.contains(WidgetState.disabled)) return null;
              if (states.contains(WidgetState.focused))
                return const Color(0xffaeaeae);
              if (states.contains(WidgetState.hovered))
                return const Color(0xffcccccc);
              return colors.primary;
            }),
          ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style:
          OutlinedButton.styleFrom(
            foregroundColor: ink,
            backgroundColor: surface,
            shape: shape,
            visualDensity: VisualDensity.standard,
            minimumSize: const Size(88, 44),
            iconSize: 20,
            textStyle: action,
            padding: const EdgeInsets.symmetric(horizontal: 19, vertical: 12),
            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          ).copyWith(
            side: WidgetStateProperty.resolveWith(
              (states) =>
                  _focus(states) ??
                  (states.contains(WidgetState.disabled)
                      ? null
                      : const BorderSide(color: Color(0xff777777))),
            ),
          ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: ink,
        shape: shape,
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 10),
        textStyle: action,
        iconSize: 21,
      ).copyWith(side: WidgetStateProperty.resolveWith(_focus)),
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
            if (highlighted) Icon(icon, color: ink) else iconTile(icon),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                title,
                style: highlighted
                    ? const TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w600,
                        color: ink,
                      )
                    : heading,
              ),
            ),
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
  overview('Overview', Icons.home_outlined),
  workflow('My Workflow', Icons.checklist_rounded),
  devices('Devices & Access', Icons.devices_outlined),
  settings('Settings', Icons.settings_outlined);

  final String label;
  final IconData icon;
  const Destination(this.label, this.icon);
}

class PageLink extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback? onTap;
  final IconData? icon;
  const PageLink(this.label, this.selected, this.onTap, {super.key, this.icon});

  @override
  Widget build(BuildContext context) {
    final duration = MediaQuery.disableAnimationsOf(context)
        ? Duration.zero
        : const Duration(milliseconds: 150);
    final width = MediaQuery.sizeOf(context).width;
    final compact = width < 720;
    final color = selected ? pageBackground : secondary;
    return Semantics(
      selected: selected,
      child: AnimatedContainer(
        duration: duration,
        curve: Curves.easeOut,
        decoration: BoxDecoration(
          color: selected ? foreground : Colors.transparent,
          borderRadius: BorderRadius.circular(9),
        ),
        child: TextButton(
          onPressed: onTap,
          style:
              TextButton.styleFrom(
                minimumSize: const Size(44, 44),
                visualDensity: VisualDensity.standard,
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                padding: EdgeInsets.symmetric(
                  horizontal: width < 980 ? 8 : 11,
                  vertical: 7,
                ),
                foregroundColor: color,
                disabledForegroundColor: selected
                    ? const Color(0xff505050)
                    : const Color(0xff949494),
                iconSize: 17,
                animationDuration: duration,
                textStyle: const TextStyle(
                  fontSize: 15.5,
                  fontFamily: displayFont,
                  fontWeight: FontWeight.w500,
                ),
              ).copyWith(
                side: WidgetStateProperty.resolveWith(
                  (states) => states.contains(WidgetState.focused)
                      ? BorderSide(
                          color: selected ? chrome : focusRing,
                          width: 2,
                        )
                      : null,
                ),
              ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null && !compact) ...[
                Icon(icon),
                const SizedBox(width: 7),
              ],
              Flexible(child: Text(label)),
            ],
          ),
        ),
      ),
    );
  }
}

Widget segments(List<PageLink> links) => Container(
  padding: const EdgeInsets.all(4),
  decoration: shell(color: dock, radius: 14),
  child: Wrap(spacing: 2, runSpacing: 2, children: links),
);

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
    final withIcons = width.clamp(0, 1120) >= textSize * 56 + 120;
    final small = width < textSize * 30 + 60;
    final back = compact && current == Destination.settings;
    final target = back ? Destination.overview : Destination.settings;
    final actionIcon = Icon(back ? Icons.arrow_back : target.icon);
    final onPressed = canConfigure ? () => navigate(target) : null;
    final settingsSelected = current == Destination.settings && !back;
    return Container(
      constraints: const BoxConstraints(minHeight: 75),
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Wrap(
        alignment: WrapAlignment.spaceBetween,
        runAlignment: WrapAlignment.center,
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: 8,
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
                  width: 27,
                  height: 27,
                  excludeFromSemantics: true,
                ),
              if (!small) const SizedBox(width: 9),
              if (!small)
                const Flexible(
                  child: Text(
                    'AIVA Connect',
                    style: TextStyle(
                      color: ink,
                      fontFamily: displayFont,
                      fontWeight: FontWeight.w700,
                      fontSize: 23,
                      height: 1.15,
                      letterSpacing: -.6,
                    ),
                  ),
                ),
            ],
          ),
          if (!compact)
            segments([
              for (final d in Destination.values.where(
                (d) => d != Destination.settings,
              ))
                PageLink(
                  d.label,
                  current == d,
                  () => navigate(d),
                  icon: withIcons ? d.icon : null,
                ),
            ]),
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Flexible(
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 6,
                  ),
                  decoration: shell(color: dock, radius: 30),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        online ? Icons.circle : Icons.circle_outlined,
                        size: 7,
                        color: ink,
                      ),
                      const SizedBox(width: 7),
                      Flexible(
                        child: Text(
                          status,
                          style: const TextStyle(
                            fontSize: 14,
                            fontFamily: displayFont,
                            color: foreground,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 8),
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
                    style: TextButton.styleFrom(
                      backgroundColor: settingsSelected
                          ? raised
                          : Colors.transparent,
                      textStyle: const TextStyle(
                        fontFamily: displayFont,
                        fontSize: 15.5,
                        fontWeight: FontWeight.w500,
                      ),
                      iconSize: 18,
                    ),
                    icon: actionIcon,
                    label: Text(target.label),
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
  fontFamily: displayFont,
  fontSize: 32,
  fontWeight: FontWeight.w600,
  color: foreground,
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
  final Widget? badge;
  const SelectRow({
    super.key,
    required this.selected,
    required this.onTap,
    required this.leading,
    required this.title,
    required this.subtitle,
    this.subdued = false,
    this.badge,
  });
  @override
  Widget build(BuildContext context) => Semantics(
    selected: selected,
    child: Material(
      color: selected ? raised : surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(color: selected ? const Color(0xff777777) : rule),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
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
            const SizedBox(width: 10),
            leading,
            const SizedBox(width: 12),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: 8,
                      runSpacing: 3,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(
                          title,
                          style: itemTitle.copyWith(
                            color: subdued ? muted : ink,
                          ),
                        ),
                        if (badge != null) badge!,
                      ],
                    ),
                    if (subtitle.isNotEmpty) ...[
                      const SizedBox(height: 3),
                      Text(
                        subtitle,
                        style: const TextStyle(fontSize: 14, color: muted),
                      ),
                    ],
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
