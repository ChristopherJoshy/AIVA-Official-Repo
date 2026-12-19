import 'dart:ffi';
import 'dart:math';

import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'graphite.dart';

typedef ShowPose = int Function(double, double, double, double, double);

ShowPose? _nativeViewer() {
  final app = DynamicLibrary.executable();
  if (!app.providesSymbol('aivaPiCar')) return null;
  return app.lookupFunction<
    Int64 Function(Float, Float, Float, Float, Float),
    ShowPose
  >('aivaPiCar');
}

class PiCarViewer extends StatefulWidget {
  const PiCarViewer({super.key, this.showPose});

  final ShowPose? showPose;

  @override
  State<PiCarViewer> createState() => _PiCarViewerState();
}

class _PiCarViewerState extends State<PiCarViewer> {
  static const initialYaw = .65, initialPitch = .21;
  final focus = FocusNode();
  late final render = widget.showPose ?? _nativeViewer();
  late final texture = render?.call(initialYaw, initialPitch, 1, 0, 0) ?? -1;
  double yaw = initialYaw, pitch = initialPitch, zoom = 1, startZoom = 1;
  Offset pan = Offset.zero;
  bool dragging = false, focused = false;

  @override
  void dispose() {
    focus.dispose();
    super.dispose();
  }

  void update() {
    yaw %= 2 * pi;
    pitch = pitch.clamp(-pi / 2, pi / 2);
    final limit = max(0.0, zoom - 1);
    pan = Offset(pan.dx.clamp(-limit, limit), pan.dy.clamp(-limit, limit));
    render!(yaw, pitch, zoom, pan.dx, pan.dy);
    setState(() {});
  }

  void reset() {
    yaw = initialYaw;
    pitch = initialPitch;
    zoom = 1;
    pan = Offset.zero;
    update();
  }

  Offset normalized(Offset delta) {
    final size = context.size!;
    return Offset(2 * delta.dx / size.width, -2 * delta.dy / size.height);
  }

  void magnify(double next, [Offset anchor = Offset.zero]) {
    next = next.clamp(.75, 3.0);
    pan = anchor + (pan - anchor) * (next / zoom);
    zoom = next;
    update();
  }

  void scroll(PointerSignalEvent event) {
    if (event is! PointerScrollEvent || event.scrollDelta.dy == 0) return;
    final next = (zoom * exp(-event.scrollDelta.dy * .0016)).clamp(.75, 3.0);
    if (zoom == next) return;
    GestureBinding.instance.pointerSignalResolver.register(event, (_) {
      final point = normalized(
        event.localPosition - context.size!.center(Offset.zero),
      );
      magnify(next, point);
    });
  }

  void drag(ScaleUpdateDetails details) {
    if (details.pointerCount > 1 || details.scale != 1) {
      magnify(startZoom * details.scale);
      return;
    }
    if (HardwareKeyboard.instance.isShiftPressed && zoom > 1) {
      pan += normalized(details.focalPointDelta);
    } else {
      yaw -= details.focalPointDelta.dx * .012;
      pitch += details.focalPointDelta.dy * .009;
    }
    update();
  }

  KeyEventResult key(FocusNode node, KeyEvent event) {
    if (event is KeyUpEvent) return KeyEventResult.ignored;
    switch (event.logicalKey) {
      case LogicalKeyboardKey.arrowLeft:
        yaw += pi / 18;
      case LogicalKeyboardKey.arrowRight:
        yaw -= pi / 18;
      case LogicalKeyboardKey.arrowUp:
        pitch += pi / 18;
      case LogicalKeyboardKey.arrowDown:
        pitch -= pi / 18;
      case LogicalKeyboardKey.equal ||
          LogicalKeyboardKey.numpadAdd ||
          LogicalKeyboardKey.add:
        magnify(zoom * 1.15);
        return KeyEventResult.handled;
      case LogicalKeyboardKey.minus || LogicalKeyboardKey.numpadSubtract:
        magnify(zoom / 1.15);
        return KeyEventResult.handled;
      case LogicalKeyboardKey.home:
        reset();
        return KeyEventResult.handled;
      default:
        return KeyEventResult.ignored;
    }
    update();
    return KeyEventResult.handled;
  }

  @override
  Widget build(BuildContext context) {
    if (texture < 0) {
      return Image.asset(
        'assets/picar.png',
        semanticLabel: 'SunFounder PiCar-X',
      );
    }
    final changed = zoom != 1 || yaw != initialYaw || pitch != initialPitch;
    return AspectRatio(
      aspectRatio: 498 / 382,
      child: Stack(
        fit: StackFit.expand,
        children: [
          Semantics(
            label: 'SunFounder PiCar-X 3D model',
            hint:
                'Arrow keys rotate and tilt. Plus and minus zoom. Home resets.',
            onIncrease: () => magnify(zoom * 1.15),
            onDecrease: () => magnify(zoom / 1.15),
            child: Focus(
              focusNode: focus,
              onKeyEvent: key,
              onFocusChange: (value) => setState(() => focused = value),
              child: MouseRegion(
                cursor: dragging
                    ? SystemMouseCursors.grabbing
                    : SystemMouseCursors.grab,
                child: Listener(
                  onPointerDown: (_) => focus.requestFocus(),
                  onPointerSignal: scroll,
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onDoubleTap: reset,
                    onScaleStart: (_) => setState(() {
                      dragging = true;
                      startZoom = zoom;
                    }),
                    onScaleUpdate: drag,
                    onScaleEnd: (_) => setState(() => dragging = false),
                    child: RepaintBoundary(
                      child: Texture(
                        textureId: texture,
                        filterQuality: FilterQuality.medium,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
          if (!dragging)
            Positioned(
              left: 36,
              right: 36,
              bottom: 7,
              child: IgnorePointer(
                child: Center(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: zoom > 1
                          ? chrome.withValues(alpha: .88)
                          : Colors.transparent,
                      borderRadius: BorderRadius.circular(18),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 3,
                      ),
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              Icons.threed_rotation,
                              size: 16,
                              color: focused ? ink : muted,
                            ),
                            const SizedBox(width: 8),
                            Text(
                              zoom > 1
                                  ? 'Shift + drag to pan  ·  ${(zoom * 100).round()}%'
                                  : 'Drag to rotate  ·  Scroll to zoom',
                              style: TextStyle(
                                fontSize: 12,
                                color: focused ? ink : muted,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          if (changed)
            Positioned(
              bottom: 0,
              right: 0,
              child: IconButton(
                tooltip: 'Reset 3D view',
                style: IconButton.styleFrom(
                  backgroundColor: chrome.withValues(alpha: .8),
                ),
                onPressed: reset,
                icon: const Icon(Icons.restart_alt, size: 19),
              ),
            ),
        ],
      ),
    );
  }
}
