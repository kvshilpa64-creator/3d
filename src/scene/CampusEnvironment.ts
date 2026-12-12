import * as THREE from 'three';
import { ProceduralTextures } from './materials';

export interface CampusEnvironmentHandle {
  group: THREE.Group;
  animate: (elapsed: number) => void;
  dispose: () => void;
}

export function createCampusEnvironment(textures: ProceduralTextures): CampusEnvironmentHandle {
  const group = new THREE.Group();
  group.name = 'SpatialEnvironment';
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Subtle dark obsidian architectural base plane under the single building (zero road/tree clutter)
  const groundGeo = new THREE.PlaneGeometry(240, 240);
  const groundMat = new THREE.MeshStandardMaterial({
    map: textures.campusGround,
    color: 0x050609,
    roughness: 0.94,
    metalness: 0.08,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = 0;
  group.add(groundMesh);
  disposables.push(groundGeo, groundMat);

  // 2. Subtle architectural footprint datum line directly beneath the building
  const datumGeo = new THREE.BoxGeometry(27, 0.02, 17);
  const datumEdgesGeo = new THREE.EdgesGeometry(datumGeo);
  datumGeo.dispose();
  const datumMat = new THREE.LineBasicMaterial({
    color: 0xe5c158,
    transparent: true,
    opacity: 0.16,
  });
  const datumWire = new THREE.LineSegments(datumEdgesGeo, datumMat);
  datumWire.position.set(0, 0.01, 0);
  group.add(datumWire);
  disposables.push(datumEdgesGeo, datumMat);

  // 3. Drifting White & Champagne-Gold Spatial Micro-Particles (matching video's star/telemetry field)
  const particleCount = 520;
  const positions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);

  const goldColor = new THREE.Color(0xfacc15);
  const whiteColor = new THREE.Color(0xe2e8f0);
  const warmIvory = new THREE.Color(0xfef08a);

  for (let i = 0; i < particleCount; i++) {
    const rx = Math.sin(i * 12.9898) * 43758.5453;
    const ry = Math.sin(i * 78.233) * 19341.123;
    const rz = Math.sin(i * 39.425) * 31942.771;
    const fx = rx - Math.floor(rx);
    const fy = ry - Math.floor(ry);
    const fz = rz - Math.floor(rz);

    positions[i * 3] = (fx - 0.5) * 85;
    positions[i * 3 + 1] = 0.5 + fy * 32;
    positions[i * 3 + 2] = (fz - 0.5) * 85;

    const c = i % 5 === 0 ? goldColor : i % 3 === 0 ? warmIvory : whiteColor;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const particleMat = new THREE.PointsMaterial({
    size: 0.36,
    map: textures.particleSprite,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const particleField = new THREE.Points(particleGeo, particleMat);
  group.add(particleField);
  disposables.push(particleGeo, particleMat);

  return {
    group,
    animate: (elapsed: number) => {
      particleField.rotation.y = elapsed * 0.012;
      particleField.position.y = Math.sin(elapsed * 0.35) * 0.25;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
