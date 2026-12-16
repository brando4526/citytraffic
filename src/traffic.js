import * as THREE from 'three';

export const vehicleLayer = 1;

function glazing(scene, bus = false) {
  return new THREE.ShaderMaterial({
    defines: bus ? { BUS_GLASS: 1 } : {},
    transparent: bus,
    depthWrite: !bus,
    uniforms: {
      city: { value: scene.environment }, haze: {value: scene.fog.color},
      density: {value:scene.fog.density}
    },
    vertexShader: `
      varying vec3 p, n, local, localRay;
      void main() {
        local = position;
        n = mat3(instanceMatrix)*normal;
        p = (instanceMatrix*vec4(position,1.)).xyz;
        localRay = (p-cameraPosition)*mat3(instanceMatrix);
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform samplerCube city;
      uniform vec3 haze;
      uniform float density;
      varying vec3 p, n, local, localRay;
      void main(){
        vec3 ray = normalize(p-cameraPosition);
        vec3 r = reflect(ray, normalize(n));
        float f = pow(1.-abs(dot(ray,normalize(n))),3.);
        r.x += .085*sin(p.z*.16) + .045*local.x;
        r.y -= .08*cos(p.x*.23);
        vec3 env = textureCube(city,r).rgb;
        vec3 c = vec3(.003,.008,.014) + min(env,vec3(3.5)) * (.21+f*.61);
        float opacity = 1.;
        #ifdef BUS_GLASS
        // One front-facing layer of tinted glass over the actual cabin.
        float frit = 1.-smoothstep(1.31,1.47,local.y) + smoothstep(2.79,3.02,local.y);
        opacity = min(1.,.43+.41*f+.55*frit);
        c += min(env,vec3(1.5))*.13 + vec3(.008,.018,.024);
        c += vec3(.145,.089,.037)*exp(-abs(local.y-2.74)*6.);
        c *= (1.-.83*frit);
        #else
        vec3 view = normalize(localRay);
        if(local.y>1.55 && local.y<2.72 && abs(local.x)>1.5) {
          // Recess the seat backs, passengers and grab rails behind the glazing.
          vec2 cabin = local.zy + view.zy * (.38/max(.38,abs(view.x)));
          float seat = floor(cabin.x/1.12);
          float x = mod(cabin.x,1.12)-.56;
          float variation = fract(sin(seat*54.4+sign(local.x))*478.3);
          vec2 person = vec2(x+.17*variation-.09,cabin.y-2.04-.13*variation);
          float head = length(person*vec2(1.12,.85));
          float shoulders = length(vec2(person.x*.69,max(0.,person.y+.26)));
          float passenger = step(.4,variation)*(1.-smoothstep(.115,.158,min(head,shoulders)));
          float back = (1.-smoothstep(.19,.24,abs(x)))*(1.-smoothstep(1.82,1.9,cabin.y));
          float post = 1.-smoothstep(.009,.03,abs(x-.39));
          vec3 light = vec3(.19,.122,.063)*(.26+.74*smoothstep(1.74,2.58,cabin.y));
          light *= 1.-max(.88*passenger,.65*back);
          c += (light + vec3(.26,.16,.073)*post) * (1.-f);
        } else if (local.y<1.46 && abs(local.x)<.97 && abs(local.z)<2.) {
          vec2 cabin = local.xy + view.xy*.44;
          vec2 seat = vec2(abs(cabin.x)-.44,max(0.,cabin.y-1.09));
          float transmission = smoothstep(.14,.21,length(seat));
          c += vec3(.011,.015,.016)*transmission*smoothstep(.63,.98,cabin.y)*(1.-f);
        }
        #endif
        float d = length(p-cameraPosition)*density;
        gl_FragColor = vec4(mix(c,haze,1.-exp(-d*d)),opacity);
      }`
  });
}

