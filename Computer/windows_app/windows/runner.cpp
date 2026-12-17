#define WIN32_LEAN_AND_MEAN
#define _WIN32_WINNT 0x0A00
#define WINVER 0x0A00
#include <algorithm>
#include <windows.h>
#include <objbase.h>
#include <flutter_windows.h>

static constexpr wchar_t kWindowClass[] = L"AivaConnectDesktop";
static constexpr wchar_t kTitle[] = L"AIVA Connect";
static FlutterDesktopViewControllerRef controller;
static HWND view;
void registerPiCar(FlutterDesktopEngineRef engine);

extern "C" __declspec(dllexport) void aivaAttention() {
  HWND window = view ? GetParent(view) : nullptr;
  if (!window || !IsIconic(window)) return;
  FLASHWINFO info{sizeof(FLASHWINFO), window, FLASHW_TRAY, 3, 0};
  FlashWindowEx(&info);
}

static LRESULT CALLBACK WindowProc(HWND window, UINT message, WPARAM w, LPARAM l) {
  if (message == WM_DESTROY) {
    auto old = controller;
    controller = nullptr;
    view = nullptr;
    if (old) FlutterDesktopViewControllerDestroy(old);
    PostQuitMessage(0);
    return 0;
  }
  LRESULT result = 0;
  if (controller && FlutterDesktopViewControllerHandleTopLevelWindowProc(
          controller, window, message, w, l, &result)) return result;
  switch (message) {
    case WM_GETMINMAXINFO: {
      auto bounds = reinterpret_cast<MINMAXINFO*>(l);
      bounds->ptMinTrackSize = {MulDiv(540, GetDpiForWindow(window), 96),
                                MulDiv(480, GetDpiForWindow(window), 96)};
      return 0;
    }
    case WM_DPICHANGED: {
      auto rect = reinterpret_cast<RECT*>(l);
      SetWindowPos(window, nullptr, rect->left, rect->top, rect->right - rect->left,
                   rect->bottom - rect->top, SWP_NOZORDER | SWP_NOACTIVATE);
      return 0;
    }
    case WM_SIZE:
      if (view) MoveWindow(view, 0, 0, LOWORD(l), HIWORD(l), TRUE);
      return 0;
    case WM_SETFOCUS:
      if (view) SetFocus(view);
      return 0;
    case WM_FONTCHANGE:
      if (controller) FlutterDesktopEngineReloadSystemFonts(FlutterDesktopViewControllerGetEngine(controller));
      break;
  }
  return DefWindowProc(window, message, w, l);
}

static int fail(const wchar_t* reason) {
  MessageBox(nullptr, reason, kTitle, MB_ICONERROR);
  return 1;
}

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, PWSTR, int show) {
  HANDLE singleton = CreateMutex(nullptr, FALSE, L"Local\\AivaConnectDesktop");
  if (!singleton) return fail(L"Unable to start AIVA.");
  if (GetLastError() == ERROR_ALREADY_EXISTS) {
    HWND other = FindWindow(kWindowClass, nullptr);
    if (other) {
      if (IsIconic(other)) ShowWindow(other, SW_RESTORE);
      SetForegroundWindow(other);
    }
    return 0;
  }
  HANDLE job = CreateJobObject(nullptr, nullptr);
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
  limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
  if (!job || !SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof(limits)) ||
      !AssignProcessToJobObject(job, GetCurrentProcess())) return fail(L"Cannot manage the lifetime of the AIVA agent.");
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
  WNDCLASS wc{};
  wc.hInstance = instance;
  wc.lpfnWndProc = WindowProc;
  wc.lpszClassName = kWindowClass;
  wc.hCursor = LoadCursor(nullptr, IDC_ARROW);
  wc.hIcon = LoadIcon(instance, MAKEINTRESOURCE(101));
  if (!RegisterClass(&wc)) return fail(L"Cannot register the AIVA window.");
  RECT area{};
  SystemParametersInfo(SPI_GETWORKAREA, 0, &area, 0);
  const int dpi = GetDpiForSystem();
  int width = std::min<int>(MulDiv(940, dpi, 96), area.right - area.left);
  int height = std::min<int>(MulDiv(850, dpi, 96), area.bottom - area.top);
  HWND window = CreateWindow(kWindowClass, kTitle, WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN,
      (area.left + area.right - width) / 2, (area.top + area.bottom - height) / 2,
      width, height, nullptr, nullptr, instance, nullptr);
  if (!window) return fail(L"Cannot open the AIVA window.");
  FlutterDesktopEngineProperties properties{};
  properties.assets_path = L"data\\flutter_assets";
  properties.icu_data_path = L"data\\icudtl.dat";
  properties.aot_library_path = L"data\\app.so";
  auto engine = FlutterDesktopEngineCreate(&properties);
  if (!engine) return fail(L"Cannot initialize Flutter. Reinstall AIVA Connect.");
  RECT client{};
  GetClientRect(window, &client);
  controller = FlutterDesktopViewControllerCreate(client.right, client.bottom, engine);
  if (!controller) return fail(L"Cannot start the AIVA interface.");
  registerPiCar(engine);
  view = FlutterDesktopViewGetHWND(FlutterDesktopViewControllerGetView(controller));
  SetParent(view, window);
  MoveWindow(view, 0, 0, client.right, client.bottom, TRUE);
  ShowWindow(window, show);
  SetFocus(view);
  FlutterDesktopViewControllerForceRedraw(controller);
  MSG message{};
  while (GetMessage(&message, nullptr, 0, 0) > 0) {
    TranslateMessage(&message);
    DispatchMessage(&message);
  }
  CoUninitialize();
  return 0;
}
