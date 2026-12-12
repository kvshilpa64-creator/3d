import * as THREE from 'three';
import { FailureImpactLevel, OperationalState } from '../engine/types';

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export interface ProceduralTextures {
  facadeAlbedo: THREE.CanvasTexture;
  facadeEmissive: THREE.CanvasTexture;
  campusGround: THREE.CanvasTexture;
  solarPanel: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  particleSprite: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Subtle architectural glass grid texture (very low opacity mullion lines)
  const facadeCanvas = document.createElement('canvas');
  facadeCanvas.width = 256;
  facadeCanvas.height = 256;
  const fCtx = facadeCanvas.getContext('2d')!;
  fCtx.fillStyle = '#0a0c10';
  fCtx.fillRect(0, 0, 256, 256);

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = 256;
  emissiveCanvas.height = 256;
  const eCtx = emissiveCanvas.getContext('2d')!;
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 256, 256);

  const cols = 8;
  const rows = 4;
  const cellW = 256 / cols;
  const cellH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cellW;
      const y = r * cellH;
      fCtx.strokeStyle = 'rgba(212, 175, 55, 0.24)';
      fCtx.lineWidth = 1;
      fCtx.strokeRect(x + 2, y + 2, cellW - 4, cellH - 4);

      if ((r + c) % 3 === 0) {
        eCtx.fillStyle = 'rgba(229, 193, 88, 0.14)';
        eCtx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);
      }
    }
  }

  const facadeAlbedo = new THREE.CanvasTexture(facadeCanvas);
  facadeAlbedo.colorSpace = THREE.SRGBColorSpace;
  facadeAlbedo.wrapS = THREE.RepeatWrapping;
  facadeAlbedo.wrapT = THREE.RepeatWrapping;
  facadeAlbedo.anisotropy = maxAnisotropy;

  const facadeEmissive = new THREE.CanvasTexture(emissiveCanvas);
  facadeEmissive.colorSpace = THREE.SRGBColorSpace;
  facadeEmissive.wrapS = THREE.RepeatWrapping;
  facadeEmissive.wrapT = THREE.RepeatWrapping;
  facadeEmissive.anisotropy = maxAnisotropy;

  // 2. Dark CAD Spatial Blueprint Ground Grid
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = 512;
  groundCanvas.height = 512;
  const gCtx = groundCanvas.getContext('2d')!;
  gCtx.fillStyle = '#040508';
  gCtx.fillRect(0, 0, 512, 512);

  gCtx.strokeStyle = 'rgba(212, 175, 55, 0.07)';
  gCtx.lineWidth = 1;
  for (let i = 0; i <= 512; i += 32) {
    gCtx.beginPath();
    gCtx.moveTo(i, 0);
    gCtx.lineTo(i, 512);
    gCtx.stroke();
    gCtx.beginPath();
    gCtx.moveTo(0, i);
    gCtx.lineTo(512, i);
    gCtx.stroke();
  }
  gCtx.strokeStyle = 'rgba(229, 193, 88, 0.16)';
  gCtx.lineWidth = 1.25;
  for (let i = 0; i <= 512; i += 128) {
    gCtx.beginPath();
    gCtx.moveTo(i, 0);
    gCtx.lineTo(i, 512);
    gCtx.stroke();
    gCtx.beginPath();
    gCtx.moveTo(0, i);
    gCtx.lineTo(512, i);
    gCtx.stroke();
  }

  const campusGround = new THREE.CanvasTexture(groundCanvas);
  campusGround.colorSpace = THREE.SRGBColorSpace;
  campusGround.wrapS = THREE.RepeatWrapping;
  campusGround.wrapT = THREE.RepeatWrapping;
  campusGround.repeat.set(16, 16);
  campusGround.anisotropy = maxAnisotropy;

  // 3. Gold/Obsidian Architectural Roof Grid
  const solarCanvas = document.createElement('canvas');
  solarCanvas.width = 128;
  solarCanvas.height = 128;
  const sCtx = solarCanvas.getContext('2d')!;
  sCtx.fillStyle = '#0a0b0f';
  sCtx.fillRect(0, 0, 128, 128);
  sCtx.strokeStyle = 'rgba(229, 193, 88, 0.45)';
  sCtx.lineWidth = 1;
  for (let i = 0; i <= 128; i += 16) {
    sCtx.beginPath();
    sCtx.moveTo(i, 0);
    sCtx.lineTo(i, 128);
    sCtx.stroke();
    sCtx.beginPath();
    sCtx.moveTo(0, i);
    sCtx.lineTo(128, i);
    sCtx.stroke();
  }
  const solarPanel = new THREE.CanvasTexture(solarCanvas);
  solarPanel.colorSpace = THREE.SRGBColorSpace;
  solarPanel.anisotropy = maxAnisotropy;

  // 4. Soft Radial Contact Shadow
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shCtx = shadowCanvas.getContext('2d')!;
  const grad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  // 5. Crisp Micro-Square / Soft Glow Particle Sprite for Spatial Dust Motes
  const partCanvas = document.createElement('canvas');
  partCanvas.width = 32;
  partCanvas.height = 32;
  const pCtx = partCanvas.getContext('2d')!;
  pCtx.clearRect(0, 0, 32, 32);
  pCtx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  pCtx.fillRect(10, 10, 12, 12);
  pCtx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  pCtx.fillRect(6, 6, 20, 20);
  const particleSprite = new THREE.CanvasTexture(partCanvas);
  particleSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    facadeAlbedo,
    facadeEmissive,
    campusGround,
    solarPanel,
    contactShadow,
    particleSprite,
    dispose: () => {
      facadeAlbedo.dispose();
      facadeEmissive.dispose();
      campusGround.dispose();
      solarPanel.dispose();
      contactShadow.dispose();
      particleSprite.dispose();
    },
  };
}

