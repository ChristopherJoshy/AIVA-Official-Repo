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
    const graphite = [.15, .19, .22, 1];
    const dark = [.08, .11, .14, 1];
    const steel = [.39, .46, .49, 1];
    const silver = [.68, .75, .75, 1];
    const circuit = [.055, .38, .41, 1];
    const teal = [.16, .82, .74, 1];
    const lens = [.06, .31, .38, 1];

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

    const shadow = [.13, .28, .24, .22];
    const shadowEdge = [.13, .28, .24, 0];
    for (let i = 0; i < 48; i += 1) {
      const a = i * Math.PI / 24;
      const b = (i + 1) * Math.PI / 24;
      vertex([0, 0, 0], [0, 1, 0], shadow);
      vertex([1.72 * Math.cos(a), 0, 1.56 * Math.sin(a)], [0, 1, 0], shadowEdge);
      vertex([1.72 * Math.cos(b), 0, 1.56 * Math.sin(b)], [0, 1, 0], shadowEdge);
    }

    plate(0, .98, 0, 1.05, .19, 1.51, .15, dark);
    plate(0, 1.10, 0, 1.03, .065, 1.48, .09, circuit);
    plate(0, 1.24, -.035, 1.20, .14, 1.67, .18, graphite);
    plate(0, 1.319, -.10, .62, .025, .96, .10, dark);
    plate(0, 1.337, -.13, .23, .018, .33, .04, graphite);

    for (const side of [-1, 1]) {
      bar([side * .511, 1.11, -.49], [side * .511, 1.11, .48], .044, .032, teal);
      for (const end of [-1, 1]) {
        const hip = [side * .63, 1.09, end * .63];
        const knee = [side * 1.16, .70, end * .97];
        const foot = [side * 1.45, .12, end * 1.17];
        const brace = [side * .93, .98, end * .97];

        plate(hip[0], hip[1], hip[2], .29, .24, .30, .03, graphite);
        bar(hip, knee, .23, .19, dark);
        bar(add(hip, [0, .10, 0]), brace, .11, .12, steel);
        bar(brace, add(knee, [0, -.09, 0]), .10, .11, graphite);
        bar(knee, foot, .17, .18, graphite);
        bar(add(knee, [0, .015, end * .12]), add(foot, [0, .10, end * .055]), .075, .064, steel);
        plate(foot[0], .10, foot[2], .24, .16, .23, .065, dark);
        cylinder(add(knee, [0, 0, end * .11]), add(knee, [0, 0, end * .16]), .102, steel);
        cylinder(add(knee, [0, 0, end * .161]), add(knee, [0, 0, end * .18]), .041, silver);

        const screw = [side * .41, 1.307, end * .60 - .035];
        cylinder(screw, add(screw, [0, .034, 0]), .034, silver);
      }
    }

    plate(0, 1.04, .77, .62, .26, .30, .08, graphite);
    cylinder([0, 1.045, .89], [0, 1.045, .95], .133, silver);
    cylinder([0, 1.045, .951], [0, 1.045, .974], .101, dark);
    cylinder([0, 1.045, .975], [0, 1.045, .983], .060, lens);
    for (const side of [-1, 1]) {
      cylinder([side * .224, 1.045, .906], [side * .224, 1.045, .917], .036, teal);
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

    let yaw = .63;
    let pitch = .43;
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
      const halfWidth = Math.max(1.88, 1.12 * aspect);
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
