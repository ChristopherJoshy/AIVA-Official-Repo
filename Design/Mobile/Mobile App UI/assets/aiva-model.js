(function () {
  'use strict';

  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const scale = (a, n) => [a[0] * n, a[1] * n, a[2] * n];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => scale(a, 1 / Math.hypot(...a));

  function axes(from, to) {
    const along = unit(add(to, scale(from, -1)));
    const across = unit(cross(along, Math.abs(along[2]) > .88 ? [1, 0, 0] : [0, 0, 1]));
    return { along, across, side: cross(across, along) };
  }

  function buildMesh() {
    const vertices = [];
    function vertex(point, normal, paint) {
      vertices.push(...point, ...normal, ...paint);
    }

    function triangle(a, b, c, normal, paint) {
      vertex(a, normal, paint);
      vertex(b, normal, paint);
      vertex(c, normal, paint);
    }

    function quad(a, b, c, d, normal, paint) {
      triangle(a, b, c, normal, paint);
      triangle(a, c, d, normal, paint);
    }

    function plate(x, y, z, width, height, length, bevel, paint) {
      const w = width / 2;
      const l = length / 2;
      const outline = [
        [-w + bevel, -l], [w - bevel, -l], [w, -l + bevel],
        [w, l - bevel], [w - bevel, l], [-w + bevel, l],
        [-w, l - bevel], [-w, -l + bevel],
      ];
      const lower = outline.map(([a, b]) => [x + a, y - height / 2, z + b]);
      const upper = outline.map(([a, b]) => [x + a, y + height / 2, z + b]);

      outline.forEach((_, i) => {
        const next = (i + 1) % outline.length;
        const edge = add(lower[next], scale(lower[i], -1));
        const normal = unit([edge[2], 0, -edge[0]]);
        quad(lower[i], lower[next], upper[next], upper[i], normal, paint);
        triangle([x, y + height / 2, z], upper[i], upper[next], [0, 1, 0], paint);
        triangle([x, y - height / 2, z], lower[i], lower[next], [0, -1, 0], paint);
      });
    }

    function bar(from, to, width, depth, paint) {
      const { along, across, side } = axes(from, to);
      const halfWidth = scale(across, width / 2);
      const halfDepth = scale(side, depth / 2);
      const offsets = [
        add(scale(halfWidth, -1), scale(halfDepth, -1)),
        add(halfWidth, scale(halfDepth, -1)),
        add(halfWidth, halfDepth),
        add(scale(halfWidth, -1), halfDepth),
      ];
      const start = offsets.map((offset) => add(from, offset));
      const end = offsets.map((offset) => add(to, offset));
      const normals = [scale(side, -1), across, side, scale(across, -1)];

      normals.forEach((normal, i) => {
        const next = (i + 1) % normals.length;
        quad(start[i], start[next], end[next], end[i], normal, paint);
      });
      quad(...start, scale(along, -1), paint);
      quad(...end, along, paint);
    }

    function cylinder(from, to, radius, paint) {
      const { along, across, side } = axes(from, to);
      const segmentCount = 16;
      const offsets = Array.from({ length: segmentCount }, (_, i) => {
        const angle = 2 * Math.PI * i / segmentCount;
        return add(scale(across, Math.cos(angle)), scale(side, Math.sin(angle)));
      });

      offsets.forEach((normal, i) => {
        const next = offsets[(i + 1) % segmentCount];
        const a = add(from, scale(normal, radius));
        const b = add(from, scale(next, radius));
        const c = add(to, scale(next, radius));
        const d = add(to, scale(normal, radius));
        quad(a, b, c, d, unit(add(normal, next)), paint);
        triangle(from, a, b, scale(along, -1), paint);
        triangle(to, d, c, along, paint);
      });
    }

    const gray = v => [v,v,v,1];
    const rubber=gray(.13), black=gray(.07), metal=gray(.79), white=gray(1), board=gray(.23);
    plate(0,.47,0,1.03,.22,1.93,.08,board);
    plate(0,.61,0,1.14,.06,2.12,.09,metal);
    plate(0,.33,0,.94,.07,1.82,.04,metal);
    plate(0,.76,-.32,.85,.24,1.07,.04,black);
    for(const side of [-1,1]){
      for(const z of [-.68,.68]){
        const axle=(a,b,r,c)=>cylinder([side*a,.44,z],[side*b,.44,z],r,c);
        axle(.36,.69,.145,metal);
        axle(.59,.91,.418,rubber);
        axle(.91,.923,.343,white);
        axle(.923,.927,.30,board);
        axle(.927,.963,.109,white);
        axle(.963,.978,.045,black);
        for(let k=0;k<12;k++){
          const a=k*Math.PI/6;
          bar([side*.94,.44,z],[side*.94,.44+.318*Math.sin(a),z+.318*Math.cos(a)],.041,.042,white);
        }
        for(let k=0;k<28;k++)for(let j=0;j<3;j++){
          const a=(k+(j===1?.38:0))*Math.PI/14;
          const y=.44+.42*Math.cos(a),f=z+.42*Math.sin(a);
          const x=side*(.635+j*.115);
          bar([x-.05,y,f],[x+.05,y,f],.062,.062,gray(.215));
        }
      }
      for(const z of [-.97,-.12]){
        cylinder([side*.38,.63,z],[side*.38,1.13,z],.029,metal);
        cylinder([side*.38,1.13,z],[side*.38,1.17,z],.048,white);
      }
      for(const [a,b,r,c] of [[1.06,1.22,.138,white],[1.22,1.23,.114,board],[1.23,1.24,.092,rubber]]){
        cylinder([side*.202,.447,a],[side*.202,.447,b],r,c);
      }
      plate(side*.26,1.148,.73,.045,.48,.42,.025,metal);
      cylinder([side*.246,1.13,.73],[side*.31,1.13,.73],.071,board);
      for(let j=0;j<5;j++)plate(side*.318,.228,1.02+j*.055,.08,.036,.035,.006,black);
    }
    plate(0,.445,1.035,.89,.353,.075,.032,metal);
    plate(0,.252,1.106,.805,.035,.36,.025,white);
    plate(0,1.105,-.54,.96,.052,1.05,.048,board);
    for(let k=0;k<4;k++)plate(-.32+.21*k,1.186,-.72,.157,.102,.3,.018,metal);
    for(let k=0;k<16;k++)plate(-.37+.049*k,1.18,-.22,.025,.1,.063,.004,white);
    plate(0,1.164,-.456,.32,.063,.21,.01,black);
    cylinder([0,.64,.71],[0,.88,.71],.202,board);
    plate(0,.898,.71,.58,.06,.47,.04,metal);
    plate(0,1.16,.919,.56,.476,.061,.024,white);
    plate(0,1.16,.96,.211,.288,.034,.009,board);
    cylinder([0,1.136,.972],[0,1.136,1.062],.095,black);
    cylinder([0,1.136,1.062],[0,1.136,1.07],.066,gray(.32));
    cylinder([.018,1.163,1.07],[.018,1.163,1.074],.016,white);
    for(let x of [-.17,.17])for(let y of [1.04,1.3])cylinder([x,y,.94],[x,y,.97],.025,black);
    for(let i=0;i<24;i++){
      const pt=t=>[.32+.15*Math.sin(Math.PI*t),.72+.48*t+.36*Math.sin(Math.PI*t),.51-t];
      cylinder(pt(i/24),pt((i+1)/24),.054,i%4?metal:rubber);
    }
    return new Float32Array(vertices);
  }

  const vertexShader = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec4 aPaint;
    uniform vec2 uYaw;
    uniform vec2 uPitch;
    uniform vec2 uHalfSize;
    varying vec4 vPaint;

    vec3 orbit(vec3 p) {
      vec3 yawed = vec3(uYaw.x*p.x - uYaw.y*p.z, p.y, uYaw.y*p.x + uYaw.x*p.z);
      return vec3(yawed.x, uPitch.x*yawed.y - uPitch.y*yawed.z, uPitch.y*yawed.y + uPitch.x*yawed.z);
    }

    void main() {
      vec3 point = orbit(aPosition - vec3(0.0, 0.71, 0.0));
      vec3 normal = orbit(aNormal);
      float lit = max(dot(normal, normalize(vec3(-0.45, 0.95, 0.32))), 0.0);
      float fill = max(dot(normal, normalize(vec3(0.65, 0.18, -0.40))), 0.0);
      vPaint = vec4(aPaint.rgb * (0.53 + lit * 0.56 + fill * 0.18), aPaint.a);
      gl_Position = vec4(point.xy / uHalfSize, -point.z / 6.0, 1.0);
    }
  `;
  const fragmentShader = `
    precision mediump float;
    varying vec4 vPaint;
    void main() { gl_FragColor = vPaint; }
  `;

  window.mountAivaModel = function mountAivaModel(canvas) {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
    if (!gl) return false;

    function compile(type, source) {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
      gl.deleteShader(shader);
      return null;
    }

    const vertex = compile(gl.VERTEX_SHADER, vertexShader);
    const fragment = compile(gl.FRAGMENT_SHADER, fragmentShader);
    const program = gl.createProgram();
    const buffer = gl.createBuffer();
    if (!vertex || !fragment || !program || !buffer) return false;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;

    const mesh = buildMesh();
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    const stride = 10 * Float32Array.BYTES_PER_ELEMENT;
    for (const [name, count, offset] of [['aPosition', 3, 0], ['aNormal', 3, 3], ['aPaint', 4, 6]]) {
      const attribute = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(attribute);
      gl.vertexAttribPointer(attribute, count, gl.FLOAT, false, stride, offset * Float32Array.BYTES_PER_ELEMENT);
    }
    const yawUniform = gl.getUniformLocation(program, 'uYaw');
    const pitchUniform = gl.getUniformLocation(program, 'uPitch');
    const halfSize = gl.getUniformLocation(program, 'uHalfSize');
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    let yaw = .76;
    let pitch = .30;
    let drag = null;

    function draw() {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height || gl.isContextLost()) return;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const pixelsWide = Math.round(width * pixelRatio);
      const pixelsHigh = Math.round(height * pixelRatio);
      if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
      if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
      const aspect = width / height;
      const halfWidth = Math.max(1.66, (.99 + Math.max(0,pitch-.42)*.85) * aspect);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(yawUniform, Math.cos(yaw), Math.sin(yaw));
      gl.uniform2f(pitchUniform, Math.cos(pitch), Math.sin(pitch));
      gl.uniform2f(halfSize, halfWidth, halfWidth / aspect);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 10);
    }

    function turn(horizontal, vertical) {
      yaw += horizontal;
      pitch = Math.max(.10, Math.min(.87, pitch + vertical));
      draw();
    }

    canvas.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      turn((event.clientX - drag.x) * .014, (drag.y - event.clientY) * .012);
      drag.x = event.clientX;
      drag.y = event.clientY;
    });
    canvas.addEventListener('lostpointercapture', () => { drag = null; });
    canvas.addEventListener('keydown', (event) => {
      const steps = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, .10], ArrowDown: [0, -.10] };
      if (!Object.hasOwn(steps, event.key)) return;
      event.preventDefault();
      turn(...steps[event.key]);
    });
    canvas.addEventListener('webglcontextlost', () => {
      canvas.dispatchEvent(new Event('aiva-model-unavailable'));
    });
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    draw();
    return true;
  };
}());