export function getStateVisualColors(state: OperationalState, impactLevel: FailureImpactLevel) {
  if (state === 'failed') {
    if (impactLevel === 'primary') {
      return {
        accentHex: 0xef4444, // intense crimson wireframe & core
        secondaryWireHex: 0xfca5a5,
        emissiveHex: 0xdc2626,
        emissiveIntensity: 0.95,
        glassTintHex: 0x2a080c,
        ringHex: 0xf87171,
      };
    }
    return {
      accentHex: 0xf97316, // cascading secondary/tertiary failure orange
      secondaryWireHex: 0xfdba74,
      emissiveHex: 0xea580c,
      emissiveIntensity: 0.78,
      glassTintHex: 0x271206,
      ringHex: 0xfb923c,
    };
  }
  if (state === 'degraded') {
    return {
      accentHex: 0xf59e0b, // amber warning
      secondaryWireHex: 0xfde68a,
      emissiveHex: 0xd97706,
      emissiveIntensity: 0.65,
      glassTintHex: 0x241a07,
      ringHex: 0xfbbf24,
    };
  }
  if (state === 'recovering') {
    return {
      accentHex: 0x2dd4bf, // luminous teal recovery
      secondaryWireHex: 0x99f6e4,
      emissiveHex: 0x0d9488,
      emissiveIntensity: 0.72,
      glassTintHex: 0x072321,
      ringHex: 0x5eead4,
    };
  }
  if (state === 'recovered') {
    return {
      accentHex: 0x10b981, // vibrant emerald restored
      secondaryWireHex: 0xa7f3d0,
      emissiveHex: 0x059669,
      emissiveIntensity: 0.7,
      glassTintHex: 0x062319,
      ringHex: 0x34d399,
    };
  }
  // Nominal: Sleek Warm Champagne-Gold & Ivory Architectural Blueprint (matching video)
  return {
    accentHex: 0xe5c158, // warm champagne gold
    secondaryWireHex: 0x94a3b8, // subtle silver/ivory structural lines
    emissiveHex: 0xd4af37,
    emissiveIntensity: 0.52,
    glassTintHex: 0x0b0d13,
    ringHex: 0xd4af37,
  };
}