function streetLighting(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    vec3 world = cameraPosition - vViewPosition * mat3(viewMatrix);
    vec3 lamp = vec3(world.x<0. ? -10.96 : (world.x<14.08 ? 9.6 : 18.56),6.15,0.) - world;
    lamp.z = 11.-mod(world.z+26.,22.);
    float spill = (1.-smoothstep(7.,11.,abs(lamp.z))) * (1.-smoothstep(3.,6.,world.y));
    spill *= 22./(6.+dot(lamp,lamp));
    vec3 l = normalize(mat3(viewMatrix)*lamp);
    float spec = max(0.,dot(normal,normalize(l+normalize(vViewPosition))));
    vec3 light = diffuseColor.rgb * max(0.,dot(normal,l))*.42 + vec3(3.8*pow(spec,96.));
    float deck = (1.-smoothstep(1.8,3.8,abs(world.x-15.55))) * (1.-smoothstep(5.,7.,world.y));
    outgoingLight *= (1.-.45*deck)*(.54+.46*smoothstep(.15,1.22,world.y));
    outgoingLight += light * vec3(1.,.57,.255) * spill;
    #include <opaque_fragment>
  `);
}

function cabinLighting(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    float overhead = .22 + .78*max(0.,dot(normal,viewMatrix[1].xyz));
    outgoingLight += diffuseColor.rgb*vec3(1.36,.94,.55)*overhead;
    #include <opaque_fragment>
  `);
}

function surfaces(scene) {
  function finish(color, metalness, roughness, envMapIntensity = 1) {
    return new THREE.MeshStandardMaterial({ color, metalness, roughness, envMapIntensity });
  }
  function lit(color, intensity) {
    return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) });
  }
  const materials = {
    Paint: new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:.59,roughness:.213,
      clearcoat:.92,clearcoatRoughness:.125,envMapIntensity:1.54}),
    Coach: finish(0xe3edff,.36,.29,1.26),
    Cobalt: finish(0x194c9a,.48,.23),
    Glass: glazing(scene),
    BusGlass: glazing(scene,true),
    Rail: new THREE.MeshStandardMaterial({color:0xf5ba68,metalness:.48,roughness:.32,emissive:0x80512c}),
    Upholstery: new THREE.MeshLambertMaterial({color:0x264b62,emissive:0x10252c}),
    Lining: new THREE.MeshLambertMaterial({color:0x887e72,emissive:0xab8965}),
    Tire: finish(0x10121d,0,.81),
    Chrome: finish(0xd6e2ee,.88,.17,2.14),
    Trim: finish(0x141b27,.43,.42),
    Alloy: finish(0x9eabbf,.67,.24,1.45),
    Intake: finish(0x070e1c,.4,.57),
    Seam: finish(0x3b4657,.26,.53),
    Seat: finish(0x1d293d,.35,.4),
    Jacket: finish(0xffffff,.07,.8),
    Skin: finish(0xb48f7c,0,.83),
    Plate: finish(0x873b41,.1,.4),
    LED: lit(0xe0f1ff,7.2),
    Tail: lit(0xff2614,5.6),
    Amber: lit(0xff8b30,2.73),
    Ruby: lit(0xff1a29,.9),
    Interior: lit(0xffe7bf,1.34)
  };
  materials.Paint.onBeforeCompile = materials.Coach.onBeforeCompile = streetLighting;
  materials.Upholstery.onBeforeCompile = cabinLighting;
  return materials;
}

function destination() {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.canvas.width = 512;
  ctx.canvas.height = 80;
  ctx.fillStyle = '#060912';
  ctx.fillRect(0,0,512,80);
  ctx.fillStyle = '#ffcd58';
  ctx.font = 'bold 58px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('M24  CENTRAL',256,60);
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(2.8,2.8,2.8) });
}

