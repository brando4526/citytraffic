import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { buildCity } from './city.js';
import { createRoad } from './road.js';
import { createTraffic, vehicleLayer } from './traffic.js';
import { sunset } from './skyline.js';

const canvas = document.querySelector('canvas');
const status = document.querySelector('#status');

function surfaceNoise() {
  const pixels = new Uint8Array(512*512);
  for (let i=0; i<pixels.length; i++) pixels[i] = Math.random()*256;
  const noise = new THREE.DataTexture(pixels,512,512,THREE.RedFormat);
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.magFilter = THREE.LinearFilter;
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  return noise;
}

function vehicleMotion(depth) {
  return new THREE.ShaderMaterial({
    uniforms: { depth: { value: depth }, shutter: { value: new THREE.Vector2() } },
    vertexShader: `
      attribute mat4 previousInstance;
      varying vec4 current, previous;
      void main() {
        // Project both poses through the same camera so dragging doesn't blur the skyline.
        mat4 vp = projectionMatrix * modelViewMatrix;
        current = vp * instanceMatrix * vec4(position, 1.);
        previous = vp * previousInstance * vec4(position, 1.);
        // Wrapping onto the far end of a route is not an exposure-length movement.
        if (distance(instanceMatrix[3].xyz, previousInstance[3].xyz) > 4.) previous = current;
        gl_Position = current;
      }`,
    fragmentShader: `
      uniform sampler2D depth;
      uniform vec2 shutter;
      varying vec4 current, previous;
      void main() {
        if (gl_FragCoord.z > texelFetch(depth, ivec2(gl_FragCoord.xy), 0).r + .000001) discard;
        vec2 pixels = (current.xy/current.w - previous.xy/previous.w) * shutter;
        pixels *= min(1., 24./max(length(pixels), .001));
        gl_FragColor = vec4(pixels, current.w, 1.);
      }`
  });
}

