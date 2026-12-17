cbuffer View : register(b0) {
    float2 yaw;
    float2 pitch;
    float2 scale;
    float2 center;
    float2 pan;
};

struct Surface {
    float4 position : SV_Position;
    float3 normal : NORMAL;
    float3 material : COLOR;
    float3 local : TEXCOORD;
};

float3 orient(float3 v) {
    float d = dot(v.xy, float2(yaw.y, -yaw.x));
    return float3(dot(v.xy, yaw), v.z*pitch.x - d*pitch.y, v.z*pitch.y + d*pitch.x);
}

Surface project(int4 p : POSITION, float4 n : NORMAL, float4 material : COLOR) {
    Surface output;
    output.local = p.xyz * .005;
    float3 v = orient(output.local);
    float w = 1 - v.z / 560;
    output.position = float4(v.xy * scale + (pan-center*scale)*w, .5*w - v.z/400, w);
    output.normal = orient(n.xyz);
    output.material = material.rgb;
    return output;
}

float4 shade(Surface input) : SV_Target {
    float3 n = normalize(input.normal);
    float base = input.material.x;
    float spec = input.material.y;
    float ao = input.material.z;
    float3 eye = normalize(float3(0, 0, 560) - orient(input.local));
    float3 r = reflect(-eye, n);
    float edge = pow(1 - saturate(dot(n, eye)), 3);
    float key = saturate(dot(n, float3(-.54, .72, .44)));
    float fill = saturate(dot(n, float3(.8, .35, .48)));
    float diffuse = .62 + .14*n.y + .34*key + .29*fill;
    float strip = smoothstep(.74, .96, dot(r, float3(-.77,.58,.26)));
    float top = smoothstep(.69,.92,r.y);
    float rim = smoothstep(.85,.995,dot(r, float3(.89,.4,-.21)));
    float horizon = exp(-abs(r.y+.37)*12);
    float studio = .16 + .74*strip + .70*top + .97*rim + .55*horizon;
    float light = base*diffuse*(1-.51*spec) + spec*studio;
    light = light > .87 ? .87 + .13*(1-exp(-7*(light-.87))) : light;
    light += edge*(.13+.32*spec) + .12*pow(fill, 9)*spec;
    float grain = frac(52.982 * frac(dot(input.position.xy,float2(.06711,.00584)))) - .5;
    light = light*ao + grain*(.023 + .035*spec);
    return float4(light.xxx, 1);
}

float4 quad(uint id : SV_VertexID) : SV_Position {
    return float4(id == 1 ? 3 : -1, id == 2 ? 3 : -1, .999, 1);
}

float4 shadow(float4 pixel : SV_Position) : SV_Target {
    float2 screen = pixel.xy / float2(498,-382) + float2(-1,1);
    float2 q = (screen-pan)/scale+center;
    float depth = (-55*pitch.x-q.y*(1+55*pitch.y/560))/(max(.001,pitch.y)-q.y*pitch.x/560);
    float x = q.x*(1-(depth*pitch.x-55*pitch.y)/560);
    float2 floorPoint = float2(x*yaw.x+depth*yaw.y, x*yaw.y-depth*yaw.x);
    float2 contact = (abs(floorPoint)-float2(57,48))/float2(19,21);
    float2 body = floorPoint/float2(65,83);
    float opacity = .75*exp(-dot(body,body)) + .89*exp(-dot(contact,contact));
    return float4(0,0,0,saturate(opacity)*smoothstep(.01,.16,pitch.y));
}
