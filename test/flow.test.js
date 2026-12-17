import assert from 'node:assert/strict';
import test from 'node:test';
import { createFlow, crossings, curbStops, signal } from '../src/flow.js';

test('queues clear without overlap or crossing a red stop line, including after wraps', () => {
  const {cars,advance} = createFlow();
  const previous = cars.map(car=>car.distance);
  let queued = false;
  for (let frame=1;frame<=1200;frame++) {
    const time = frame/10;
    advance(time);
    cars.forEach((car,j)=>{
      const {leader,distance,half,dir} = car;
      assert.ok(Math.abs(distance-leader.distance)>half+leader.half);
      const step = (previous[j]-distance)*dir;
      previous[j] = distance;
      if (Math.abs(car.x)>11 || step<=0) return;
      for (const [i,d] of crossings.entries()) {
        const remaining = (distance-d)*dir-half-2.3;
        if (remaining<0 && remaining+step>=0) {
          assert.notEqual(signal(time+.1*remaining/step,i),'red');
        }
        if (remaining>0 && remaining<3 && car.speed<.3 && car.brake>.9) queued = true;
      }
    });
  }
  assert.ok(queued);
  assert.ok(cars.every(car=>car.travel>235));
});

test('curbside services dwell with brakes on, depart and cover every shelter', () => {
  const {cars,advance} = createFlow();
  const served = new Set();
  for (let second=1;second<=60;second++) {
    advance(second);
    for (const bus of cars.filter(car=>car.x>17)) {
      if (bus.speed!==0) continue;
      const stop = curbStops.find(d=>Math.abs(bus.distance-d)<1);
      if (stop!==undefined) {
        assert.ok(bus.brake>.9);
        served.add(stop);
      }
    }
  }
  assert.deepEqual(served,new Set(curbStops));
});
