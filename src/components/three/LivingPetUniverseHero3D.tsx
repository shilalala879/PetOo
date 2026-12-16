import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Sparkles } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

interface LivingPetUniverseHero3DProps {
  className?: string;
  interactive?: boolean;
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
  setTimeout(cb, 16);
}

/**
 * Interactive 3D WebGL centerpiece for PETOO — The Living Pet Universe.
 * Renders a multi-part sculpted paw-core crystal, triple orbital wellness rings,
 * floating species care nodes, and bioluminescent stardust particles with
 * smooth pointer parallax, RoomEnvironment reflections, and full Light/Dark parity.
 */
export function LivingPetUniverseHero3D({
  className = '',
  interactive = true,
}: LivingPetUniverseHero3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const { isDark } = useTheme();
  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;

  const [webglUnsupported, setWebglUnsupported] = useState(false);

  const sceneRefs = useRef<{
    renderer?: THREE.WebGLRenderer;
    coreMat?: THREE.MeshPhysicalMaterial;
    pawMat?: THREE.MeshStandardMaterial;
    ringMats: THREE.MeshPhysicalMaterial[];
    nodeMats: THREE.MeshStandardMaterial[];
    particleMat?: THREE.PointsMaterial;
    ambientLight?: THREE.AmbientLight;
    keyLight?: THREE.DirectionalLight;
    rimLight?: THREE.PointLight;
  }>({ ringMats: [], nodeMats: [] });

  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs.renderer) return;

    if (isDark) {
      refs.coreMat?.color.set('#30294B');
      refs.coreMat?.emissive.set('#4D36A8');
      refs.pawMat?.color.set('#F6F3FF');
      refs.pawMat?.emissive.set('#66D9E8');
      refs.ringMats[0]?.color.set('#A78BFA');
      refs.ringMats[1]?.color.set('#66D9E8');
      refs.ringMats[2]?.color.set('#C4B5FD');
      refs.nodeMats.forEach((m, idx) => {
        m.color.set(idx % 2 === 0 ? '#66D9E8' : '#A78BFA');
        m.emissive.set(idx % 2 === 0 ? '#186E7A' : '#4C33A6');
      });
      refs.particleMat?.color.set('#C4B5FD');
      if (refs.ambientLight) refs.ambientLight.intensity = 0.85;
      if (refs.keyLight) refs.keyLight.intensity = 1.65;
      if (refs.rimLight) refs.rimLight.intensity = 2.4;
    } else {
      refs.coreMat?.color.set('#E7DEFF');
      refs.coreMat?.emissive.set('#7151D9');
      refs.pawMat?.color.set('#FFFFFF');
      refs.pawMat?.emissive.set('#7151D9');
      refs.ringMats[0]?.color.set('#7151D9');
      refs.ringMats[1]?.color.set('#0E9AA7');
      refs.ringMats[2]?.color.set('#A78BFA');
      refs.nodeMats.forEach((m, idx) => {
        m.color.set(idx % 2 === 0 ? '#B9E9EC' : '#A78BFA');
        m.emissive.set(idx % 2 === 0 ? '#0E9AA7' : '#7151D9');
      });
      refs.particleMat?.color.set('#7151D9');
      if (refs.ambientLight) refs.ambientLight.intensity = 1.1;
      if (refs.keyLight) refs.keyLight.intensity = 1.85;
      if (refs.rimLight) refs.rimLight.intensity = 1.6;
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
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnsupported(true);
      return;
    }

    const gl = renderer.getContext();
    if (!gl) {
      renderer.dispose();
      setWebglUnsupported(true);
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

    const dpr = Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.25 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth || 520, container.clientHeight || 460);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 520) / (container.clientHeight || 460),
      0.1,
      60
    );
    camera.position.set(0, 0.25, 7.6);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const ambientLight = new THREE.AmbientLight('#FFFFFF', isDarkRef.current ? 0.85 : 1.1);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight('#FFFFFF', isDarkRef.current ? 1.65 : 1.85);
    keyLight.position.set(4.5, 6, 5);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight('#66D9E8', isDarkRef.current ? 2.4 : 1.6, 18);
    rimLight.position.set(-4.2, -2.5, 3.6);
    scene.add(rimLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const disposables: Array<{ dispose: () => void }> = [];
    const dark = isDarkRef.current;

    const coreGeo = new THREE.IcosahedronGeometry(1.18, 3);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: dark ? '#30294B' : '#E7DEFF',
      emissive: dark ? '#4D36A8' : '#7151D9',
      emissiveIntensity: 0.28,
      roughness: 0.14,
      metalness: 0.08,
      transmission: 0.42,
      thickness: 1.2,
      ior: 1.45,
      clearcoat: 0.8,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.9,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    rootGroup.add(coreMesh);
    disposables.push(coreGeo, coreMat);

    const pawGroup = new THREE.Group();
    const pawMat = new THREE.MeshStandardMaterial({
      color: dark ? '#F6F3FF' : '#FFFFFF',
      emissive: dark ? '#66D9E8' : '#7151D9',
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.25,
    });
    disposables.push(pawMat);

    const padGeo = new THREE.SphereGeometry(0.46, 28, 24);
    padGeo.scale(1.18, 0.92, 0.48);
    const padMesh = new THREE.Mesh(padGeo, pawMat);
    padMesh.position.set(0, -0.18, 1.05);
    pawGroup.add(padMesh);
    disposables.push(padGeo);

    const toeGeo = new THREE.SphereGeometry(0.19, 20, 18);
    toeGeo.scale(0.95, 1.12, 0.6);
    disposables.push(toeGeo);
    const toePositions: Array<[number, number, number]> = [
      [-0.48, 0.34, 1.02],
      [-0.17, 0.56, 1.04],
      [0.17, 0.56, 1.04],
      [0.48, 0.34, 1.02],
    ];
    toePositions.forEach(([x, y, z]) => {
      const toe = new THREE.Mesh(toeGeo, pawMat);
      toe.position.set(x, y, z);
      pawGroup.add(toe);
    });
    rootGroup.add(pawGroup);

    const ringConfigs = [
      { radius: 2.08, tube: 0.048, tiltX: 1.05, tiltY: 0.35, color: dark ? '#A78BFA' : '#7151D9' },
      { radius: 2.58, tube: 0.036, tiltX: -0.78, tiltY: 0.62, color: dark ? '#66D9E8' : '#0E9AA7' },
      { radius: 3.04, tube: 0.026, tiltX: 0.42, tiltY: -0.92, color: dark ? '#C4B5FD' : '#A78BFA' },
    ];
    const rings: THREE.Mesh[] = [];
    const ringMats: THREE.MeshPhysicalMaterial[] = [];

    ringConfigs.forEach((cfg) => {
      const geo = new THREE.TorusGeometry(cfg.radius, cfg.tube, 20, 120);
      const mat = new THREE.MeshPhysicalMaterial({
        color: cfg.color,
        emissive: cfg.color,
        emissiveIntensity: 0.22,
        roughness: 0.18,
        metalness: 0.55,
        clearcoat: 1,
        transparent: true,
        opacity: 0.88,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(cfg.tiltX, cfg.tiltY, 0);
      rootGroup.add(mesh);
      rings.push(mesh);
      ringMats.push(mat);
      disposables.push(geo, mat);
    });

    const nodeSpecs = [
      { orbit: 2.08, speed: 0.52, phase: 0.4, tilt: [1.05, 0.35], size: 0.2 },
      { orbit: 2.08, speed: 0.52, phase: 3.55, tilt: [1.05, 0.35], size: 0.16 },
      { orbit: 2.58, speed: -0.38, phase: 1.3, tilt: [-0.78, 0.62], size: 0.22 },
      { orbit: 2.58, speed: -0.38, phase: 4.5, tilt: [-0.78, 0.62], size: 0.17 },
      { orbit: 3.04, speed: 0.28, phase: 2.4, tilt: [0.42, -0.92], size: 0.19 },
      { orbit: 3.04, speed: 0.28, phase: 5.5, tilt: [0.42, -0.92], size: 0.15 },
    ];
    const nodeGeo = new THREE.OctahedronGeometry(1, 0);
    disposables.push(nodeGeo);
    const nodeMats: THREE.MeshStandardMaterial[] = [];
    const nodes: Array<{
      pivot: THREE.Group;
      mesh: THREE.Mesh;
      orbit: number;
      speed: number;
      phase: number;
    }> = [];

    nodeSpecs.forEach((spec, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: idx % 2 === 0 ? (dark ? '#66D9E8' : '#B9E9EC') : '#A78BFA',
        emissive: idx % 2 === 0 ? (dark ? '#186E7A' : '#0E9AA7') : (dark ? '#4C33A6' : '#7151D9'),
        emissiveIntensity: 0.48,
        roughness: 0.22,
        metalness: 0.35,
      });
      nodeMats.push(mat);
      disposables.push(mat);

      const pivot = new THREE.Group();
      pivot.rotation.set(spec.tilt[0], spec.tilt[1], 0);
      const mesh = new THREE.Mesh(nodeGeo, mat);
      mesh.scale.setScalar(spec.size);
      pivot.add(mesh);
      rootGroup.add(pivot);
      nodes.push({ pivot, mesh, orbit: spec.orbit, speed: spec.speed, phase: spec.phase });
    });

    const particleCount = isSoftwareGl ? 90 : 180;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const r = 2.1 + Math.random() * 2.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.72;
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: dark ? '#C4B5FD' : '#7151D9',
      size: 0.055,
      transparent: true,
      opacity: 0.68,
      sizeAttenuation: true,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);
    disposables.push(particleGeo, particleMat);

    sceneRefs.current = {
      renderer,
      coreMat,
      pawMat,
      ringMats,
      nodeMats,
      particleMat,
      ambientLight,
      keyLight,
      rimLight,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const targetPointer = { x: 0, y: 0 };
    const currentPointer = { x: 0, y: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      if (!interactive) return;
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      targetPointer.x = THREE.MathUtils.clamp(nx, -1, 1);
      targetPointer.y = THREE.MathUtils.clamp(ny, -1, 1);
    };

    const handlePointerLeave = () => {
      targetPointer.x = 0;
      targetPointer.y = 0;
    };

    container.addEventListener('pointermove', handlePointerMove, { passive: true });
    container.addEventListener('pointerleave', handlePointerLeave);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 520;
      const h = container.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      setWebglUnsupported(true);
    };
    const handleContextRestored = () => {
      setWebglUnsupported(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const clock = new THREE.Clock();
    let rafId = 0;
    let isDisposed = false;

    const renderFrame = (elapsed: number, delta: number) => {
      currentPointer.x = THREE.MathUtils.damp(currentPointer.x, targetPointer.x, 4.5, delta);
      currentPointer.y = THREE.MathUtils.damp(currentPointer.y, targetPointer.y, 4.5, delta);

      rootGroup.rotation.y = elapsed * 0.14 + currentPointer.x * 0.36;
      rootGroup.rotation.x = Math.sin(elapsed * 0.4) * 0.08 + currentPointer.y * 0.24;
      rootGroup.position.y = Math.sin(elapsed * 0.9) * 0.1;

      coreMesh.rotation.y = -elapsed * 0.22;
      pawGroup.rotation.y = Math.sin(elapsed * 0.65) * 0.22;

      for (let i = 0; i < rings.length; i++) {
        rings[i].rotation.z += delta * (i % 2 === 0 ? 0.22 : -0.18);
      }

      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const angle = elapsed * node.speed + node.phase;
        node.mesh.position.set(
          Math.cos(angle) * node.orbit,
          Math.sin(angle) * node.orbit,
          0
        );
        node.mesh.rotation.x += delta * 0.8;
        node.mesh.rotation.y += delta * 1.1;
      }

      particles.rotation.y = -elapsed * 0.045 + currentPointer.x * 0.08;
      particles.rotation.x = currentPointer.y * 0.06;

      renderer.render(scene, camera);
    };

    if (prefersReducedMotion) {
      renderFrame(0.6, 0.016);
    } else if (isSoftwareGl) {
      const tickSoftware = () => {
        if (isDisposed) return;
        const delta = Math.min(clock.getDelta(), 0.05);
        renderFrame(clock.elapsedTime, delta);
        afterDrawSync(gl, () => {
          if (!isDisposed) rafId = requestAnimationFrame(tickSoftware);
        });
      };
      rafId = requestAnimationFrame(tickSoftware);
    } else {
      const tick = () => {
        if (isDisposed) return;
        const delta = Math.min(clock.getDelta(), 0.05);
        renderFrame(clock.elapsedTime, delta);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      isDisposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      envTarget.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRefs.current = { ringMats: [], nodeMats: [] };
    };
  }, [interactive]);

  if (webglUnsupported) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-3xl border border-[#7151D9]/20 bg-gradient-to-br from-[#E7DEFF]/70 via-[#FFFFFF] to-[#B9E9EC]/45 dark:from-[#30294B] dark:via-[#201C35] dark:to-[#11101D] p-8 text-center ${className}`}
      >
        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#7151D9] to-[#66D9E8] flex items-center justify-center text-white shadow-lg mb-4 animate-float-slow">
          <Sparkles className="w-9 h-9" />
        </div>
        <p className="font-display text-base font-bold text-[#29243D] dark:text-[#F6F3FF]">
          Living Pet Universe Core
        </p>
        <p className="mt-1 text-xs text-[#77718B] dark:text-[#AAA5C1]">
          Interactive multi-species care constellation
        </p>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`relative w-full h-full select-none ${className}`}
      aria-label="Interactive 3D Living Pet Universe visualization"
      role="img"
    />
  );
}

export default LivingPetUniverseHero3D;
