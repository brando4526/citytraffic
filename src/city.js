import * as THREE from 'three';
import { curtainWalls, sky } from './skyline.js';

function structures(scene, noise) {
  const batches = [[], []];
  const helper = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  function save(color, intensity) {
    helper.updateMatrix();
    batches[intensity ? 1 : 0].push([helper.matrix.clone(), new THREE.Color(color).multiplyScalar(intensity || 1)]);
  }
  function box(x,y,z,w,h,d,color,intensity=0,yaw=0) {
    helper.position.set(x,y,z);
    helper.rotation.set(0,yaw,0);
    helper.scale.set(w,h,d);
    save(color,intensity);
  }
  function beam(from, to, w, color, intensity=0, depth=w) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    helper.position.lerpVectors(a,b,.5);
    helper.scale.set(w,a.distanceTo(b),depth);
    helper.quaternion.setFromUnitVectors(up,b.sub(a).normalize());
    save(color,intensity);
  }
  function finish() {
    const unit = new THREE.BoxGeometry();
    const concrete = new THREE.MeshLambertMaterial();
    concrete.onBeforeCompile = shader => {
      shader.uniforms.surfaceNoise = {value:noise};
      shader.fragmentShader = 'uniform sampler2D surfaceNoise;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>', `
          vec3 world = cameraPosition - vViewPosition * mat3(viewMatrix);
          vec2 uv = world.xz + world.y*vec2(.37,.81);
          float grit = texture2D(surfaceNoise,uv*.065).r-.5;
          float stain = texture2D(surfaceNoise,world.xz*.012+world.y*.0006).r-.5;
          float wash = texture2D(surfaceNoise,uv*.0014).r-.5;
          outgoingLight *= 1. + .32*grit + .21*stain + .24*wash;
          // Street level sits in the shadow of the towers and rail deck.
          outgoingLight *= .64 + .36*smoothstep(2.,32.,world.y);
          float shade = (1.-smoothstep(1.6,4.,abs(world.x-15.55))) * (1.-smoothstep(5.,7.,world.y));
          outgoingLight *= 1.-.5*shade;
          float frontage = min(abs(world.x+20.3),abs(world.x-29.3));
          outgoingLight += vec3(.127,.067,.028)*exp(-frontage*.76)*(1.-smoothstep(1.,4.,world.y));
          #include <opaque_fragment>
        `);
    };
    batches.forEach((data, i) => {
      const material = i ? new THREE.MeshBasicMaterial() : concrete;
      const mesh = new THREE.InstancedMesh(unit, material, data.length);
      data.forEach(([matrix,color], j) => {
        mesh.setMatrixAt(j,matrix);
        mesh.setColorAt(j,color);
      });
      scene.add(mesh);
    });
  }
  return { box, beam, finish };
}

const silver = 0x949fb7, steel = 0x455472, slate = 0x293956;
const ice = 0xd0eaff, pearl = 0xfff1d9, red = 0xff2946;

