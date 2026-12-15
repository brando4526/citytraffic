import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

function asphalt() {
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

export function createRoad(scene) {
  const road = new Reflector(new THREE.PlaneGeometry(700,800), {
    textureWidth: 1, textureHeight: 1, multisample: 0,
    shader: {
      name: 'Rain polished asphalt',
      uniforms: {
        ...Reflector.ReflectorShader.uniforms,
        noise: {value:null}, fogColor: {value:scene.fog.color}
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
        uniform vec3 fogColor;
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
          float cracks = texture2D(noise,p*.003).r-.5;
          vec2 uv = mirrorUv.xy/mirrorUv.w;
          float scatter = aggregate+.39*grain+.13*grooves;
          uv += vec2(grain*.013,scatter*.094);
          vec3 reflection = texture2D(tDiffuse,uv).rgb * .36;
          for (int i=1; i<=4; i++){
            vec2 delta = vec2(.002,.0041)*float(i);
            reflection += (texture2D(tDiffuse,uv+delta).rgb +
                           texture2D(tDiffuse,uv-delta).rgb)*.08;
          }
          float fresnel = pow(1.-abs(cameraPosition.y)/d, 3.);
          float lane = abs(mod(p.x-1.3,3.02)-1.51);
          float wear = 1.-smoothstep(0.,.25,abs(lane-.85));
          vec3 c = vec3(.027,.044,.085) * (1.+.47*grain+.23*grooves+.14*cracks-.087*wear);
          c += min(reflection,vec3(1.7)) * (.064+fresnel*.19) * (1.+grain*.48+wear*.13);
          c *= .65 + .35*smoothstep(.19,.68,abs(x));
          c *= .69 + .31*smoothstep(.49,1.02,abs(x-11.03));
          c *= .76 + .24*smoothstep(.85,1.71,abs(x-15.55));
          float dash = line(mod(p.y+1.,6.)-3.,1.34);
          float paint = (line(x-1.3,.053)+line(x-4.32,.069)+line(x-7.35,.069)+line(x+3.992,.062))*dash;
          vec2 lamp = vec2(min(abs(x+10.96),abs(x-9.6)),mod(p.y+26.,22.)-11.);
          c += vec3(.031,.035,.039) * exp(-dot(lamp,lamp)*.082);
          paint += line(x-.409,.042)+line(x+.413,.042)+line(x-10.343,.045);
          paint += line(x-11.753,.037)+line(x-14.588,.04)+line(x-16.49,.04);
          paint += line(x+7.43,.046)+line(x+11.73,.043)+line(x-19.21,.049);
          c += paint * vec3(.208,.255,.335) * (.87+grain*.32);
          gl_FragColor = vec4(mix(c,fogColor,smoothstep(120.,435.,d)),1.);
        }`
    }
  });
  road.material.uniforms.noise.value = asphalt();
  road.rotation.x = -Math.PI/2;
  road.position.z = -285;
  scene.add(road);
  return road;
}
