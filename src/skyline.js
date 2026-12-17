import * as THREE from 'three';

export const sunset = new THREE.Vector3(-.052,.194,-1).normalize();

export function sky(scene, noise) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(960, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { noise: {value:noise}, sunset: {value:sunset} },
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D noise;
      uniform vec3 sunset;
      void main() {
        vec3 d = normalize(ray);
        float t = clamp(d.y, 0., 1.);
        float glow = pow(max(dot(d,sunset),0.),12.);
        vec3 sky = mix(vec3(.009,.034,.105),vec3(.182,.39,.69),exp(-t*3.1));
        sky += (vec3(.34,.146,.092)+glow*vec3(1.48,.49,.135))*exp(-t*t*9.);
        // Project layered cirrus onto a high cloud deck, not the screen.
        vec2 uv = d.xz / (t+.08) * vec2(.006,.013);
        float cloud = 0.;
        float weight = .54;
        for (int i=0; i<5; i++) {
          cloud += weight * texture2D(noise,uv).r;
          uv = mat2(1.88,.79,-.79,1.88)*uv;
          weight *= .51;
        }
        float veil = smoothstep(.42,.69,cloud)*smoothstep(.035,.24,t);
        vec3 rim = vec3(.61,.29,.19)*glow*exp(-t*t*3.);
        sky = mix(sky,sky*.42 + vec3(.049,.061,.086)+rim,veil);
        float angle = length(d-sunset);
        float disc = 1.-smoothstep(.004,.006,angle);
        float halo = .24*exp(-angle*6.)+1.6*exp(-angle*34.);
        sky += vec3(1.,.53,.25)*(disc*11.+halo)*(1.-veil*.76);
        sky *= 1. - .91*smoothstep(.0,.106,-d.y);
        gl_FragColor = vec4(sky,1.);
      }`
  }));
  dome.renderOrder = 10;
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
  const layout = new Uint8Array(64*64*4);
  function shade(light, warmth, reflection) {
    ctx.fillStyle = `rgb(${light * warmth},${light * (1 - warmth)},${reflection})`;
  }
  for (let row = 0; row < 64; row++) {
    const floor = random();
    const y = row * 32;
    let light, warmth, first, end = 0;
    for (let col = 0; col < 64; col++) {
      const x = col * 32;
      if (col >= end) {
        first = col;
        end = Math.min(64,col+1+Math.floor(random()*5));
        warmth = random() ** 1.2;
        light = random() < (floor < .32 ? .79 : .23) ? 21 + 147*random() : 0;
        if (floor > .94) light = 0;
      }
      // All panes in a suite look into the same room. Canvas textures flip Y on upload.
      layout.set([col-first, end-first, light*warmth, light*(1-warmth)],
        ((63-row)*64+col)*4);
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
          shade(l * random() * .35, warmth, reflect);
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
  const rooms = new THREE.DataTexture(layout,64,64);
  rooms.wrapS = rooms.wrapT = THREE.RepeatWrapping;
  rooms.needsUpdate = true;
  return { atlas:canvasTexture(ctx), rooms };
}

// Each row holds a back wall, side wall, ceiling and transparent furniture layer.
function interiors() {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.canvas.width = ctx.canvas.height = 1024;
  function rect(color,x,y,w,h) {
    ctx.fillStyle = color;
    ctx.fillRect(x,y,w,h);
  }
  for (let row=0; row<4; row++) {
    ctx.setTransform(1,0,0,1,0,row*256);
    const wall = ctx.createLinearGradient(0,0,0,256);
    wall.addColorStop(0,'#605955');
    wall.addColorStop(.23,'#c4c2be');
    wall.addColorStop(.75,'#706d68');
    wall.addColorStop(1,'#24232a');
    rect(wall,0,0,512,256);
    rect('#272831',0,235,512,21);
    const door = row%2 ? 24 : 173;
    rect('#37353a',door,44,59,202);
    rect('#625552',door+4,49,51,195);
    rect('#242832',door+12,65,34,92);
    rect('#ded7bd',door+6,163,9,4);
    const art = row%2 ? 119 : 38;
    rect('#3d393b',art,68,97,74);
    rect(['#405d70','#985943','#436460','#674d47'][row],art+5,73,87,64);
    rect('#c7b9a2',art+12,86,39,31);
    rect('#444147',278,54,116,186);
    for (let j=0; j<4; j++) {
      for (let i=0; i<10; i++) {
        const h = 18+(i*13+j*7+row*5)%17;
        rect(['#7f6660','#b5ac92','#5a6975'][(i+j+row)%3],285+i*10,96+j*44-h,8,h);
      }
      rect('#272731',278,96+j*44,116,5);
    }
    rect('#5a5554',416,74,74,63);
    rect('#b7b6ab',420,78,66,55);
    rect('#989797',512,0,256,256);
    for (let i=1; i<4; i++) {
      rect('#585862',512+i*64,0,2,256);
      rect('#585862',512,i*64,256,2);
    }
    for (const y of row%2 ? [44,158] : [94]) {
      rect('#626167',542,y-4,196,32);
      rect('#ffffff',546,y,188,24);
    }
    const desk = 768+[21,78,39,57][row];
    rect('#141722',desk,176,154,12);
    for (const dx of [7,139]) rect('#171a21',desk+dx,188,8,68);
    if (row!==2) {
      rect('#151924',desk+38,154,7,22);
      rect('#10141c',desk+12,118,58,43);
      rect('#34495c',desk+15,121,52,36);
      rect('#1c2029',desk+92,151,47,64);
      rect('#151822',desk+112,215,7,41);
    }
    const pot = row===1 ? 805 : 990;
    rect('#373031',pot-15,208,30,48);
    for (let i=-2; i<=2; i++) {
      ctx.fillStyle = '#263933';
      ctx.beginPath();
      ctx.ellipse(pot+i*7,176+Math.abs(i)*8,8,42,i*.31,0,2*Math.PI);
      ctx.fill();
    }
  }
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.flipY = false;
  map.premultiplyAlpha = true;
  return map;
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
  const vertices = [], coords = [], normals = [], variations = [], bays = [];
  const { atlas, rooms } = offices(random);
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      offices: { value: atlas },
      rooms: { value: rooms },
      interiors: { value: interiors() },
      city: { value: skylineReflection(random, atlas) },
      sunset: { value:sunset },
      haze: { value: scene.fog.color },
      density: { value: scene.fog.density }
    },
    vertexShader: `
      attribute vec3 variation;
      attribute vec4 bay;
      varying vec4 pane;
      varying vec3 style, world, n;
      varying vec2 tile;
      void main(){
        world = position;
        n = normal;
        style = variation;
        pane = bay;
        tile = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 world, n, style;
      varying vec4 pane;
      varying vec2 tile;
      uniform vec3 haze, sunset;
      uniform float density;
      uniform sampler2D offices, city, rooms, interiors;
      vec4 surface(float face, float row, vec2 uv, float lod) {
        vec2 inset = clamp(vec2(uv.x,1.-uv.y),.035,.965);
        return textureLod(interiors,(vec2(face,row)+inset)*.25,lod);
      }
      vec3 interior(vec2 uv, vec2 size, vec3 ray, float row, float lod) {
        // Intersect the camera ray with a unit box in facade-local coordinates.
        vec3 dir = vec3(dot(ray,vec3(n.z,0.,-n.x)),ray.y,abs(dot(ray,n)));
        dir /= vec3(size,3.2 + row*.45);
        vec2 edge = mix(uv,1.-uv,step(vec2(0.),dir.xy)) / max(abs(dir.xy),vec2(.00001));
        float back = 1./max(dir.z,.00001);
        float t = min(back,min(edge.x,edge.y));
        vec3 p = vec3(uv,0.) + t*dir;
        // Repeat workstations rather than stretching one desk across a wide suite.
        float stations = max(1.,round(size.x/3.));
        float column = fract(p.x*stations);
        vec3 c;
        if (t == back) {
          c = surface(0.,mod(row+floor(p.x*stations),4.),vec2(column,p.y),lod).rgb;
        } else if (t == edge.x) {
          c = surface(1.,row,p.zy,lod).rgb * .68;
        } else if (dir.y > 0.) {
          c = surface(2.,row,vec2(column,p.z),lod).rgb;
          c *= 1. + 2.4*smoothstep(.67,.96,c.r);
        } else {
          c = vec3(.23,.21,.20) * (1.-.65*p.z);
        }
        c *= .65 + .35*smoothstep(0.,.14,p.z);
        // Test the furniture plane only when it is in front of the first wall.
        float desk = back * .24;
        if (desk < t) {
          vec2 at = uv + desk*dir.xy;
          float x = at.x*stations;
          vec4 furniture = surface(3.,mod(row+floor(x),4.),vec2(fract(x),at.y),lod);
          c = furniture.rgb + c*(1.-furniture.a);
        }
        return c;
      }
      void main(){
        vec3 ray = normalize(world-cameraPosition);
        vec3 window = texture2D(offices,tile/64.).rgb;
        bool shop = pane.z + pane.w > 0.;
        if (shop) window = vec3(pane.zw,.68);
        vec3 reflection = reflect(ray,n);
        float fresnel = pow(1. - abs(dot(ray,n)), 3.);
        float facet = dot(n, vec3(-.55, .72, -.42)) * .5 + .5;
        float height = max(0., reflection.y);
        vec2 lookup = vec2(.5 + atan(reflection.x,reflection.z)*.16,
                           height*1.35 + .035);
        lookup.x += sin(floor(tile.x*2.) * 71.) * .0009;
        lookup.y += sin(floor(tile.y)*17. + floor(tile.x*.5)) * .003;
        // A shallow bow in each glazing unit breaks up the reflected skyline.
        vec2 bow = sin(tile*vec2(12.56637,6.283185));
        lookup += bow*vec2(.0013,.006)*(1.-smoothstep(.035,.12,fwidth(tile.x)));
        vec3 reflected = texture2D(city,lookup).rgb;
        vec3 sky = mix(vec3(.37,.55,.74), vec3(.076,.17,.34), height);
        float dusk = pow(max(dot(reflection,sunset),0.),8.);
        sky += vec3(.88,.32,.11)*dusk;
        vec3 tint = mix(vec3(.006,.012,.029),vec3(.012,.032,.055),style.x);
        vec3 glass = tint * (.38+facet) + reflected * sky * (.23 + fresnel*.61) * style.y;
        glass *= window.b * (1. - .42 * smoothstep(.25,.7,height));
        glass += .003 * vec3(.6,.83,1.);
        vec3 warm = vec3(2.95,1.56,.62), cool = vec3(1.22,1.62,1.98);
        vec3 light = window.r*warm + window.g*cool;
        // Fade to the mipmapped facade once individual rooms become too small.
        vec2 pixel = fwidth(tile);
        float footprint = max(pixel.x,pixel.y);
        float detail = 1.-smoothstep(.08,.22,footprint);
        if (detail > 0.) {
          vec4 room = texture2D(rooms,tile/64.);
          vec2 group = shop ? vec2(0.,1.) : round(room.xy*255.);
          vec2 uv = fract(tile);
          uv.x = (uv.x+group.x)/group.y;
          vec2 size = pane.xy*vec2(group.y,1.);
          vec2 id = floor(tile)-vec2(group.x,0.);
          float row = floor(4.*fract(dot(id,vec2(.37,.73))+style.x));
          float lod = log2(clamp(256.*footprint,1.,16.));
          vec3 inside = interior(uv,size,ray,row,lod);
          vec3 lamps = shop ? light : room.z*warm + room.w*cool;
          float mask = shop ? 1. : smoothstep(.43,.56,window.b)*smoothstep(.05,.15,min(uv.y,1.-uv.y));
          light = mix(light,inside*(lamps + vec3(.008,.014,.03))*mask,detail);
        }
        float reveal = mix(.7,1.,smoothstep(.01,.17,.5-abs(fract(tile.x*2.)-.5)));
        vec3 c = glass + light * style.z * (1.-.54*fresnel);
        if (!shop) c *= mix(reveal,1.,smoothstep(.04,.17,footprint));
        c *= mix(.48,1.,smoothstep(0.,20.,world.y));
        float d = length(world - cameraPosition)*density;
        float mist = d*d*(.61+.87*exp(-world.y*.025));
        vec3 horizon = haze + vec3(.29,.10,.025)*exp(-ray.y*ray.y*9.);
        // Backlit haze softens the distant tower edges, not the foreground.
        float scatter = exp(-length(ray-sunset)*5.6);
        horizon += vec3(.98,.37,.101)*scatter;
        c += vec3(.18,.069,.028)*scatter*smoothstep(.04,.45,d);
        gl_FragColor = vec4(mix(c,horizon,1.-exp(-mist)),1.);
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
      const widthPerPane = side.length()/columns;
      const normal = side.cross(new THREE.Vector3(0,1,0)).normalize();
      for (const p of [bottoms[j], bottoms[k], tops[k], bottoms[j], tops[k], tops[j]]) {
        vertices.push(...p);
        normals.push(...normal);
        coords.push(u + ((p===bottoms[k] || p===tops[k]) ? columns : 0), v+(p[1]-base)/(floor*.86));
        variations.push(...style);
        bays.push(widthPerPane,floor*.86,0,0);
      }
    }
    return { bottoms, tops, point };
  }
  function storefront(x,z,side,warm,brightness) {
    for (const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) {
      vertices.push(x, .255+v*2.81, z+side*(u-.5)*2.77);
      normals.push(-side,0,0);
      coords.push(u,v);
      variations.push(brightness,.7,1.8);
      bays.push(2.77,2.81,warm?brightness:0,warm?0:brightness);
    }
  }
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals,3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(coords,2));
    geo.setAttribute('variation', new THREE.Float32BufferAttribute(variations,3));
    geo.setAttribute('bay', new THREE.Float32BufferAttribute(bays,4));
    scene.add(new THREE.Mesh(geo, material));
  }
  return { tower, storefront, finish };
}