function district(scene, random, {box,beam}) {
  const { tower, storefront, finish } = curtainWalls(scene,random);
  function framed(x,z,w,d,h,options={}) {
    const shape = tower(x,z,w,d,h,options);
    const { bottoms, tops } = shape;
    for (let j=0; j<4; j++) {
      const k = (j+1)%4;
      beam(bottoms[j], tops[j], .36, silver);
      beam(tops[j], tops[k], .46, steel);
      if (options.crown) {
        const [ax,ay,az] = tops[j], [bx,by,bz] = tops[k];
        beam([ax,ay+.23,az],[bx,by+.23,bz],.14, ice, 2.6);
      }
      if (j===0 || j===2) {
        const [ax,ay,az] = tops[j];
        box(ax,ay+.45,az,.29,.29,.29,red,5);
      }
    }
    return shape;
  }
  function mast([x,y,z], height) {
    box(x,y+height/2,z,.26,height,.26,silver);
    box(x,y+height/2,z+.154,.079,height,.08,ice,2.7);
    box(x,y+height,z,.26,.3,.26,red,6);
  }

  // A flared pair of piers encloses the dark glass of the near tower.
  const near = framed(52,-147,25,33,142,{floor:2.52, glass:.48, brightness:.84});
  for (const s of [-1,1]) {
    const profile = [[0,8],[12,6.3],[26,2.9],[43,2.3],[52,1],[142,1]];
    for (let j=1; j<profile.length; j++) {
      const [y1,dx1] = profile[j-1], [y2,dx2] = profile[j];
      const a = [52+s*(11.2+dx1), y1,-130.4];
      const b = [52+s*(11.2+dx2), y2,-130.4];
      beam(a,b,3.55,silver,0,4.12);
      if(j>1) box(a[0],y1,-130.4,3.52,.32,4.095,silver);
      beam([a[0]+s*1.77,y1,-128.3],[b[0]+s*1.77,y2,-128.3],.084,ice,3);
      beam([a[0]-s*1.88,y1,-128.3],[b[0]-s*1.88,y2,-128.3],.28,steel);
    }
  }
  for (let j=0; j<3; j++) {
    const y = j*45;
    beam([39.34,y,-161],[39.34,y+21,-131],.65,silver);
    beam([39.34,y+21,-131],[39.34,y+45,-161],.65,silver);
  }
  mast(near.tops[0], 16);
  const west = framed(-7.5,-247,18,19,174,{yaw:.69, floor:2.26, trim:.06, brightness:1.27});
  for (const j of [0,1]) {
    function edge(k,y) {
      const t = y/174, [x,,z] = west.bottoms[k], [u,,v] = west.tops[k];
      return [x+(u-x)*t,y,z+(v-z)*t];
    }
    for (let y=3; y<147; y+=52) {
      beam(edge(j,y),edge(j+1,y+26),.4,silver);
      beam(edge(j+1,y+26),edge(j,y+52),.4,silver);
    }
    for (const y of [22,23.6,51,53.2,70,73,105,107,110,125,137,139,143,148,160]) {
      beam(edge(j,y),edge(j+1,y),.19,ice,2.1);
    }
  }
  const needle = framed(47,-260,23,22,158,{yaw:.075,slope:14,floor:2.44,glass:.77});
  box(38,78,-248,5.4,156,2.1,0x899bbd);
  mast([36.4,139,-246.8],44);
  beam([36,15,-246.7],[36,157,-246.7],.17,ice,3.2);
  for (let j=0; j<2; j++) {
    const y=j*38+8;
    beam([37,y,-247],[59,y+19,-248.8],.43,silver);
    beam([59,y+19,-248.8],[37,y+38,-247],.37,steel);
  }
  mast(needle.tops[2],5);
  const twin = framed(33,-390,15,20,160,{slope:9,trim:.09});
  mast(twin.tops[0],19);
  framed(114,-226,15,21,89,{yaw:.32,slope:-6,trim:.12});
  framed(-30,-118,16,21,94,{yaw:-.27,trim:.08,glass:.73});
  framed(83,-123,12,19,116,{yaw:-.29,trim:.09});
  for (const x of [-34, 98]) {
    const arch = framed(x,-150,16,23,66,{yaw:.23,trim:.075,glass:1.36,crown:true});
    for(let i=0;i<2;i++) {
      const [a,,z] = arch.bottoms[i], [b,,u] = arch.tops[1-i];
      beam([a,12,z],[b,65,u],.18,ice,2.15);
    }
  }

  // Stepped lower rooftops keep the boulevard's sightlines open.
  for (let s of [-1,1]) {
    for (let i=0; i<10; i++) {
      const z = -i*23-13;
      const x = s===1 ? 38 : -29;
      const h = 6.1 + random()*(i%3===1?4.5:2.8);
      if (s===1 && i===6) continue;
      tower(x,z,17,22,h, {floor:3.6,brightness:1.32});
      box(x,h,z,17.7,.7,22.8,silver);
      box(x,h+.44,z,17.12,.18,22.21,slate);
      box(x-s*8.71,h+.52,z,.23,.37,22.8,steel);
      for (const dz of [-6.2,6.2]) {
        const vent = x-s*(i%2 ? 4.3 : 5.7);
        box(vent,h+.86,z+dz,1.68,.79,2.78,steel);
        box(vent,h+1.27,z+dz,1.78,.092,2.87,silver);
        for(let j=-2;j<=2;j++) box(vent-s*.845,h+.88+j*.107,z+dz,.064,.056,2.53,slate);
      }
      box(x,h-.48,z,17.68,.086,22.8,ice,1.54);
      box(x,4.5,z,18,.76,22.8,steel);
      box(x,4.04,z,18,.105,22.8,pearl,2.2);
      for(let j=-9; j<=9; j+=4.5) {
        box(x-s*8.66,2.1,z+j,.38,4.2,.36,silver);
        storefront(x-s*8.725,z+j+1.6,s,random()<.5,.13+random()*.47);
        for(let k=0;k<4;k++) {
          box(x-s*8.78,1.79,z+j+.39+k*.82,.09,3.34,.056,slate);
        }
        box(x-s*8.78,2.6,z+j+1.57,.081,.071,3.31,slate);
        box(x-s*8.85,3.12,z+j+1.57,.16,.098,3.31,pearl,1.83);
      }
    }
    for (let i=0; i<22; i++) {
      const z = -i*32-9;
      const x = (s>0 ? 57 : -46) + s*random()*7;
      if (s>0 && (i===4 || i===5 || i===8)) continue;
      const h = 25+random()*(i<3?90:54);
      const w = 14+random()*12, d = 17+random()*10;
      if (i===3 && s>0) continue;
      const shape = framed(x,z,w,d,h,{
        yaw:random()*.42-.21, trim:random()*.13, floor:2.3+random()*1.25,
        slope:random()<.26 ? random()*13 : 0, crown:i%6===1
      });
      if(i%3===0) mast(shape.tops[1], 6+random()*12);
      if (i===1 || i===2) {
        for(let k=0;k<4;k++) {
          const end = (k+1)%4;
          const a = shape.bottoms[k], b = shape.tops[end];
          const corner = shape.tops[k];
          for(const f of [.075,.18,.28]) {
            const along = shape.bottoms[end];
            beam([a[0]+(along[0]-a[0])*f,0,a[2]+(along[2]-a[2])*f],
                 [corner[0]+(b[0]-corner[0])*f,corner[1]+(b[1]-corner[1])*f,corner[2]+(b[2]-corner[2])*f],
                 .124,silver);
          }
          beam(a,b,.19,ice,1.68);
        }
      } else if(i%2===0) {
        for (let j=1;j<h/13;j++) box(x,j*12,z,w+.4,.27,d+.4,steel);
      } else {
        beam(shape.bottoms[0],shape.tops[0],.153,ice,1.8);
      }
    }
  }
  for(let i=0; i<264; i++) {
    const s = random()>.5?1:-1;
    const z = 8-random()*695;
    const x = s*(79+random()*310);
    const h = 32 + random() * (Math.abs(x/z)>.73?182:83);
    const shape = tower(x,z,13+random()*23,12+random()*19,h, {
      yaw:random()*1.1, slope:random()**3*18,trim:random()*.15, brightness:.7+random()*.62
    });
    if(i%7===0) mast(shape.tops[0],18);
    if(i%9===0) beam(shape.bottoms[0],shape.tops[0],.18,ice,2.12);
  }
  for (let i=0; i<28; i++) {
    tower(random()*87-43,-390-random()*290,9+random()*23,22,20+random()*74,{yaw:random()});
  }
  for (let i=-7; i<=7; i++) {
    const x = i*22, z = 29+random()*32, h = 42+random()*131;
    const shape = framed(x,z,18,17,h,{yaw:random()*.53,glass:.6,brightness:1.8});
    if (i%2) beam(shape.bottoms[3],shape.tops[3],.51,ice,5);
  }
  finish();
}

