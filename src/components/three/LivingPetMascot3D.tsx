import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PawPrint } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

interface LivingPetMascot3DProps {
  size?: number;
  className?: string;
}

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
 * Interactive 3D Living Pet Companion Mascot for the Pet Owner Workspace.
 * Responds to pointer movement, blinks naturally, bobs smoothly, and performs
 * a cheerful spin-bounce on click.
 */
export function LivingPetMascot3D({ size = 112, className = '' }: LivingPetMascot3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const { isDark } = useTheme();
  const darkRef = useRef(isDark);
  darkRef.current = isDark;

  const bounceImpulseRef = useRef(0);
  const [fallback, setFallback] = useState(false);

  const matsRef = useRef<{
    body?: THREE.MeshPhysicalMaterial;
    ear?: THREE.MeshStandardMaterial;
    halo?: THREE.MeshStandardMaterial;
  }>({});

  useEffect(() => {
    const mats = matsRef.current;
    if (!mats.body) return;
    if (isDark) {
      mats.body.color.set('#382E5C');
      mats.body.emissive.set('#4D36A8');
      mats.ear?.color.set('#A78BFA');
      mats.halo?.color.set('#66D9E8');
    } else {
      mats.body.color.set('#FFFFFF');
      mats.body.emissive.set('#7151D9');
      mats.ear?.color.set('#7151D9');
      mats.halo?.color.set('#0E9AA7');
    }
  }, [isDark]);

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
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 20);
    camera.position.set(0, 0.1, 4.4);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const ambient = new THREE.AmbientLight('#FFFFFF', 1.1);
    const key = new THREE.DirectionalLight('#FFFFFF', 1.65);
    key.position.set(2.5, 3.5, 4);
    scene.add(ambient, key);

    const buddy = new THREE.Group();
    scene.add(buddy);

    const disposables: Array<{ dispose: () => void }> = [];
    const dark = darkRef.current;

    const bodyGeo = new THREE.SphereGeometry(0.84, 32, 26);
    bodyGeo.scale(1.06, 0.94, 0.96);
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: dark ? '#382E5C' : '#FFFFFF',
      emissive: dark ? '#4D36A8' : '#7151D9',
      emissiveIntensity: 0.18,
      roughness: 0.18,
      metalness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    buddy.add(bodyMesh);
    disposables.push(bodyGeo, bodyMat);

    // Sculpted playful ears
    const earGeo = new THREE.ConeGeometry(0.26, 0.56, 20);
    const earMat = new THREE.MeshStandardMaterial({
      color: dark ? '#A78BFA' : '#7151D9',
      roughness: 0.28,
      metalness: 0.15,
    });
    const leftEar = new THREE.Mesh(earGeo, earMat);
    leftEar.position.set(-0.58, 0.78, 0.04);
    leftEar.rotation.z = 0.42;
    const rightEar = new THREE.Mesh(earGeo, earMat);
    rightEar.position.set(0.58, 0.78, 0.04);
    rightEar.rotation.z = -0.42;
    buddy.add(leftEar, rightEar);
    disposables.push(earGeo, earMat);

    // Expressive glowing cyan eyes
    const eyeGeo = new THREE.SphereGeometry(0.115, 18, 16);
    const eyeMat = new THREE.MeshStandardMaterial({
      color: '#66D9E8',
      emissive: '#66D9E8',
      emissiveIntensity: 0.85,
      roughness: 0.1,
    });
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.27, 0.14, 0.76);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.27, 0.14, 0.76);
    buddy.add(leftEye, rightEye);
    disposables.push(eyeGeo, eyeMat);

    // Cute warm nose emblem
    const noseGeo = new THREE.SphereGeometry(0.08, 16, 14);
    noseGeo.scale(1.25, 0.85, 0.8);
    const noseMat = new THREE.MeshStandardMaterial({
      color: '#F4A28C',
      roughness: 0.3,
    });
    const nose = new THREE.Mesh(noseGeo, noseMat);
    nose.position.set(0, -0.06, 0.83);
    buddy.add(nose);
    disposables.push(noseGeo, noseMat);

    // Floating holographic wellness ring
    const haloGeo = new THREE.TorusGeometry(1.18, 0.036, 14, 72);
    const haloMat = new THREE.MeshStandardMaterial({
      color: dark ? '#66D9E8' : '#0E9AA7',
      emissive: '#66D9E8',
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.5,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.set(1.25, 0.22, 0);
    halo.position.y = -0.18;
    buddy.add(halo);
    disposables.push(haloGeo, haloMat);

    matsRef.current = { body: bodyMat, ear: earMat, halo: haloMat };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const pointerTarget = { x: 0, y: 0 };
    const pointerCurr = { x: 0, y: 0 };

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerTarget.x = THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      pointerTarget.y = THREE.MathUtils.clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
    };
    const onPointerLeave = () => {
      pointerTarget.x = 0;
      pointerTarget.y = 0;
    };
    container.addEventListener('pointermove', onPointerMove, { passive: true });
    container.addEventListener('pointerleave', onPointerLeave);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };
    const onContextRestored = () => {
      setFallback(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const clock = new THREE.Clock();
    let rafId = 0;
    let disposed = false;

    const renderFrame = (elapsed: number, delta: number) => {
      pointerCurr.x = THREE.MathUtils.damp(pointerCurr.x, pointerTarget.x, 5, delta);
      pointerCurr.y = THREE.MathUtils.damp(pointerCurr.y, pointerTarget.y, 5, delta);

      bounceImpulseRef.current = THREE.MathUtils.damp(bounceImpulseRef.current, 0, 5.5, delta);

      buddy.position.y = Math.sin(elapsed * 2.1) * 0.08 + Math.sin(bounceImpulseRef.current * Math.PI) * 0.24;
      buddy.rotation.y = Math.sin(elapsed * 0.8) * 0.14 + pointerCurr.x * 0.42 + bounceImpulseRef.current * Math.PI * 2;
      buddy.rotation.x = pointerCurr.y * 0.22;

      leftEar.rotation.z = 0.42 + Math.sin(elapsed * 2.4) * 0.06;
      rightEar.rotation.z = -0.42 - Math.sin(elapsed * 2.4) * 0.06;
      halo.rotation.z += delta * 0.7;

      // Natural eye blink every ~4.2 seconds
      const blinkPhase = elapsed % 4.2;
      const eyeScaleY = blinkPhase > 4.02 ? 0.14 : 1;
      leftEye.scale.y = eyeScaleY;
      rightEye.scale.y = eyeScaleY;

      renderer.render(scene, camera);
    };

    if (prefersReducedMotion) {
      renderFrame(0.3, 0.016);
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
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      matsRef.current = {};
      envTarget.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [size]);

  if (fallback) {
    return (
      <button
        type="button"
        onClick={() => {
          bounceImpulseRef.current = 1;
        }}
        style={{ width: size, height: size }}
        className={`rounded-3xl bg-gradient-to-br from-[#7151D9] via-[#A78BFA] to-[#66D9E8] flex items-center justify-center text-white shadow-lg shrink-0 ${className}`}
        aria-label="PetOo companion mascot"
      >
        <PawPrint className="w-10 h-10" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        bounceImpulseRef.current = 1;
      }}
      title="Click your PetOo Companion Buddy"
      aria-label="Interactive 3D PetOo Companion Mascot"
      className={`shrink-0 select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-[#7151D9] rounded-3xl ${className}`}
      style={{ width: size, height: size }}
    >
      <div ref={mountRef} className="w-full h-full" />
    </button>
  );
}

export default LivingPetMascot3D;
