#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <d3d11.h>
#include <d3dcompiler.h>
#include <wrl/client.h>
#include <flutter_windows.h>
#include <algorithm>
#include <cmath>
#include <mutex>
#include <vector>

using Microsoft::WRL::ComPtr;

namespace {
constexpr UINT width = 996, height = 764;
struct Vertex {
  int16_t position[4];
  int8_t normal[4];
  uint8_t material[4];
};
struct Pose {
  float yaw, pitch, zoom, x, y;
};
struct View {
  float cy, sy, cp, sp, sx, syScreen, cx, cyScreen, x, y, padding[2];
};

class Studio {
  ComPtr<ID3D11Device> device;
  ComPtr<ID3D11DeviceContext> context;
  ComPtr<ID3D11Texture2D> color, depth, resolved, readback;
  ComPtr<ID3D11RenderTargetView> target;
  ComPtr<ID3D11DepthStencilView> stencil;
  ComPtr<ID3D11VertexShader> project, quad;
  ComPtr<ID3D11PixelShader> shade, shadow;
  ComPtr<ID3D11RasterizerState> raster;
  ComPtr<ID3D11InputLayout> layout;
  ComPtr<ID3D11Buffer> geometry, indices, constants;
  const Vertex* vertices = nullptr;
  UINT vertexCount = 0, indexCount = 0;
  std::vector<uint8_t> pixels;
  FlutterDesktopPixelBuffer buffer{};

  static const void* resource(int id, DWORD& bytes) {
    auto handle = FindResourceW(nullptr, MAKEINTRESOURCEW(id), RT_RCDATA);
    if (!handle) return nullptr;
    bytes = SizeofResource(nullptr, handle);
    return LockResource(LoadResource(nullptr, handle));
  }

  bool loadModel() {
    DWORD bytes = 0;
    auto data = static_cast<const UINT*>(resource(102, bytes));
    if (!data || bytes < 8) return false;
    vertexCount = data[0];
    indexCount = data[1];
    if (8 + sizeof(Vertex)*vertexCount + sizeof(UINT)*indexCount != bytes) return false;
    vertices = reinterpret_cast<const Vertex*>(data + 2);
    D3D11_BUFFER_DESC desc{};
    desc.Usage = D3D11_USAGE_IMMUTABLE;
    desc.ByteWidth = vertexCount * sizeof(Vertex);
    desc.BindFlags = D3D11_BIND_VERTEX_BUFFER;
    D3D11_SUBRESOURCE_DATA source{vertices};
    if (FAILED(device->CreateBuffer(&desc, &source, &geometry))) return false;
    desc.ByteWidth = indexCount * sizeof(UINT);
    desc.BindFlags = D3D11_BIND_INDEX_BUFFER;
    source.pSysMem = vertices + vertexCount;
    if (FAILED(device->CreateBuffer(&desc, &source, &indices))) return false;
    desc.ByteWidth = sizeof(View);
    desc.BindFlags = D3D11_BIND_CONSTANT_BUFFER;
    desc.Usage = D3D11_USAGE_DEFAULT;
    return SUCCEEDED(device->CreateBuffer(&desc, nullptr, &constants));
  }

