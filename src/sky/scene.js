import * as T from "three";
import { direction, spectrum } from "./catalog";
export function makeScene(canvas, objects) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(53, 1, 0.01, 300);
  const loader = new T.TextureLoader();
  const texture = (name) =>
    loader.load(`${import.meta.env.BASE_URL}assets/textures/${name}`);
  const space = texture("milkyway_bg.jpg");
  const dome = new T.Mesh(
    new T.SphereGeometry(200, 96, 64),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { map: { value: space }, intensity: { value: 1 } },
      vertexShader:
        "varying vec2 tex; void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `uniform float intensity;uniform sampler2D map; varying vec2 tex;
void main(){
vec3 c=texture2D(map,tex).rgb;
float v=max(0.,dot(c,vec3(.32,.48,.2))-.065);
vec3 base=vec3(.019,.033,.086);
vec3 dust=vec3(.49,.75,1.22)*v+vec3(.62,.24,.24)*smoothstep(.17,.76,v);
gl_FragColor=vec4(base+dust*intensity,1.);
}`,
    }),
  );
  // Align the equirectangular image to the galactic center and north galactic pole.
  const center = direction(266.405, -28.936),
    pole = direction(192.8595, 27.1283);
  dome.setRotationFromMatrix(
    new T.Matrix4().makeBasis(
      center,
      pole,
      new T.Vector3().crossVectors(center, pole).normalize(),
    ),
  );
  dome.renderOrder = -1;
  scene.add(dome);
  const geometry = new T.BufferGeometry(),
    pos = [],
    colors = [],
    sizes = [];
  for (const o of objects.filter((o) => o.type === "Star")) {
    pos.push(...o.v.clone().multiplyScalar(100).toArray());
    colors.push(...spectrum(o.bv).convertLinearToSRGB().toArray());
    sizes.push(6 + 39 * Math.pow(10, -0.166 * o.mag));
  }
  for (let [name, data, n] of [
    ["position", pos, 3],
    ["tint", colors, 3],
    ["size", sizes, 1],
  ])
    geometry.setAttribute(name, new T.Float32BufferAttribute(data, n));
  const points = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms: {
        sprite: { value: texture("star_glow.png") },
        scale: { value: 1 },
      },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `attribute float size;attribute vec3 tint;uniform float scale;varying vec3 col;
void main(){col=tint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=size*scale;}`,
      fragmentShader: `uniform sampler2D sprite; varying vec3 col;void main(){float l=texture2D(sprite,gl_PointCoord).r;gl_FragColor=vec4(col*l+vec3(.45*l*l),1.);}`,
    }),
  );
  scene.add(points);
  const moonMap = texture("moon_texture.jpg");
  moonMap.colorSpace = T.SRGBColorSpace;
  const moon = new T.Mesh(
    new T.SphereGeometry(1, 96, 64),
    new T.MeshBasicMaterial({ map: moonMap }),
  );
  scene.add(moon);
  return {
    renderer,
    camera,
    dome,
    render(body) {
      dome.material.uniforms.intensity.value = Math.min(1, camera.fov / 18);
      moon.position.copy(body.v).multiplyScalar(40);
      moon.scale.setScalar((40 * 1737.4) / body.range);
      moon.lookAt(0, 0, 0);
      moon.rotateY(-Math.PI / 2);
      points.material.uniforms.scale.value =
        renderer.getPixelRatio() * Math.min(2.2, (53 / camera.fov) ** 0.28);
      renderer.render(scene, camera);
    },
    dispose() {
      for (let o of [points, moon, dome]) {
        o.geometry.dispose();
        o.material.dispose();
      }
      for (let t of [space, moonMap, points.material.uniforms.sprite.value])
        t.dispose();
      renderer.dispose();
    },
  };
}