function viaducts({box,beam}) {
  function span(x,y,z,length,across) {
    function girder(offset,dy,w,h,c,intensity,at=0,extent=length) {
      if (across) box(x+at,y+dy,z+offset,extent,h,w,c,intensity);
      else box(x+offset,y+dy,z+at,w,h,extent,c,intensity);
    }
    girder(0,-.67,3.75,.87,steel);
    girder(0,-.36,4.75,.61,silver);
    girder(0,-.015,4.57,.084,slate);
    for(const s of [-1,1]) {
      girder(s*2.377,-.34,.06,.058,ice,2.21);
      girder(s*2.36,-.48,.056,.062,slate);
      girder(s*1.894,-.86,.106,.13,slate);
      girder(s*1.04,.068,.22,.17,silver);
      girder(s*1.89,.015,.09,.09,steel);
      girder(s*2.24,.062,.23,.24,steel);
      girder(s*2.24,.194,.18,.03,silver);
      for(let t=-length/2+3;t<length/2;t+=5.66) {
        girder(s*2.36,-.245,.12,.58,slate,0,t,.12);
        girder(s*1.88,-.79,.2,.58,steel,0,t,.2);
      }
    }
  }
  span(15.55,7.39,-138,306,false);
  for (let z=-8;z>-285;z-=17) {
    box(15.55,3.23,z,.94,6.46,1.22,0x808da9);
    box(15.55,.21,z,1.61,.42,1.77,steel);
    for (const s of [-1,1]) {
      beam([15.55,4.63,z],[15.55+s*1.7,6.68,z],.49,silver,0,1.17);
    }
  }
  span(0,14.57,-92,305,true);
  span(0,18.6,-191,302,true);
  for(const x of [-16,24]) {
    box(x,7,-92,1.13,14,1.66,steel);
    box(x,9,-191,1.13,18,1.66,steel);
  }
}

