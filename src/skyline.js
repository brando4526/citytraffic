import * as THREE from 'three';

export function sky(scene) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(960, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      void main() {
        vec3 d = normalize(ray);
        float t = clamp(d.y, 0., 1.);
        float glow = pow(max(dot(d, normalize(vec3(-.3,.12,-1.))), 0.), 8.);
        vec3 zenith = vec3(.017,.073,.19);
        vec3 sky = mix(zenith, vec3(.235,.514,.89), exp(-t*t*3.98));
        sky += (vec3(.55,.327,.095) + glow * vec3(.16,.084,.035)) * exp(-t*t*14.);
        sky *= 1. - .91*smoothstep(.0,.106,-d.y);
        gl_FragColor = vec4(sky,1.);
      }`
  }));
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);
}

function canvasTexture(ctx) {
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

// Red and green store warm/cool interior light, blue stores the glass reflectance.
function offices(random) {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.canvas.width = ctx.canvas.height = 2048;
  function shade(light, warmth, reflection) {
    ctx.fillStyle = `rgb(${light * warmth},${light * (1 - warmth)},${reflection})`;
  }
  for (let row = 0; row < 64; row++) {
    const floor = random();
    const y = row * 32;
    let light, warmth, panes = 0;
    for (let col = 0; col < 64; col++) {
      const x = col * 32;
      if (--panes <= 0) {
        panes = 1 + Math.floor(random() * 5);
        warmth = random() ** 1.2;
        light = random() < (floor < .32 ? .79 : .23) ? 21 + 147*random() : 0;
        if (floor > .94) light = 0;
      }
      const reflect = 170 + random() * 69;
      const l = light * (.29 + .91 * random());
      shade(0, 0, reflect * .45);
      ctx.fillRect(x, y, 32, 32);
      shade(l * .56, warmth, reflect);
      ctx.fillRect(x+1, y+6, 30, 19);
      shade(l, warmth, reflect * .82);
      ctx.fillRect(x+1, y+7, 30, 8);
      shade(0,0,reflect*.58);
      ctx.fillRect(x+1,y+19,30,2);
      if (l) {
        shade(l * 3.7, warmth, reflect);
        ctx.fillRect(x+3, y+8, 6+random()*21, 3);
        for (let i=0; i<6; i++) {
          shade(l * random() * .35, warmth, reflect * .65);
          ctx.fillRect(x+random()*24, y+26, 2+random()*6, -random()*12);
        }
        if (random() < .34) {
          shade(l*.31, warmth, reflect);
          ctx.fillRect(x+1, y+5, 30, 5 + random()*15);
        }
      }
      shade(0, 0, 21);
      ctx.fillRect(x+15,y+4,1,24);
      ctx.fillRect(x,y+3,1.5,25);
      ctx.fillRect(x,y+2,32,1);
      ctx.fillRect(x,y+26,32,1);
      shade(0, 0, 235);
      ctx.fillRect(x,y,32,1);
    }
  }
  return canvasTexture(ctx);
}

function skylineReflection(random, atlas) {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.canvas.width = 4096;
  ctx.canvas.height = 1024;
  ctx.fillStyle = '#a1b4d4';
  ctx.fillRect(0,0,4096,1024);
  for (let i=0; i<180; i++) {
    const x = random()*4096, w = 30+random()*205, h = 70+random()*754;
    const c = Math.round(random()*50+14);
    ctx.fillStyle = `rgb(${c},${c+14},${c+37})`;
    ctx.fillRect(x, 1024-h, w, h);
    ctx.globalAlpha = .17;
    ctx.drawImage(atlas.image, random()*1000,0, w*3, h*2, x,1024-h,w,h);
    ctx.fillStyle = '#040a1b';
    ctx.fillRect(x,1024-h,w*.42,h);
    ctx.globalAlpha = 1;
  }
  const map = canvasTexture(ctx);
  map.wrapT = THREE.ClampToEdgeWrapping;
  return map;
}

export function curtainWalls(scene, random) {
  const vertices = [], coords = [], normals = [], variations = [];
  const atlas = offices(random);
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      offices: { value: atlas },
      city: { value: skylineReflection(random, atlas) },
      haze: { value: scene.fog.color },
      density: { value: scene.fog.density }
    },
    vertexShader: `
      attribute vec3 variation;
      varying vec3 style, world, n;
      varying vec2 tile;
      void main(){
        world = position;
        n = normal;
        style = variation;
        tile = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 world, n, style;
      varying vec2 tile;
      uniform vec3 haze;
      uniform float density;
      uniform sampler2D offices, city;
      void main(){
        vec3 ray = normalize(world-cameraPosition);
        vec3 window = texture2D(offices,tile/64.).rgb;
        vec3 reflection = reflect(ray,n);
        float fresnel = pow(1. - abs(dot(ray,n)), 3.);
        float facet = dot(n, vec3(-.55, .72, -.42)) * .5 + .5;
        float height = max(0., reflection.y);
        vec2 lookup = vec2(.5 + atan(reflection.x,reflection.z)*.16,
                           height*1.35 + .035);
        lookup.x += sin(floor(tile.x*2.) * 71.) * .0009;
        vec3 reflected = texture2D(city,lookup).rgb;
        vec3 sky = mix(vec3(.41,.62,.97), vec3(.076,.17,.34), height);
        vec3 tint = mix(vec3(.006,.014,.045),vec3(.014,.038,.099),style.x);
        vec3 glass = tint * (.38+facet) + reflected * sky * (.23 + fresnel*.50) * style.y;
        glass *= window.b * (1. - .42 * smoothstep(.25,.7,height));
        glass += .003 * vec3(.6,.83,1.);
        vec3 light = window.r*vec3(2.44,1.71,.97) + window.g*vec3(1.33,1.61,2.08);
        vec3 c = glass + light * style.z;
        c *= mix(.48,1.,smoothstep(0.,20.,world.y));
        float d = length(world - cameraPosition)*density;
        gl_FragColor = vec4(mix(c, haze, 1.-exp(-d*d*d*1.35)), 1.);
      }`
  });

  function tower(x, z, width, depth, h, options = {}) {
    const { yaw=0, slope=0, trim=0, floor=2.85, brightness=1, glass=1, base=0 } = options;
    const a = Math.cos(yaw), b = Math.sin(yaw);
    const u = Math.floor(random()*64), v = Math.floor(random()*64);
    const style = [random(), glass, brightness];
    const halfW = width/2, halfD = depth/2;
    const corners = [
      [-halfW,halfD], [halfW,halfD], [halfW,-halfD], [-halfW,-halfD]
    ];
    function point(dx, y, dz) {
      return [x+dx*a+dz*b, y, z+dz*a-dx*b];
    }
    const bottoms = corners.map(([dx,dz]) => point(dx,base,dz));
    const tops = corners.map(([dx,dz]) => point(dx*(1-trim), h-slope*(dx/width+.5), dz*(1-trim)));
    for (let j=0; j<4; j++) {
      const k = (j+1)%4;
      const side = new THREE.Vector3().fromArray(bottoms[k]).sub(new THREE.Vector3().fromArray(bottoms[j]));
      const columns = Math.max(1,Math.round(side.length()/1.7));
      const normal = side.cross(new THREE.Vector3(0,1,0)).normalize();
      for (const p of [bottoms[j], bottoms[k], tops[k], bottoms[j], tops[k], tops[j]]) {
        vertices.push(...p);
        normals.push(...normal);
        coords.push(u + ((p===bottoms[k] || p===tops[k]) ? columns : 0), v+(p[1]-base)/(floor*.86));
        variations.push(...style);
      }
    }
    return { bottoms, tops, point };
  }
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals,3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(coords,2));
    geo.setAttribute('variation', new THREE.Float32BufferAttribute(variations,3));
    scene.add(new THREE.Mesh(geo, material));
  }
  return { tower, finish };
}