function createFilm(renderer, scene, camera) {
  const frame = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, samples: Math.min(4, renderer.capabilities.maxSamples),
    depthTexture: new THREE.DepthTexture(1,1)
  });
  const motion = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter
  });
  const velocity = vehicleMotion(frame.depthTexture);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .21, .52, .84);
  const finish = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: {
      image: { value: frame.texture }, depth: { value: frame.depthTexture },
      motion: { value: motion.texture },
      highlights: { value:bloom.renderTargetsVertical[1].texture },
      projection: { value:camera.projectionMatrixInverse }
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D image, depth, motion, highlights;
      uniform mat4 projection;
      vec3 unproject(vec2 uv) {
        vec4 p = projection * vec4(uv*2.-1.,textureLod(depth,uv,0.).x*2.-1.,1.);
        return p.xyz/p.w;
      }
      vec3 motionBlur(float z) {
        vec3 color = texture2D(image, vUv).rgb;
        vec3 flow = texture2D(motion, vUv).xyz;
        vec2 texel = 1. / vec2(textureSize(motion, 0));
        bool vehicle = flow.z > 0.;
        // Let moving silhouettes extend onto the background, never over nearer scenery.
        if (!vehicle) {
          vec2 offset = vec2(4., 0.);
          for (int i=0; i<4; i++) {
            vec3 neighbor = textureLod(motion, vUv+offset*texel, 0.).xyz;
            if (neighbor.z < z && length(neighbor.xy) > length(flow.xy)) flow = neighbor;
            offset = vec2(-offset.y, offset.x);
          }
        }
        if (length(flow.xy) < 1.) return color;
        vec3 sum = color;
        for (int i=-8; i<=8; i++) {
          if (i == 0) continue;
          vec2 uv = vUv + flow.xy * texel * (float(i)/16.);
          float sampleZ = textureLod(motion,uv,0.).z;
          bool visible = vehicle ? -unproject(uv).z >= z - 1. : sampleZ > 0. && sampleZ < z;
          sum += visible ? textureLod(image,uv,0.).rgb : color;
        }
        return sum / 17.;
      }
      float occlusion(vec3 p, vec3 n, float seed) {
        if (p.z < -160.) return 1.;
        float radius = min(2.2, .34-.024*p.z);
        vec2 stepSize = vec2(.5/projection[0][0],.5/projection[1][1])*radius/-p.z;
        vec2 offset = vec2(cos(seed*6.28), sin(seed*6.28));
        float ao = 0.;
        for (int i=1; i<=16; i++) {
          offset = mat2(-.737,.676,-.676,-.737)*offset;
          vec3 v = unproject(vUv+offset*stepSize*pow(float(i)/16.,1.6))-p;
          float dist = max(.0001,length(v));
          ao += max(dot(n,v)/dist-.085,0.)*(1.-smoothstep(0.,radius,dist));
        }
        return max(.28,1.-.167*ao);
      }
      vec3 lensScatter() {
        // Stretch only bright sources, using the existing quarter-scale bloom.
        vec2 stepSize = vec2(1./float(textureSize(highlights,0).x),0.);
        vec3 sum = vec3(0.);
        for(int i=1;i<=4;i++) {
          vec2 offset = stepSize*float(i*i)*.74;
          vec3 pair = texture2D(highlights,vUv-offset).rgb+texture2D(highlights,vUv+offset).rgb;
          sum += max(pair-.34,0.)/float(i);
        }
        return sum*vec3(.023,.028,.036);
      }
      void main() {
        float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
        vec3 p = unproject(vUv);
        vec3 normal = normalize(cross(dFdx(p),dFdy(p)));
        vec3 c = motionBlur(-p.z);
        c *= occlusion(p,normal,grain);
        c += lensScatter();
        // Cool skylight in the shadows, warmer practical lights above middle grey.
        float luma = dot(c,vec3(.2126,.7152,.0722));
        c = mix(vec3(luma),c,.96-.18*smoothstep(1.2,4.,luma));
        c *= mix(vec3(.77,1.,1.10),vec3(1.19,1.035,.87),smoothstep(.045,.53,luma));
        vec2 xy = vUv - .5;
        c *= 1.035 - .94 * dot(xy,xy);
        // Filmic toe and shoulder in linear light, before display encoding.
        c = c * (2.45*c+.055) / (c * (2.45*c+.68)+.245);
        c += vec3(.0015,.0024,.0038);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (grain - .5) * .015;
      }`
  }));
  return {
    resize(w, h) {
      const scale = Math.min(devicePixelRatio * 1.25, 2, Math.sqrt(3200000 / (w * h)));
      const width = Math.round(w * scale);
      const height = Math.round(h * scale);
      renderer.setSize(width, height, false);
      frame.setSize(width, height);
      motion.setSize(width, height);
      bloom.setSize(Math.round(width * .75), Math.round(height * .75));
    },
    draw(dt) {
      renderer.setRenderTarget(frame);
      renderer.render(scene, camera);
      renderer.setRenderTarget(motion);
      if (dt > 0) {
        // Convert clip-space displacement into pixels for a 1/40 second shutter.
        velocity.uniforms.shutter.value.set(frame.width, frame.height).multiplyScalar(.5 / (40 * dt));
        camera.layers.set(vehicleLayer);
        scene.overrideMaterial = velocity;
        renderer.render(scene, camera);
        scene.overrideMaterial = null;
        camera.layers.set(0);
      } else {
        renderer.clear();
      }
      bloom.render(renderer, null, frame);
      renderer.setRenderTarget(null);
      finish.render(renderer);
    }
  };
}

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  if (!renderer.extensions.has('EXT_color_buffer_float')) {
    throw new Error('This scene needs WebGL 2 with floating-point color buffers.');
  }
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, .4, 1250);
  camera.position.set(0, 10, 0);
  camera.rotation.order = 'YXZ';
  scene.fog = new THREE.FogExp2(0xa3bacd, .00205);
  scene.add(new THREE.HemisphereLight(0xb6d8ff, 0x504655, 1.05));
  const sun = new THREE.DirectionalLight(0xffce9f, 1.83);
  sun.position.copy(sunset);
  scene.add(sun);

  const fleet = await new GLTFLoader().loadAsync(new URL('./fleet.glb', import.meta.url).href);
  const noise = surfaceNoise();
  const updateSignals = buildCity(scene, noise);
  updateSignals(0);

  // Bake the actual skyline once for the polished paint, glass and metal.
  const environment = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType });
  const probe = new THREE.CubeCamera(.5, 1150, environment);
  probe.position.set(3, 3, -32);
  probe.update(renderer, scene);
  scene.environment = environment.texture;
  const road = createRoad(scene, noise);
  const updateTraffic = createTraffic(scene, fleet.scene, noise);
  const film = createFilm(renderer, scene, camera);
  let dirty = true;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const focal = h * THREE.MathUtils.clamp(.604 + .08 * w / h, .64, .76);
    camera.aspect = w / h;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(h / (2 * focal)));
    // Lens shift, rather than pitching the camera, keeps tower edges vertical.
    camera.setViewOffset(w, h, Math.min(.145 * h, .27 * w), .013 * h, w, h);
    film.resize(w, h);
    road.getRenderTarget().setSize(Math.round(w * .65), Math.round(h * .65));
    dirty = true;
  }
  resize();
  window.addEventListener('resize', resize);

  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let time = 0, last = 0;
  let yaw = 0, pitch = 0;
  canvas.addEventListener('pointerdown', e => canvas.setPointerCapture(e.pointerId));
  canvas.addEventListener('pointermove', e => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    yaw = THREE.MathUtils.clamp(yaw + e.movementX / canvas.clientHeight, -.68, .68);
    pitch = THREE.MathUtils.clamp(pitch + e.movementY / canvas.clientHeight, -.29, .63);
  });
  canvas.addEventListener('dblclick', () => { yaw = pitch = 0; });
  window.addEventListener('keydown', e => {
    if (e.code === 'Space' && !e.repeat) {
      paused = !paused;
      dirty = true;
    }
  });
  function render(now) {
    const dt = last ? Math.min((now - last) / 1000, .1) : 0;
    last = now;
    const rot = camera.rotation;
    const moving = Math.abs(rot.y - yaw) + Math.abs(rot.x - pitch) > .00005;
    if (moving || dirty || !paused) {
      rot.x = THREE.MathUtils.damp(rot.x, pitch, 12, dt);
      rot.y = THREE.MathUtils.damp(rot.y, yaw, 12, dt);
      if (!paused) time += dt;
      updateSignals(time);
      updateTraffic(time);
      film.draw(paused ? 0 : dt);
      if (dirty) status.remove();
      dirty = false;
    }
    requestAnimationFrame(render);
  }
  render(0);
}

start().catch(error => {
  console.error(error);
  status.textContent = `Unable to render Meridian: ${error.message}`;
});