function foliageMap(random) {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.canvas.width = ctx.canvas.height = 256;
  for(let i=0;i<4400;i++) {
    const a = random()*Math.PI*2, r = random()**.66*(101+14*Math.sin(7*a)+11*Math.cos(13*a));
    const x = 128+Math.cos(a)*r, y = 128+Math.sin(a)*r;
    const c = 19+random()*132+(256-y)*.43;
    ctx.fillStyle = `rgb(${c*.74},${c},${c*.46})`;
    ctx.beginPath();
    ctx.ellipse(x,y,2.1,1+random()*4,random()*Math.PI,0,Math.PI*2);
    ctx.fill();
  }
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function stopDisplays(scene, stops) {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.canvas.width = 256;
  ctx.canvas.height = 512;
  ctx.fillStyle = '#172635';
  ctx.fillRect(0,0,256,512);
  ctx.fillStyle = '#ffb34d';
  ctx.fillRect(0,0,256,10);
  ctx.font = 'bold 76px sans-serif';
  ctx.fillText('M24',18,88);
  ctx.fillStyle = '#ccd7d3';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('CENTRAL',18,134);
  ctx.fillRect(0,164,256,311);
  ctx.fillStyle = '#286787';
  ctx.fillRect(37,204,7,224);
  ctx.font = 'bold 18px sans-serif';
  ['Meridian','Exchange','Civic Center','Park North','Central'].forEach((name,i)=>{
    const y = 204+i*56;
    ctx.beginPath();
    ctx.arc(40,y,10,0,Math.PI*2);
    ctx.fill();
    ctx.fillText(name,66,y+6);
  });
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const panels = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.04,2.08),
    new THREE.MeshBasicMaterial({map}),stops.length);
  stops.forEach(([x,z,yaw],i)=>{
    panels.setMatrixAt(i,new THREE.Matrix4().makeRotationY(yaw)
      .setPosition(x+.083*Math.sin(yaw),1.59,z+.083*Math.cos(yaw)));
  });
  scene.add(panels);
}

