import { MathUtils } from 'three';

export const crossings = [69,142,209];
export const curbStops = [24,60,96,132,168,204];
const loop = 235;
const lanes = [
  // Lateral offset, cruising speed toward camera, starting distances, bus route.
  [ 2.84, 10.5,[16,47,67,82,105,137,157,176,197,210]],
  [ 5.842, 11.25,[36,55,72,93,101,124,146,182,196,213]],
  [ 8.865,-12.5,[19.2,38,61,85,101,122,144,171,198,209]],
  [-2.201, 10.75,[29,92,148,206], true],
  [13.183, 9.5,[28.6,52,108,175,212], true],
  [18.053,-12.25,[9,79,151,209], true],
  [-5.733,-12.75,[5,46,72,95,112,147,179,196,209]],
  [-9.953, 11,[23,49,85,104,136,151,173,202]]
];
const halfLength = {Saloon:2.55,Hatch:2.15,Crossover:2.63,Coupe:2.46,Express:5.93};
const mix = ['Saloon','Crossover','Hatch','Saloon','Coupe','Crossover','Saloon','Hatch'];

// Each junction turns green about one block's travel time after the next.
export function signal(time, index) {
  const phase = (time+10+index*6.6)%27;
  return phase<18 ? 'green' : phase<21.5 ? 'amber' : 'red';
}

function accelerate(car, time, dt) {
  const {leader,distance,dir,speed,half} = car;
  const gap = MathUtils.euclideanModulo((distance-leader.distance)*dir,loop)-half-leader.half;
  let obstacle = Infinity;
  if (Math.abs(car.x)<11) {
    for (let i=0;i<crossings.length;i++) {
      const line = MathUtils.euclideanModulo((distance-crossings[i])*dir,loop)-half-2.3;
      const light = signal(time,i);
      if (light==='green' || line<0) continue;
      // Decide once at amber, not again while braking behind another vehicle.
      if (light==='amber') {
        if (car.amber!==i) {
          car.amber = i;
          car.clear = line<speed*speed/5.6+car.buffer;
        }
        if (car.clear) continue;
      } else if (car.amber===i) car.amber = null;
      obstacle = Math.min(obstacle,line);
    }
  } else if (car.stop!==undefined) {
    // Only the outer bus lane runs alongside the shelters. Alternate local stops.
    const stop = MathUtils.euclideanModulo(curbStops[car.stop]-distance,loop);
    if (stop<.8 && speed<.4) {
      car.depart ??= time+car.dwell;
      if (time>=car.depart) {
        car.stop = (car.stop+2)%curbStops.length;
        car.depart = null;
      }
    }
    obstacle = stop+car.buffer-.5;
  }

  // A moving leader needs less braking room than a stationary queue or stop line.
  const desired = car.buffer + Math.max(0,speed*(car.headway+(speed-leader.speed)/4.6));
  const stopping = car.buffer+speed*(car.headway+speed/4.6);
  const pressure = Math.max(desired/gap,stopping/Math.max(.1,obstacle));
  const acceleration = car.power*(1-(speed/car.cruise)**4-pressure**2);
  car.nextSpeed = Math.max(0,speed+Math.max(-5,acceleration)*dt);
  if (car.depart && car.nextSpeed<.1) car.nextSpeed = 0;
  const braking = car.nextSpeed<.35 || acceleration<-.85;
  car.brake = MathUtils.damp(car.brake,braking ? 1 : 0,braking ? 16 : 6,dt);
}

export function createFlow() {
  const cars = lanes.flatMap(([center,velocity,distances,bus],lane) => {
    const dir = Math.sign(velocity);
    let last;
    const group = distances.map((distance,i)=>{
      const seed = lane*1009+i*41+31;
      const random = offset => MathUtils.seededRandom(seed+offset);
      const choices = mix.filter(name=>name!==last);
      const name = bus ? 'Express' : choices[Math.floor(random(0)*choices.length)];
      last = name;
      const cruise = Math.abs(velocity)*(.87+.31*random(1));
      return {
        name,half:halfLength[name],dir,distance,cruise,travel:0,brake:0,
        x:center+(random(2)-.5)*(bus ? .08 : .27),
        power:(bus ? 1.31 : 2.08)+random(3)*.49,
        buffer:1.46+random(4)*.8,headway:.91+random(5)*.47,dwell:2.7+random(6)*2.6
      };
    });
    group.forEach((car,i)=>{
      car.leader = group[(i-dir+group.length)%group.length];
      car.leader.follower = car;
      const space = MathUtils.euclideanModulo((car.distance-car.leader.distance)*dir,loop);
      car.speed = Math.min(car.cruise,(space-car.half-car.leader.half-car.buffer)/car.headway);
      if (bus && dir<0) {
        const next = curbStops.findIndex(d=>d>car.distance);
        car.stop = (Math.max(0,next)+i%2)%curbStops.length;
        const stop = MathUtils.euclideanModulo(curbStops[car.stop]-car.distance,loop);
        car.speed = Math.min(car.speed,Math.sqrt(4*stop));
      }
    });
    return group;
  });
  let previous = 0;
  function advance(time) {
    while (previous<time) {
      const dt = Math.min(time-previous,1/30);
      // Compute all speeds before moving anyone, including the leader across the loop seam.
      for (const car of cars) accelerate(car,previous,dt);
      for (const car of cars) {
        const step = (car.speed+car.nextSpeed)*.5*dt;
        car.distance = MathUtils.euclideanModulo(car.distance+10-car.dir*step,loop)-10;
        car.travel += step;
        car.speed = car.nextSpeed;
      }
      previous += dt;
    }
  }
  return { cars,advance };
}