  bool lighting() {
    DWORD bytes = 0;
    auto source = resource(103, bytes);
    if (!source) return false;
    ComPtr<ID3DBlob> code;
    auto compile = [&](const char* entry, const char* profile) {
      ComPtr<ID3DBlob> errors;
      HRESULT hr = D3DCompile(source, bytes, nullptr, nullptr, nullptr, entry, profile,
                              0, 0, code.ReleaseAndGetAddressOf(), &errors);
      if (errors) OutputDebugStringA(static_cast<char*>(errors->GetBufferPointer()));
      return SUCCEEDED(hr);
    };
    D3D11_INPUT_ELEMENT_DESC inputs[] = {
        {"POSITION", 0, DXGI_FORMAT_R16G16B16A16_SINT, 0, 0, D3D11_INPUT_PER_VERTEX_DATA, 0},
        {"NORMAL", 0, DXGI_FORMAT_R8G8B8A8_SNORM, 0, 8, D3D11_INPUT_PER_VERTEX_DATA, 0},
        {"COLOR", 0, DXGI_FORMAT_R8G8B8A8_UNORM, 0, 12, D3D11_INPUT_PER_VERTEX_DATA, 0}};
    return compile("project", "vs_4_0") &&
        SUCCEEDED(device->CreateInputLayout(inputs, 3, code->GetBufferPointer(), code->GetBufferSize(), &layout)) &&
        SUCCEEDED(device->CreateVertexShader(code->GetBufferPointer(), code->GetBufferSize(), nullptr, &project)) &&
        compile("quad", "vs_4_0") &&
        SUCCEEDED(device->CreateVertexShader(code->GetBufferPointer(), code->GetBufferSize(), nullptr, &quad)) &&
        compile("shade", "ps_4_0") &&
        SUCCEEDED(device->CreatePixelShader(code->GetBufferPointer(), code->GetBufferSize(), nullptr, &shade)) &&
        compile("shadow", "ps_4_0") &&
        SUCCEEDED(device->CreatePixelShader(code->GetBufferPointer(), code->GetBufferSize(), nullptr, &shadow));
  }

  View fit(Pose pose) const {
    View v{std::cos(pose.yaw), std::sin(pose.yaw), std::cos(pose.pitch), std::sin(pose.pitch)};
    float left = 0, right = 0, bottom = 0, top = 0;
    for (UINT i = 0; i < vertexCount; ++i) {
      const auto& p = vertices[i].position;
      float d = v.sy*p[0] - v.cy*p[1];
      float perspective = 1 / (200 - (v.cp*d + v.sp*p[2])/560);
      float x = (v.cy*p[0] + v.sy*p[1])*perspective;
      float y = (v.cp*p[2] - v.sp*d)*perspective;
      left = std::min(x, left);
      right = std::max(x, right);
      top = std::max(y, top);
      bottom = std::min(y, bottom);
    }
    float size = pose.zoom * std::min(.89f*width/(right-left), .84f*height/(top-bottom));
    v.sx = 2*size/width;
    v.syScreen = 2*size/height;
    v.cx = (left+right)/2;
    v.cyScreen = (top+bottom)/2;
    v.x = pose.x;
    v.y = pose.y + .025f;
    return v;
  }

 public:
  bool init(D3D_DRIVER_TYPE driver) {
    if (FAILED(D3D11CreateDevice(nullptr, driver, nullptr, 0, nullptr, 0, D3D11_SDK_VERSION,
                                 &device, nullptr, &context)) || !loadModel() || !lighting()) return false;
    D3D11_TEXTURE2D_DESC desc{};
    desc.Width = width;
    desc.Height = height;
    desc.MipLevels = desc.ArraySize = 1;
    desc.SampleDesc.Count = 4;
    desc.Format = DXGI_FORMAT_D24_UNORM_S8_UINT;
    desc.BindFlags = D3D11_BIND_DEPTH_STENCIL;
    if (FAILED(device->CreateTexture2D(&desc, nullptr, &depth)) ||
        FAILED(device->CreateDepthStencilView(depth.Get(), nullptr, &stencil))) return false;
    desc.Format = DXGI_FORMAT_R8G8B8A8_UNORM;
    desc.BindFlags = D3D11_BIND_RENDER_TARGET;
    if (FAILED(device->CreateTexture2D(&desc, nullptr, &color)) ||
        FAILED(device->CreateRenderTargetView(color.Get(), nullptr, &target))) return false;
    desc.SampleDesc.Count = 1;
    desc.BindFlags = 0;
    if (FAILED(device->CreateTexture2D(&desc, nullptr, &resolved))) return false;
    desc.Usage = D3D11_USAGE_STAGING;
    desc.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    if (FAILED(device->CreateTexture2D(&desc, nullptr, &readback))) return false;
    D3D11_RASTERIZER_DESC r{};
    r.FillMode = D3D11_FILL_SOLID;
    r.CullMode = D3D11_CULL_NONE;
    r.DepthClipEnable = r.MultisampleEnable = TRUE;
    if (FAILED(device->CreateRasterizerState(&r, &raster))) return false;
    D3D11_VIEWPORT viewport{0, 0, width, height, 0, 1};
    context->RSSetState(raster.Get());
    context->RSSetViewports(1, &viewport);
    context->OMSetRenderTargets(1, target.GetAddressOf(), stencil.Get());
    context->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
    UINT stride = sizeof(Vertex), offset = 0;
    context->IASetVertexBuffers(0, 1, geometry.GetAddressOf(), &stride, &offset);
    context->IASetIndexBuffer(indices.Get(), DXGI_FORMAT_R32_UINT, 0);
    context->VSSetConstantBuffers(0, 1, constants.GetAddressOf());
    context->PSSetConstantBuffers(0, 1, constants.GetAddressOf());
    pixels.resize(width * height * 4);
    buffer = {pixels.data(), width, height};
    return true;
  }