function avenues(scene, random, {box,beam}) {
  const pools = [];
  const stops = [];
  for(const [x,w] of [[0,.55],[11.03,1.14],[15.55,1.62],[-8.04,.86]]) {
    box(x,.11,-122,w,.22,268,0x71819a);
    box(x,.246,-122,w*.84,.16,268,0x223b38);
  }
  for(const x of [-16.8,24.3]) {
    box(x,.12,-122,9.64,.24,268,0x616d82);
    for(let z=0;z>-238;z-=2) box(x,.245,z,9.6,.01,.024,steel);
    for(let j=-4;j<5;j++) box(x+j,.245,-122,.018,.01,268,steel);
    box(x+Math.sign(x)*6,.09,-122,10,.17,268,slate);
    for(let z=-24;z>-230;z-=36) {
      const curb = x-Math.sign(x)*3.9;
      box(curb,3.12,z,2.52,.284,7.87,silver);
      box(curb,3.269,z,2.34,.025,7.68,steel);
      for(let j=-3;j<=3;j++) box(curb,3.29,z+j,2.38,.033,.048,silver);
      box(curb,2.956,z,2.211,.051,7.62,pearl,2.21);
      box(curb,.554,z,.577,.176,4.25,steel);
      const boardZ = z+3.51;
      const yaw = -Math.sign(x)*.47;
      box(curb,1.59,boardZ,1.16,2.31,.156,slate,0,yaw);
      box(curb,.396,boardZ,1.04,.33,.198,steel,0,yaw);
      stops.push([curb,boardZ,yaw]);
      box(curb+Math.sign(x)*.266,.92,z,.088,.56,4.25,steel);
      for (const dz of [-1.75,0,1.75]) box(curb,.697,z+dz,.49,.039,.055,silver);
      pools.push([curb,z,4,11,0xffb56f,.42]);
      for(const s of [-1,1]) {
        box(curb,1.58,z+3.122*s,.135,2.756,.134,steel);
        box(curb,.358,z+1.924*s,.423,.331,.24,steel);
      }
    }
  }
  stopDisplays(scene,stops);

  const foliage = [];
  for(const [x,gap] of [[-13.45,8],[21.15,9],[11.03,13]]) {
    for(let z=-8; z>-230; z-=gap) {
      const small = x===11.03;
      if (!small && Math.abs(z+24-36*Math.round((z+24)/36))<6) continue;
      const h = small ? .7+random()*.46 : 1.9+random()*2.1;
      box(x,.41,z,small?.88:1.84,.47,2.1,steel);
      if(!small) pools.push([x,z,6.5,6.5,0x000413,.87]);
      box(x,h/2,z,.14,h,.14,0x302d33);
      for(let i=0;i<20;i++) {
        const r = (.18+.19*random())*h;
        foliage.push([x+(random()-.5)*h*.63,h+(random()-.25)*h*.57,z+(random()-.5)*h*.63,r]);
      }
      for(let i=0;i<6;i++) {
        beam([x,h*.41,z],[x+(random()-.5)*.49*h,h*1.07,z+(random()-.5)*.49*h],.038,0x3d3835);
      }
    }
  }
  for(let i=0;i<900;i++) {
    foliage.push([0,.348,-i*.24,.301+random()*.07]);
  }
  const bushes = new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2),
    new THREE.MeshLambertMaterial({map:foliageMap(random),side:THREE.DoubleSide,alphaTest:.27,alphaToCoverage:true}),foliage.length);
  const obj = new THREE.Object3D();
  foliage.forEach(([x,y,z,r],i)=>{
    obj.position.set(x,y,z);
    obj.rotation.set(-random()*.84,(random()-.5)*1.94,random()-.5);
    obj.scale.set(r,1.08*r,r);
    obj.updateMatrix();
    bushes.setMatrixAt(i,obj.matrix);
    bushes.setColorAt(i,new THREE.Color().setScalar(.28+random()*.55));
  });
  scene.add(bushes);

  for(const x of [-12.39,11.03,19.99]) {
    const s = x<0 ? 1 : -1;
    for(let z=-15; z>-247; z-=22) {
      box(x,2.93,z,.082,5.86,.082,steel);
      beam([x,5.81,z],[x+s*.88,6.22,z],.11,steel);
      box(x+s*1.43,6.22,z,1.18,.11,.24,steel);
      box(x+s*1.43,6.15,z,1.17,.057,.22,0xffc180,6.2);
      box(x,.53,z,.189,1.06,.187,steel);
      if(x!==11.03) pools.push([x-s,z,8,10,0xffbc73,.2]);
    }
  }
  const ground = new THREE.PlaneGeometry(1,1);
  ground.rotateX(-Math.PI/2);
  ground.setAttribute('opacity',new THREE.InstancedBufferAttribute(
    new Float32Array(pools.map(pool=>pool[5])),1));
  const spill = new THREE.InstancedMesh(ground,new THREE.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader: `
      attribute float opacity;
      varying vec4 color;
      varying vec2 vUv;
      void main(){
        color = vec4(instanceColor,opacity);
        vUv = uv*2.-1.;
        gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec4 color;
      varying vec2 vUv;
      void main(){
        float falloff = max(1.-dot(vUv,vUv),0.);
        gl_FragColor = vec4(color.rgb,color.a*falloff*falloff);
      }`
  }),pools.length);
  pools.forEach(([x,z,w,d,c],i)=>{
    spill.setMatrixAt(i,new THREE.Matrix4().makeScale(w,1,d).setPosition(x,.25,z));
    spill.setColorAt(i,new THREE.Color(c));
  });
  scene.add(spill);
  for(const z of [-69,-142,-209]) {
    box(0,5.75,z,22.19,.112,.134,steel);
    box(-11.04,2.87,z,.157,5.74,.157,steel);
    for (const x of [-5.7,-2.2,8.52]) {
      box(x,5.38,z,.36,.96,.28,slate);
      for(let i=0;i<3;i++) {
        const active = z===-142?i===0:i===2;
        box(x,5.69-i*.31,z+.16,.201,.205,.07,active ? (i===0?red:0x35ffbf) : 0x182439,active?5:0);
      }
    }
  }
}

export function buildCity(scene, noise) {
  let seed = 92012;
  function random() {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed/4294967296;
  }
  sky(scene,noise);
  const parts = structures(scene,noise);
  district(scene,random,parts);
  viaducts(parts);
  avenues(scene,random,parts);
  parts.finish();
}
