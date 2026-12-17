import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { crossings } from './flow.js';

export function createRoad(scene, noise) {
  const road = new Reflector(new THREE.PlaneGeometry(700,800), {
    textureWidth: 1, textureHeight: 1, multisample: 0,
    shader: {
      name: 'Rain polished asphalt',
      uniforms: {
        ...Reflector.ReflectorShader.uniforms,
        noise: {value:null}, fogColor: {value:scene.fog.color},
        crossings: {value:new THREE.Vector3(...crossings)}
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 mirrorUv;
        varying vec3 world;
        void main() {
          mirrorUv = textureMatrix * vec4(position,1.);
          world = (modelMatrix * vec4(position,1.)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
        }`,
      fragmentShader: `
        uniform sampler2D noise, tDiffuse;
        uniform vec3 fogColor, crossings;
        varying vec4 mirrorUv;
        varying vec3 world;
        float line(float x,float r){
          float aa = max(.003, fwidth(x)*.55);
          return 1.-smoothstep(r-aa, r+aa, abs(x));
        }
        void main(){
          vec2 p = world.xz;
          float x = p.x;
          float d = length(world - cameraPosition);
          float aggregate = texture2D(noise,p*vec2(.114,.247)).r-.5;
          float grain = texture2D(noise,p*.056).r-.5;
          float grooves = texture2D(noise,p*vec2(.062,.0012)).r-.5;
          float patches = texture2D(noise,p*vec2(.0012,.00054)).r-.5;
          float ripple = texture2D(noise,p*vec2(.005,.014)).r-.5;
          float lane = abs(mod(x-1.3,3.02)-1.51);
          if (x < 0.) lane = min(abs(x+2.2),min(abs(x+5.73),abs(x+9.95)));
          if (x > 11.) lane = min(abs(x-13.18),abs(x-18.05));
          float wear = 1.-smoothstep(.08,.35,abs(lane-.85)+.12*grooves);
          float wet = smoothstep(-.21,.28,patches+.26*ripple+.18*grooves-.19*wear);
          float roughness = mix(1.,.17,wet);
          vec2 uv = mirrorUv.xy/mirrorUv.w;
          float scatter = aggregate+.52*grain+.29*ripple;
          uv += vec2(grain*.008,scatter*.061)*roughness;
          vec3 reflection = texture2D(tDiffuse,uv).rgb * .40;
          for (int i=1; i<=4; i++){
            vec2 delta = vec2(.00055,.0051)*float(i)*roughness;
            reflection += (texture2D(tDiffuse,uv+delta).rgb +
                           texture2D(tDiffuse,uv-delta).rgb)*.075;
          }
          float fresnel = pow(max(0.,1.-abs(cameraPosition.y)/d), 3.);
          vec3 c = vec3(.023,.031,.041) * (1.+.57*grain+.31*grooves-.14*wear-.49*wet);
          c += min(reflection,vec3(4.)) * (.066+fresnel*.35+.26*wet) * (1.+grain*.54);
          c *= .65 + .35*smoothstep(.19,.68,abs(x));
          c *= .69 + .31*smoothstep(.49,1.02,abs(x-11.03));
          c *= .76 + .24*smoothstep(.85,1.71,abs(x-15.55));
          float dash = line(mod(p.y+1.,6.)-3.,1.34);
          float paint = (line(x-1.3,.053)+line(x-4.32,.069)+line(x-7.35,.069)+line(x+3.992,.062))*dash;
          float lampX = min(abs(x+10.96),min(abs(x-9.6),abs(x-18.56)));
          vec2 lamp = vec2(lampX,mod(p.y+26.,22.)-11.);
          c += vec3(.092,.051,.022) * exp(-dot(lamp,lamp)*.077) * (1.+grain);
          paint += line(x-.409,.042)+line(x+.413,.042)+line(x-10.343,.045);
          paint += line(x-11.753,.037)+line(x-14.588,.04)+line(x-16.49,.04);
          paint += line(x+7.43,.046)+line(x+11.73,.043)+line(x-19.21,.049);
          vec3 offsets = abs(crossings+p.y);
          float crossing = min(offsets.x,min(offsets.y,offsets.z));
          if (crossing<2.6 && x>-11.68 && x<10.34) {
            float stripes = line(mod(x+.45,.9)-.45,.24)*line(crossing,1.49);
            paint = .84*stripes+line(crossing-2.3,.145);
          }
          float pigment = clamp(.76+grain*.72+grooves*.34-.26*wet,0.,1.);
          c += paint * vec3(.235,.261,.28) * pigment;
          // Reflectors sit between the lane dashes; water gathers along the curb.
          float divider = min(abs(x-4.32),min(abs(x-7.35),abs(x+3.992)));
          float stud = line(divider,.063)*line(mod(p.y+4.,6.)-3.,.096);
          c += vec3(.74,.85,.92)*stud*(1.-smoothstep(30.,90.,d));
          float gutter = min(abs(x+11.68),abs(x-19.24));
          float drain = line(gutter,.18)*line(mod(p.y+6.,17.)-8.5,.44);
          float slots = line(mod(p.y,.108)-.054,.024);
          c = mix(c,vec3(.065,.074,.085)*(1.-.88*slots),drain);
          // Iron utility covers, a recessed rim and raised diagonal tread.
          vec2 lid = vec2(x-5.46,mod(p.y+34.,42.)-21.);
          float radius = length(lid);
          float tread = line(mod(lid.x+lid.y,.078)-.039,.012);
          vec3 iron = c*.42+vec3(.028+.027*tread+.034*grain);
          iron *= 1.-.78*line(radius-.319,.019);
          c = mix(c,iron,line(radius,.377)*(1.-smoothstep(35.,85.,d)));
          c *= .56 + .44*smoothstep(1.55,3.9,abs(x-15.55));
          gl_FragColor = vec4(mix(c,fogColor,smoothstep(120.,435.,d)),1.);
        }`
    }
  });
  road.material.uniforms.noise.value = noise;
  road.rotation.x = -Math.PI/2;
  road.position.z = -285;
  scene.add(road);
  return road;
}
