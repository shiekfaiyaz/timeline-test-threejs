 gsap.registerPlugin(ScrollTrigger);

/* DOM */
const canvas = document.getElementById("three-canvas");
const yearDisplay = document.getElementById("yearDisplay");
const sections = document.querySelectorAll(".year-section");
const years = Array.from(sections).map(s => parseInt(s.dataset.year));

/* THREE setup */
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xf2f7fb, 0.0018);

const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;

const camera = new THREE.PerspectiveCamera(50, window.innerWidth/window.innerHeight, 0.1, 5000);
camera.position.set(0,0,5);
scene.add(camera);

/* Lights */
const ambient = new THREE.AmbientLight(0xffffff,1.5);
scene.add(ambient);
const dirLight = new THREE.DirectionalLight(0xffffff,1.0);
dirLight.position.set(3,6,4);
scene.add(dirLight);

/* Group */
const group = new THREE.Group();
scene.add(group);

/* Constants */
const baseSize = 1.2;
const spacing = 10;

/* Textures */
const texLoader = new THREE.TextureLoader();
const imgLeft = texLoader.load("public/img1.jpg");
const imgRight = texLoader.load("public/img2.jpg");

/* Ball material */
const ballMat = new THREE.MeshStandardMaterial({
    color:0xffffff,
    metalness:0.7,
    roughness:0.2,
    envMapIntensity:1.0,
    emissive:0x000000
});

/* Shader for images */
const roundedFragment = `
uniform sampler2D map;
uniform float opacity;
varying vec2 vUv;
void main(){
  vec2 center = vec2(0.5);
  float dist = distance(vUv, center);
  vec4 texColor = texture2D(map,vUv);
  if(dist>0.5) discard;
  float alpha = smoothstep(0.5,0.48,dist);
  gl_FragColor = vec4(texColor.rgb,texColor.a*alpha*opacity);
}`;

function createCircleMesh(texture,size=1){
  const geom = new THREE.PlaneGeometry(size,size);
  const mat = new THREE.ShaderMaterial({
    uniforms:{
      map:{value:texture},
      opacity:{value:0.0}
    },
    vertexShader:`
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }
    `,
    fragmentShader: roundedFragment,
    transparent:true,
    side:THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geom,mat);
  mesh.userData.type = "image";
  return mesh;
}

/* Build continuous years with alternating positions */
let currentZ = 0;
years.forEach((yr,i)=>{
  const yearGroup = new THREE.Group();

  // flip positions every year
  const flip = i % 2 === 0 ? 1 : -1;

  // 1st image
  const first = createCircleMesh(imgLeft, baseSize);
  first.position.set(1 * flip, 1 * flip, currentZ);
  first.userData.index = 0;
  yearGroup.add(first);
  currentZ -= 4;

  // 2nd image
  const second = createCircleMesh(imgRight, baseSize);
  second.position.set(-1 * flip, -1 * flip, currentZ);
  second.userData.index = 1;
  yearGroup.add(second);
  currentZ -= 4;

  // Balls 3-4 between images
  const ballCount = THREE.MathUtils.randInt(3,4);
  const balls = [];
  for(let b=0;b<ballCount;b++){
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(1,64,64),
      ballMat
    );
    let tries=0;
    do{
      ball.position.set(
        THREE.MathUtils.randFloat(-1.5,1.5),
        THREE.MathUtils.randFloat(-0.5,0.5),
        THREE.MathUtils.randFloat(currentZ+2,currentZ+4)
      );
      tries++;
    } while(balls.some(b2=>ball.position.distanceTo(b2.position)<0.6) && tries<10);
    const s = THREE.MathUtils.randFloat(0.2,0.5);
    ball.scale.set(s,s,s);
    ball.userData = { type:"ball", baseScale:s };
    balls.push(ball);
    yearGroup.add(ball);
  }

  currentZ -= spacing*2; // gap before next year
  group.add(yearGroup);
});

/* Camera scroll */
const totalDepth = Math.abs(currentZ);
gsap.to(camera.position,{
  z:-totalDepth+5,
  ease:"none",
  scrollTrigger:{
    trigger: ".sections",
    start:"top top",
    end:"bottom bottom",
    scrub:0.6
  }
});

/* Smooth year scroll */
gsap.to({},{
  scrollTrigger:{
    trigger: ".sections",
    start:"top top",
    end:"bottom bottom",
    scrub:0.5,
    onUpdate: self => {
      const scrollProgress = self.progress*(years.length-1);
      const lower = Math.floor(scrollProgress);
      const upper = Math.ceil(scrollProgress);
      const t = scrollProgress-lower;
      const yearValue = Math.round(THREE.MathUtils.lerp(years[lower], years[upper]||years[lower], t));
      yearDisplay.textContent = yearValue;
    }
  }
});

/* Mouse parallax */
let mouseX=0,mouseY=0;
window.addEventListener("mousemove",e=>{
  mouseX = (e.clientX/window.innerWidth)*2 -1;
  mouseY = -(e.clientY/window.innerHeight)*2 +1;
});

/* Animate loop */
const tmpV = new THREE.Vector3();
function animate(){
  requestAnimationFrame(animate);
  const time = performance.now()*0.001;

  // Parallax camera
  const parallaxIntensity = 0.5;
  camera.position.x += (mouseX*parallaxIntensity - camera.position.x)*0.05;
  camera.position.y += (mouseY*parallaxIntensity - camera.position.y)*0.05;

  group.traverse(obj=>{
    if(!obj.userData) return;
    tmpV.setFromMatrixPosition(obj.matrixWorld);
    const dz = Math.abs(tmpV.z - camera.position.z);

    // IMAGE animation
    if(obj.userData.type==="image"){
      const maxDist = spacing*3;
      const t = THREE.MathUtils.clamp(1 - dz/maxDist,0,1);
      const dir = (obj.userData.index===0)? -1:1;
      obj.position.x = THREE.MathUtils.lerp(0,dir*2,t);
      const scaleVal = THREE.MathUtils.lerp(0.5,1.6,t);
      obj.scale.lerp(new THREE.Vector3(scaleVal,scaleVal,scaleVal),0.1);
      obj.material.uniforms.opacity.value = t;
    }

    // BALL animation
    if(obj.userData.type==="ball"){
      const maxDist = spacing*4;
      const t = THREE.MathUtils.clamp(1-dz/maxDist,0,1);
      const targetScale = THREE.MathUtils.lerp(obj.userData.baseScale*0.25,obj.userData.baseScale*1.4,t);
      obj.scale.lerp(new THREE.Vector3(targetScale,targetScale,targetScale),0.08);
      obj.position.y += Math.sin(time*0.6 + obj.position.x)*0.002;
      obj.rotation.y += 0.003 + 0.008*t;
    }
  });

  renderer.render(scene,camera);
}

window.onload = ()=>animate();

window.addEventListener("resize",()=>{
  camera.aspect = window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth,window.innerHeight);
});
