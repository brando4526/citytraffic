import * as THREE from 'three';
import { curtainWalls, sky } from './skyline.js';
import { crossings, curbStops, signal } from './flow.js';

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
  // Paint the inner leaves first, with sunlit tips and gaps between sprays.
  for(let i=0;i<32;i++) {
    const angle = i*2.4+random()*.6, radius = Math.sqrt(i/32)*(66+random()*29);
    const x = 128+Math.cos(angle)*radius, y = 128+Math.sin(angle)*radius;
    const shade = 38+random()*59+(190-y)*.24+radius*.37;
    for(let j=0;j<85;j++) {
      const a = random()*Math.PI*2, r = Math.sqrt(random())*28;
      const dy = Math.sin(a)*r;
      const c = shade+random()*67-dy*1.6;
      ctx.fillStyle = `rgb(${c*.76},${c},${c*.54})`;
      ctx.beginPath();
      ctx.ellipse(x+Math.cos(a)*r,y+dy,3+random()*3,2.2,a+random()-.5,0,Math.PI*2);
      ctx.fill();
    }
  }
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function plantings(scene, random, box, pools) {
  const wood = [], foliage = [];
  const obj = new THREE.Object3D(), up = new THREE.Vector3(0,1,0);
  function branch(a,b,r) {
    obj.position.lerpVectors(a,b,.5);
    obj.scale.set(r,a.distanceTo(b),r);
    obj.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());
    obj.updateMatrix();
    wood.push(obj.matrix.clone());
  }
  function spray(tip,r,tint,light) {
    obj.position.copy(tip);
    // Bias the curved sprays toward the boulevard viewpoint so they don't read edge-on.
    const facing = Math.atan2(-tip.x,-tip.z);
    obj.rotation.set(-.22-random()*.91,facing+(random()-.5)*1.94,random()*1.6-.8,'YXZ');
    obj.scale.set(r,r*(.73+random()*.46),r);
    obj.updateMatrix();
    foliage.push([obj.matrix.clone(),tint.clone().multiplyScalar(light)]);
  }
  for(const [x,gap] of [[-13.45,8],[21.15,9],[11.03,13]]) {
    const small = x===11.03;
    for(let z=-8; z>-230; z-=gap) {
      if (!small && Math.abs(z+24-36*Math.round((z+24)/36))<6) continue;
      const h = small ? .74+random()*.44 : 4.05+random()*1.87;
      const spread = small ? .345 : 1.18+random()*.78;
      const tint = new THREE.Color(.77+random()*.52,.8+random()*.22,.74+random()*.61);
      box(x,.41,z,small?.88:1.84,.47,2.1,steel);
      box(x,.652,z,small?.73:1.61,.02,1.87,0x362e2a);
      if(!small) pools.push([x,z,spread*4.5,spread*4.5,0x000413,.87]);

      const root = new THREE.Vector3(x,.65,z);
      const fork = new THREE.Vector3(x+(random()-.5)*h*.061,.65+h*.306,z+(random()-.5)*h*.06);
      const crown = new THREE.Vector3(x+(random()-.5)*spread*.54,.65+h*.85,z+(random()-.5)*spread*.54);
      branch(root,fork,h*.034);
      branch(fork,crown,h*.024);
      const phase = random()*Math.PI*2;
      for(let j=0;j<10;j++) {
        const t = j/10, a = phase+j*2.4+random()*.32;
        const start = fork.clone().lerp(crown,t*.86);
        const reach = spread*(.76+random()*.36)*(1-.62*t*t);
        const elbow = start.clone().add(new THREE.Vector3(.54*reach*Math.cos(a),h*.108,.54*reach*Math.sin(a)));
        branch(start,elbow,h*(.016-.008*t));
        spray(elbow,spread*.53,tint,.26+.27*t);
        for(const s of [-1,1]) {
          const dir = a+s*(.38+random()*.72);
          const tip = elbow.clone().add(new THREE.Vector3(.62*reach*Math.cos(dir),
            h*(.07+random()*.125),.62*reach*Math.sin(dir)));
          branch(elbow,tip,h*.008);
          const r = spread*(.34+random()*.21);
          spray(tip,r,tint,.36+.28*t);
          for(let k=0;k<3;k++) {
            const angle = dir+k*2.094;
            const bud = tip.clone().add(new THREE.Vector3(.58*r*Math.cos(angle),
              (random()-.33)*r,.58*r*Math.sin(angle)));
            spray(bud,r*.78,tint,.44+.32*t+random()*.27);
          }
        }
      }
    }
  }
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.59,1,1,7,1,true),
    new THREE.MeshLambertMaterial({color:0x544239}),wood.length);
  wood.forEach((matrix,i)=>trunks.setMatrixAt(i,matrix));
  scene.add(trunks);

  const hedge = new THREE.Color(.49,.59,.49);
  for(let i=0;i<900;i++) {
    spray(new THREE.Vector3(0,.348,-i*.24),.301+random()*.07,hedge,.62+random()*.53);
  }
  const tuft = new THREE.PlaneGeometry(2,2,3,3);
  const pos = tuft.attributes.position;
  for(let i=0;i<pos.count;i++) pos.setZ(i,.24*(1-pos.getX(i)**2-pos.getY(i)**2));
  tuft.computeVertexNormals();
  const leaves = new THREE.MeshLambertMaterial({
    map:foliageMap(random),side:THREE.DoubleSide,alphaTest:.27,alphaToCoverage:true
  });
  leaves.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 world = cameraPosition - vViewPosition * mat3(viewMatrix);
      float lampX = world.x < 0. ? -10.96 : (world.x < 14.08 ? 9.6 : 18.56);
      vec3 lamp = vec3(lampX-world.x,6.15-world.y,11.-mod(world.z+26.,22.));
      float glow = 5./(2.4+dot(lamp,lamp));
      outgoingLight += diffuseColor.rgb * (vec3(.065,.083,.102) + vec3(1.,.55,.19)*glow);
      #include <opaque_fragment>
    `);
  };
  const canopy = new THREE.InstancedMesh(tuft,leaves,foliage.length);
  foliage.forEach(([matrix,color],i)=>{
    canopy.setMatrixAt(i,matrix);
    canopy.setColorAt(i,color);
  });
  scene.add(canopy);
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
    for(const distance of curbStops) {
      const z = -distance;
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
  plantings(scene,random,box,pools);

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
  const heads = [-9.95,-5.73,-2.2,2.84,5.84,8.865];
  const bulbs = new THREE.InstancedMesh(new THREE.CircleGeometry(.106,12),
    new THREE.MeshBasicMaterial(),crossings.length*heads.length*3);
  const lens = new THREE.Matrix4();
  let index = 0;
  for(const distance of crossings) {
    const z = -distance;
    box(0,5.75,z,22.19,.112,.134,steel);
    box(-11.04,2.87,z,.157,5.74,.157,steel);
    for (const x of heads) {
      box(x,5.38,z,.36,.96,.28,slate);
      for(let i=0;i<3;i++) {
        box(x,5.819-i*.31,z+.18,.264,.026,.166,slate);
        bulbs.setMatrixAt(index++,lens.makeTranslation(x,5.69-i*.31,z+.146));
      }
    }
  }
  scene.add(bulbs);
  const colors = {red:new THREE.Color(red),amber:new THREE.Color(0xffaa26),green:new THREE.Color(0x35ffbf)};
  for (const color of Object.values(colors)) color.multiplyScalar(6);
  const off = new THREE.Color(0x152130);
  const previous = [];
  return time => {
    crossings.forEach((_,i)=>{
      const active = signal(time,i);
      if (previous[i]===active) return;
      previous[i] = active;
      let offset = i*heads.length*3;
      for (let j=0;j<heads.length;j++) {
        for (const name of ['red','amber','green']) {
          bulbs.setColorAt(offset++,name===active ? colors[name] : off);
        }
      }
      bulbs.instanceColor.needsUpdate = true;
    });
  };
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
  const updateSignals = avenues(scene,random,parts);
  parts.finish();
  return updateSignals;
}
