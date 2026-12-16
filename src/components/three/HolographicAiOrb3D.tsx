import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Sparkles } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export type AiOrbState = 'idle' | 'thinking' | 'active';

interface HolographicAiOrb3DProps {
  state?: AiOrbState;
  size?: number;
  className?: string;
}

const COLOR_DARK_CORE = new THREE.Color('#A78BFA');
const COLOR_LIGHT_CORE = new THREE.Color('#7151D9');
const COLOR_EMISSIVE_THINKING = new THREE.Color('#66D9E8');
const COLOR_EMISSIVE_IDLE = new THREE.Color('#7151D9');

function afterDrawSync(gl: WebGLRenderingContext | WebGL2RenderingContext, cb: () => void) {
  if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) {
      const check = () => {
        const res = gl.clientWaitSync(sync, 0, 0);
        if (res === gl.TIMEOUT_EXPIRED) {
          setTimeout(check, 4);
        } else {
          gl.deleteSync(sync);
          cb();
        }
      };
      setTimeout(check, 4);
      return;
    }
  }
  setTimeout(cb, 20);
}

/**
 * Compact 3D Holographic AI Pet Care Orb built with Three.js.
 * Smoothly shifts speed & emissive radiance across idle, thinking, and active states.
 */
export function HolographicAiOrb3D({
  state = 'idle',
  size = 92,
  className = '',
}: HolographicAiOrb3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const { isDark } = useTheme();
  const stateRef = useRef<AiOrbState>(state);
  const darkRef = useRef(isDark);
  stateRef.current = state;
  darkRef.current = isDark;

  const coreMatRef = useRef<THREE.MeshPhysicalMaterial | null>(null);

  useEffect(() => {
    const mat = coreMatRef.current;
    if (!mat) return;
    mat.color.copy(isDark ? COLOR_DARK_CORE : COLOR_LIGHT_CORE);
    mat.emissive.copy(state === 'thinking' ? COLOR_EMISSIVE_THINKING : COLOR_EMISSIVE_IDLE);
  }, [isDark, state]);

  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFallback(true);
      return;
    }

    const gl = renderer.getContext();
    if (!gl) {
      renderer.dispose();
      setFallback(true);
      return;
    }

    let isSoftwareGl = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const str = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
        isSoftwareGl = /SwiftShader|llvmpipe|Mesa/i.test(str);
      }
    } catch {
      isSoftwareGl = false;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.2 : 2));
    renderer.setSize(size, size);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.width = `${size}px`;
    renderer.domElement.style.height = `${size}px`;
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 20);
    camera.position.set(0, 0, 4.1);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const ambient = new THREE.AmbientLight('#FFFFFF', 1.0);
    const key = new THREE.DirectionalLight('#FFFFFF', 1.8);
    key.position.set(2.5, 3, 4);
    scene.add(ambient, key);

    const group = new THREE.Group();
    scene.add(group);

    const coreGeo = new THREE.IcosahedronGeometry(0.84, 2);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: darkRef.current ? '#A78BFA' : '#7151D9',
      emissive: stateRef.current === 'thinking' ? '#66D9E8' : '#7151D9',
      emissiveIntensity: 0.42,
      roughness: 0.15,
      metalness: 0.18,
      clearcoat: 1,
      transparent: true,
      opacity: 0.92,
    });
    coreMatRef.current = coreMat;
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    group.add(coreMesh);

    const innerGeo = new THREE.OctahedronGeometry(0.45, 0);
    const innerMat = new THREE.MeshStandardMaterial({
      color: '#66D9E8',
      emissive: '#66D9E8',
      emissiveIntensity: 0.65,
      roughness: 0.15,
      metalness: 0.4,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    group.add(innerMesh);

    const ringGeo = new THREE.TorusGeometry(1.16, 0.045, 16, 72);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#66D9E8',
      emissive: '#66D9E8',
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.6,
    });
    const ring1 = new THREE.Mesh(ringGeo, ringMat);
    ring1.rotation.set(1.05, 0.4, 0);
    const ring2 = new THREE.Mesh(ringGeo, ringMat);
    ring2.rotation.set(-0.9, -0.5, 0);
    group.add(ring1, ring2);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let rafId = 0;
    let disposed = false;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };
    const handleContextRestored = () => {
      setFallback(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const renderFrame = (elapsed: number, delta: number) => {
      const currentState = stateRef.current;
      const speedMult = currentState === 'thinking' ? 2.8 : currentState === 'active' ? 1.75 : 1.0;

      coreMat.emissiveIntensity =
        currentState === 'thinking'
          ? 0.65 + Math.sin(elapsed * 6) * 0.2
          : currentState === 'active'
          ? 0.52
          : 0.36;

      coreMesh.rotation.y += delta * 0.5 * speedMult;
      coreMesh.rotation.x += delta * 0.25 * speedMult;
      innerMesh.rotation.y -= delta * 0.9 * speedMult;
      ring1.rotation.z += delta * 0.9 * speedMult;
      ring2.rotation.z -= delta * 0.75 * speedMult;

      const scalePulse =
        currentState === 'thinking' ? 1 + Math.sin(elapsed * 5) * 0.06 : 1 + Math.sin(elapsed * 2) * 0.025;
      group.scale.setScalar(scalePulse);

      renderer.render(scene, camera);
    };

    if (prefersReducedMotion) {
      renderFrame(0.4, 0.016);
    } else if (isSoftwareGl) {
      const tickSw = () => {
        if (disposed) return;
        const delta = Math.min(clock.getDelta(), 0.05);
        renderFrame(clock.elapsedTime, delta);
        afterDrawSync(gl, () => {
          if (!disposed) rafId = requestAnimationFrame(tickSw);
        });
      };
      rafId = requestAnimationFrame(tickSw);
    } else {
      const tick = () => {
        if (disposed) return;
        const delta = Math.min(clock.getDelta(), 0.05);
        renderFrame(clock.elapsedTime, delta);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      coreMatRef.current = null;
      envTarget.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [size]);

  if (fallback) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-gradient-to-br from-[#7151D9] via-[#A78BFA] to-[#66D9E8] flex items-center justify-center text-white shadow-lg ${className}`}
      >
        <Sparkles className="w-6 h-6" />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      style={{ width: size, height: size }}
      className={`shrink-0 select-none ${className}`}
      aria-label="PetOo AI holographic orb"
      role="img"
    />
  );
}

export default HolographicAiOrb3D;