function walkingMaterial(base) {
  const material = base.clone();
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = position;
      // One metre per cycle, measured along the commuter's local +Z in either lane.
      float travel = dot(instanceMatrix[3].xz, instanceMatrix[2].xz);
      const float stance = .52;
      // Rise at mid-stance and keep a little bend in the knees at contact.
      float bob = .014 * cos(4. * PI * (fract(travel) - .5 * stance));
      if (position.y > .7) {
        transformed.y += bob;
      } else {
        float side = sign(position.x);
        float phase = fract(travel + (side < 0. ? .5 : 0.));
        float swing = max(0., (phase - stance) / (1. - stance));
        // Ease out of and back into the planted pose along a shallow arc.
        float advance = .5 - .5 * cos(PI * swing);
        float lift = .06 * 4. * advance * (1. - advance);
        vec2 ankle = vec2(.113 + lift, .5 * stance - phase + advance);
        // The exported legs have separate hip, knee and ankle rings (Y,Z).
        if (position.y < .3) {
          transformed.yz += ankle - vec2(.113, side * .247);
        } else {
          vec2 hip = vec2(.963 + bob, 0.);
          vec2 reach = ankle - hip;
          // Equal 45 cm links: the knee lies forward of the hip-ankle midpoint.
          float bend = sqrt(max(0., .45 * .45 - .25 * dot(reach, reach)));
          vec2 knee = .5 * (hip + ankle) + bend * normalize(vec2(reach.y, -reach.x));
          transformed.yz += knee - vec2(.529, .098 + side * .149);
        }
      }
    `);
  };
  return material;
}

function groundEffects(scene, cars, people, noise) {
  const geometry = new THREE.PlaneGeometry(1,1);
  geometry.rotateX(-Math.PI/2);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { noise: {value:noise} },
    vertexShader: `
      varying vec2 vUv, road;
      varying vec3 light;
      void main() {
        vUv = uv;
        light = instanceColor;
        vec4 world = instanceMatrix * vec4(position, 1.);
        road = world.xz;
        gl_Position = projectionMatrix * modelViewMatrix * world;
      }`,
    fragmentShader: `
      uniform sampler2D noise;
      varying vec2 vUv, road;
      varying vec3 light;
      void main() {
        vec2 p = abs(vUv*2.-1.);
        if (light.r == 0.) {
          float dist = mix(dot(p,p),dot(p*p,p*p),light.b);
          gl_FragColor = vec4(.001,.002,.009,light.g*(1.-smoothstep(.03,.92,dist)));
        } else {
          float grain = texture2D(noise,road*vec2(.056,.11)).r;
          float ripple = texture2D(noise,road*vec2(.005,.014)).r;
          float spec = exp(-p.x*7.)*.69 + exp(-p.x*p.x*5.)*.12;
          float falloff = pow(max(1.-p.y,0.),2.5);
          float streak = exp(-p.x*31.)*.16 * (1.-p.y);
          float beam = light.b*.086*(1.-smoothstep(.1,1.,p.x))*(1.-p.y);
          gl_FragColor = vec4(light,(spec*falloff + streak + beam)*(.16+grain+.71*ripple));
        }
      }`
  });
  const mesh = new THREE.InstancedMesh(geometry,material,cars*3+people);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const matrix = new THREE.Matrix4();
  // A zero red channel marks a contact shadow; green sets opacity and blue its squareness.
  const vehicleShadow = new THREE.Color(0,.97,1), footShadow = new THREE.Color(0,.62,0);
  const white = new THREE.Color(.72,.86,1.), red = new THREE.Color(1.,.046,.012);
  let index = 0;
  function put(x,y,z,w,length,color) {
    matrix.makeScale(w,1,length);
    matrix.setPosition(x,y,z);
    mesh.setMatrixAt(index,matrix);
    mesh.setColorAt(index++,color);
  }
  return {
    add(x,z,approach,bus) {
      put(x,.026,z,bus?4.5:3.57,bus?16.14:7.94,vehicleShadow);
      for (const s of [-1,1]) {
        const front = z+(bus?5.86:2.48);
        const length = approach ? 10.4 : 13.8;
        put(x+s*(bus?.975:.686),.039,front+.82,approach?2.18:1.84,length,approach?white:red);
      }
    },
    pedestrian(x,z) {
      put(x,.253,z,.68,1.04,footShadow);
    },
    update() {
      mesh.count = index;
      mesh.instanceColor.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
      index = 0;
    }
  };
}

const paint = [0xdce7fc,0x434952,0xaab7c2,0x703339,0xf4efe6,0x325975,0x202733,0xb6a896];
const jackets = [0x283341,0x364054,0x8f5146,0x929eb0,0x242631,0x3c6667,0x94714b];
const skinTones = [0xbe9074,0x865b47,0xcba287,0x674439,0xa0765a];

function passengers(seats, bus) {
  const riders = [];
  for (let i=0; i<seats.length; i+=3) {
    // The first seat is the driver. Occupancy stays fixed when a route wraps.
    const seed = (bus+1)*173 + i*37;
    if (i && THREE.MathUtils.seededRandom(seed) > .42) continue;
    const pose = new THREE.Matrix4().makeRotationY(i ? (THREE.MathUtils.seededRandom(seed+1)-.5)*.52 : 0);
    pose.scale(new THREE.Vector3(.84+.17*THREE.MathUtils.seededRandom(seed+3),
      .88+.18*THREE.MathUtils.seededRandom(seed+2),1));
    pose.setPosition(seats[i],seats[i+1],seats[i+2]);
    riders.push({pose, Jacket:new THREE.Color(i ? jackets[seed%jackets.length] : 0x264369),
      Skin:new THREE.Color(skinTones[seed%skinTones.length])});
  }
  return riders;
}

const lanes = [
  // lateral offset, speed toward camera, initial distances, bus route
  [ 2.84, 10.5,[16,47,67,82,105,137,157,176,197,210]],
  [ 5.842, 11.25,[36,55,72,93,101,124,146,182,196,213]],
  [ 8.865,-12.5,[19.2,38,61,85,101,122,144,171,198,209]],
  [-2.201, 10.75,[29,92,148,206], true],
  [13.183, 9.5,[28.6,52,108,175,212], true],
  [18.053,-12.25,[9,79,151,209], true],
  [-5.733,-12.75,[5,46,72,95,112,147,179,196,209]],
  [-9.953, 11,[23,49,85,104,136,151,173,202]]
];

export function createTraffic(scene, fleet, noise) {
  const materials = surfaces(scene);
  const cars = lanes.flatMap(([x,speed,distances,bus], lane) =>
    distances.map((distance,i)=>({
      x,speed,distance,bus,
      color: new THREE.Color(paint[(i*5+lane)%paint.length])
    })));
  const instances = {};
  function batch(geometry, material, size) {
    const mesh = new THREE.InstancedMesh(geometry,material,size);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  }
  const commuters = [-17.4, -15.9, 22.8, 24.2].flatMap((x,i) =>
    Array.from({length:10},(_,j)=>({
      x, speed: i%2 ? .87 : -.69,
      distance: 22*j + 13*Math.sin(j*14+i),
      color: new THREE.Color(jackets[(j+i)%jackets.length])
    })));
  const effects = groundEffects(scene,cars.length,commuters.length,noise);
  function model(root, size, riders) {
    const parts = [];
    for (const part of root.children) {
      if (!part.isMesh) continue;
      const key = part.material.name.replace(/^Fleet_/,'');
      if (!materials[key]) throw new Error(`Unknown fleet material: ${key}`);
      let material = materials[key];
      if (root.name==='Commuter') material = walkingMaterial(material);
      if (riders) {
        material = material.clone();
        material.onBeforeCompile = cabinLighting;
      }
      const mesh = batch(part.geometry,material,size);
      if (riders && (key==='Skin' || key==='Jacket')) {
        material.color.set(0xffffff);
        riders.forEach((rider,i) => mesh.setColorAt(i,rider[key]));
      }
      mesh.userData.tinted = key==='Paint' || (key==='Jacket' && !riders);
      parts.push(mesh);
    }
    return { parts, count:0 };
  }
  for (const [name,size] of Object.entries({Saloon:cars.length, Express:cars.length, Arrow:6,
    Carriage:4, Skimmer:3, Commuter:commuters.length})) {
    const root = fleet.getObjectByName(name);
    const body = instances[name] = model(root,size);
    if (name==='Saloon' || name==='Express') {
      const axles = root.children.filter(child => child.name.startsWith(name+'Axle'));
      if (!axles.length) throw new Error(`Missing axles for ${name}`);
      body.pivots = axles.map(axle => axle.position);
      instances[name+'Axle'] = model(axles[0],size*axles.length);
    }
  }
  const seats = fleet.getObjectByName('Express').userData.seats;
  if (!seats?.length || seats.length%3 !== 0) throw new Error('Missing or invalid Express seat anchors');
  const riders = cars.flatMap((car,i) => {
    if (!car.bus) return [];
    car.riders = passengers(seats,i);
    return car.riders;
  });
  instances.Rider = model(fleet.getObjectByName('Rider'),riders.length,riders);
  const sign = new THREE.PlaneGeometry(2.02,.345);
  sign.translate(0,2.861,5.884);
  instances.Express.parts.push(batch(sign,destination(),cars.length));
  for(const side of [-1,1]) {
    const trail = new THREE.PlaneGeometry(.064,32);
    trail.rotateX(Math.PI/2).translate(side*1.934,.69,-17.16);
    trail.setAttribute('color',new THREE.Float32BufferAttribute([
      1,1,1,.89, 1,1,1,.89, 1,1,1,0, 1,1,1,0
    ],4));
    instances.Skimmer.parts.push(batch(trail,new THREE.MeshBasicMaterial({
      vertexColors:true, side:THREE.DoubleSide, transparent:true, depthWrite:false,
      blending:THREE.AdditiveBlending
    }),3));
  }
  // All parts of a model share instance transforms, including each pair of wheels.
  const vehicles = Object.values(instances).filter(model => model !== instances.Commuter);
  for (const model of vehicles) {
    model.previous = model.parts[0].instanceMatrix.clone();
    for (const mesh of model.parts) {
      if (mesh.material.transparent) continue;
      mesh.layers.enable(vehicleLayer);
      mesh.geometry.setAttribute('previousInstance',model.previous);
    }
  }
  const matrix = new THREE.Matrix4();
  const partMatrix = new THREE.Matrix4();
  const scaleVector = new THREE.Vector3();
  function write(model, transform, color) {
    for(const part of model.parts) {
      part.setMatrixAt(model.count,transform);
      if (part.userData.tinted) part.setColorAt(model.count,color);
    }
    model.count++;
  }
  function place(name,x,y,z,angle,color,scale=1) {
    matrix.makeRotationY(angle);
    matrix.scale(scaleVector.setScalar(scale));
    matrix.setPosition(x,y,z);
    write(instances[name],matrix,color);
    return matrix;
  }
  function train(x,y,z,angle,coaches,scale=1) {
    for(let i=0; i<coaches; i++) {
      const length = i*15.13*scale;
      const rear = i===coaches-1;
      place(i===0 || rear ? 'Arrow' : 'Carriage',
        x-Math.sin(angle)*length,y,z-Math.cos(angle)*length,angle+(rear?Math.PI:0),null,scale);
    }
  }
  const wrap = THREE.MathUtils.euclideanModulo;
  function fly(time, x, slope, height, distance, speed) {
    // Stay over the boulevard, including the 33 m trail behind each drone.
    const z = 8-wrap(distance+8-speed*time,197);
    const scale = Math.min(1,(z+189)/14);
    place('Skimmer',x+slope*z,height,z,Math.atan(slope),null,scale);
  }
  return function animate(time) {
    for (const model of vehicles) {
      model.previous.copyArray(model.parts[0].instanceMatrix.array);
      model.previous.needsUpdate = true;
    }
    for(const car of cars) {
      const travel = car.speed*time;
      const z = 10-wrap(car.distance+10-travel,235);
      const name = car.bus ? 'Express' : 'Saloon';
      const body = place(name,car.x,.014,z,car.speed>0?0:Math.PI,car.color);
      for (const pivot of instances[name].pivots) {
        // The hub height is the tire radius. Use unwrapped distance for continuous rolling.
        partMatrix.makeRotationX(Math.abs(travel)/pivot.y).setPosition(pivot).premultiply(body);
        write(instances[name+'Axle'],partMatrix);
      }
      if (car.bus) {
        for (const rider of car.riders) {
          write(instances.Rider,partMatrix.multiplyMatrices(body,rider.pose));
        }
      }
      effects.add(car.x,z,car.speed>0,car.bus);
    }
    for(const person of commuters) {
      const z = 5-wrap(person.distance+5-person.speed*time,221);
      // The shoe soles sit 16.5 mm above the model origin.
      place('Commuter',person.x,.24-.0165,z,person.speed>0?0:Math.PI,person.color);
      effects.pedestrian(person.x,z);
    }
    effects.update();
    train(15.55,7.446,62-wrap(104-12*time,354),0,4);
    const crossing = wrap(152+14*time,400);
    train(180-crossing,14.626,-92,-Math.PI/2,3,.665);
    train(wrap(crossing+200,400)-180,18.656,-191,Math.PI/2,3);
    fly(time,-13,-.04,62,91,8.6);
    fly(time,27,.05,36,48,10.4);
    fly(time,24,.165,49,164,9.8);
    for(const model of Object.values(instances)) {
      for(const mesh of model.parts) {
        mesh.count = model.count;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.userData.tinted) mesh.instanceColor.needsUpdate = true;
      }
      model.count = 0;
    }
  };
}