  const FlutterDesktopPixelBuffer* draw(Pose pose) {
    auto view = fit(pose);
    context->UpdateSubresource(constants.Get(), 0, nullptr, &view, 0, 0);
    context->ClearDepthStencilView(stencil.Get(), D3D11_CLEAR_DEPTH, 1, 0);
    context->IASetInputLayout(nullptr);
    context->VSSetShader(quad.Get(), nullptr, 0);
    context->PSSetShader(shadow.Get(), nullptr, 0);
    context->Draw(3, 0);
    context->IASetInputLayout(layout.Get());
    context->VSSetShader(project.Get(), nullptr, 0);
    context->PSSetShader(shade.Get(), nullptr, 0);
    context->DrawIndexed(indexCount, 0, 0);
    context->ResolveSubresource(resolved.Get(), 0, color.Get(), 0, DXGI_FORMAT_R8G8B8A8_UNORM);
    context->CopyResource(readback.Get(), resolved.Get());
    D3D11_MAPPED_SUBRESOURCE map{};
    if (FAILED(context->Map(readback.Get(), 0, D3D11_MAP_READ, 0, &map))) return nullptr;
    for (UINT y = 0; y < height; ++y) {
      memcpy(pixels.data()+y*width*4, static_cast<uint8_t*>(map.pData)+y*map.RowPitch, width*4);
    }
    context->Unmap(readback.Get(), 0);
    return &buffer;
  }
};

Studio studio;
FlutterDesktopTextureRegistrarRef textures;
int64_t textureId = -1;
std::mutex poseLock;
Pose current{};

const FlutterDesktopPixelBuffer* render(size_t, size_t, void*) {
  Pose pose;
  {
    std::lock_guard<std::mutex> lock(poseLock);
    pose = current;
  }
  return studio.draw(pose);
}
}

void registerPiCar(FlutterDesktopEngineRef engine) {
  if (!studio.init(D3D_DRIVER_TYPE_HARDWARE)) {
    studio = Studio{};
    if (!studio.init(D3D_DRIVER_TYPE_WARP)) return;
  }
  textures = FlutterDesktopEngineGetTextureRegistrar(engine);
  FlutterDesktopTextureInfo info{};
  info.type = kFlutterDesktopPixelBufferTexture;
  info.pixel_buffer_config = {render, nullptr};
  textureId = FlutterDesktopTextureRegistrarRegisterExternalTexture(textures, &info);
}

extern "C" __declspec(dllexport) int64_t aivaPiCar(float yaw, float pitch, float zoom, float x, float y) {
  if (textureId < 0) return -1;
  {
    std::lock_guard<std::mutex> lock(poseLock);
    current = {yaw, pitch, zoom, x, y};
  }
  FlutterDesktopTextureRegistrarMarkExternalTextureFrameAvailable(textures, textureId);
  return textureId;
}
