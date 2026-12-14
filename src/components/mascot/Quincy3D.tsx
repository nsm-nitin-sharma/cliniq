"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

interface Quincy3DProps {
  className?: string;
  size?: "hero" | "mini";
  onInteract?: () => void;
  mood?: "idle" | "happy" | "listening";
}

export function Quincy3D({
  className = "",
  size = "hero",
  onInteract,
  mood = "idle",
}: Quincy3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const moodRef = useRef(mood);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const width = container.clientWidth || (size === "hero" ? 380 : 120);
    const height = container.clientHeight || (size === "hero" ? 380 : 120);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.15, 5.4);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    // Studio Lighting (Apple-like soft porcelain reflections)
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.3);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(3.5, 5, 5);
    scene.add(keyLight);

    const tealRimLight = new THREE.PointLight(0x14b8a6, 3.5, 12);
    tealRimLight.position.set(-3.2, 1.5, 2.5);
    scene.add(tealRimLight);

    const cobaltFillLight = new THREE.PointLight(0x3b82f6, 2.0, 12);
    cobaltFillLight.position.set(3.2, -1.5, 2);
    scene.add(cobaltFillLight);

    // Root Mascot Group
    const quincy = new THREE.Group();
    scene.add(quincy);

    // Materials
    const porcelainMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.16,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    });

    const tealMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f766e,
      roughness: 0.18,
      metalness: 0.15,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });

    const visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1320,
      roughness: 0.06,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });

    const eyeMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
    });

    const glowAccentMat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
    });

    // Head (Sleek rounded capsule-sphere)
    const headGeo = new THREE.SphereGeometry(1.02, 48, 48);
    headGeo.scale(1.06, 0.94, 0.96);
    const head = new THREE.Mesh(headGeo, porcelainMat);
    head.position.y = 0.28;
    quincy.add(head);

    // Visor Screen
    const visorGeo = new THREE.SphereGeometry(0.84, 48, 48);
    visorGeo.scale(1.05, 0.68, 0.56);
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 0.3, 0.6);
    quincy.add(visor);

    // Expressive Eyes Group (tracks pointer)
    const eyesGroup = new THREE.Group();
    eyesGroup.position.set(0, 0.31, 1.04);
    quincy.add(eyesGroup);

    const eyeGeo = new THREE.CapsuleGeometry(0.085, 0.13, 12, 24);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.26, 0, 0);
    eyesGroup.add(leftEye);

    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.26, 0, 0);
    eyesGroup.add(rightEye);

    // Cute Teal Cheek Blush Dots
    const cheekGeo = new THREE.SphereGeometry(0.055, 16, 16);
    cheekGeo.scale(1.3, 0.7, 0.4);
    const cheekMat = new THREE.MeshBasicMaterial({
      color: 0x14b8a6,
      transparent: true,
      opacity: 0.55,
    });
    const leftCheek = new THREE.Mesh(cheekGeo, cheekMat);
    leftCheek.position.set(-0.46, 0.14, 0.94);
    quincy.add(leftCheek);

    const rightCheek = new THREE.Mesh(cheekGeo, cheekMat);
    rightCheek.position.set(0.46, 0.14, 0.94);
    quincy.add(rightCheek);

    // Medical Pulse Antenna on top
    const stemGeo = new THREE.CylinderGeometry(0.035, 0.045, 0.32, 16);
    const stem = new THREE.Mesh(stemGeo, tealMat);
    stem.position.set(0, 1.28, 0);
    quincy.add(stem);

    const beaconGeo = new THREE.SphereGeometry(0.11, 24, 24);
    const beacon = new THREE.Mesh(beaconGeo, glowAccentMat);
    beacon.position.set(0, 1.46, 0);
    quincy.add(beacon);

    // Compact Torso
    const bodyGeo = new THREE.CapsuleGeometry(0.56, 0.42, 24, 36);
    const body = new THREE.Mesh(bodyGeo, porcelainMat);
    body.position.set(0, -0.78, 0);
    quincy.add(body);

    // Teal Chest Badge ("Q" emblem core)
    const badgeGeo = new THREE.TorusGeometry(0.16, 0.045, 16, 36);
    const badge = new THREE.Mesh(badgeGeo, tealMat);
    badge.position.set(0, -0.74, 0.54);
    quincy.add(badge);

    const qTailGeo = new THREE.CapsuleGeometry(0.035, 0.1, 8, 12);
    const qTail = new THREE.Mesh(qTailGeo, glowAccentMat);
    qTail.position.set(0.12, -0.86, 0.56);
    qTail.rotation.z = Math.PI / 4;
    quincy.add(qTail);

    // Cute Floating Hands
    const handGeo = new THREE.SphereGeometry(0.17, 24, 24);
    handGeo.scale(0.9, 1.15, 0.9);
    const leftHand = new THREE.Mesh(handGeo, porcelainMat);
    leftHand.position.set(-0.88, -0.68, 0.18);
    quincy.add(leftHand);

    const rightHand = new THREE.Mesh(handGeo, porcelainMat);
    rightHand.position.set(0.88, -0.68, 0.18);
    quincy.add(rightHand);

    // Orbiting "Q" Stethoscope Halo Ring
    const haloGeo = new THREE.TorusGeometry(1.48, 0.035, 16, 80);
    const haloMat = new THREE.MeshPhysicalMaterial({
      color: 0x14b8a6,
      roughness: 0.2,
      metalness: 0.4,
      transparent: true,
      opacity: 0.72,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = Math.PI / 2.4;
    halo.rotation.y = -0.25;
    halo.position.y = -0.15;
    quincy.add(halo);

    // Soft Ground Shadow Disc
    const shadowGeo = new THREE.CircleGeometry(1.15, 48);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.08,
    });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -1.62;
    scene.add(shadow);

    // Interaction & Spring Physics State
    let targetRotX = 0;
    let targetRotY = 0;
    let currentRotX = 0;
    let currentRotY = 0;
    let velX = 0;
    let velY = 0;

    let pointerNormX = 0;
    let pointerNormY = 0;
    let isPointerDown = false;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let dragRotOffsetY = 0;
    let dragRotOffsetX = 0;

    let hopVelocity = 0;
    let hopY = 0;
    let spinImpulse = 0;
    let isHovered = false;
    let blinkTimer = 0;
    let nextBlinkAt = 3.2;

    const handleWindowPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      pointerNormX = THREE.MathUtils.clamp((e.clientX - cx) / 450, -1, 1);
      pointerNormY = THREE.MathUtils.clamp((e.clientY - cy) / 450, -1, 1);

      if (isPointerDown) {
        const dx = e.clientX - lastPointerX;
        const dy = e.clientY - lastPointerY;
        dragRotOffsetY += dx * 0.012;
        dragRotOffsetX = THREE.MathUtils.clamp(
          dragRotOffsetX + dy * 0.008,
          -0.6,
          0.6
        );
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      isPointerDown = true;
      setIsDragging(true);
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      container.setPointerCapture(e.pointerId);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (isPointerDown) {
        isPointerDown = false;
        setIsDragging(false);
        try {
          container.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
    };

    const handleClick = () => {
      // Trigger joyful spring hop + spin
      hopVelocity = 0.14;
      spinImpulse += Math.PI * 2;
      onInteract?.();
    };

    const handlePointerEnter = () => {
      isHovered = true;
    };
    const handlePointerLeave = () => {
      isHovered = false;
    };

    window.addEventListener("pointermove", handleWindowPointerMove, {
      passive: true,
    });
    container.addEventListener("pointerdown", handlePointerDown);
    container.addEventListener("pointerup", handlePointerUp);
    container.addEventListener("pointercancel", handlePointerUp);
    container.addEventListener("click", handleClick);
    container.addEventListener("pointerenter", handlePointerEnter);
    container.addEventListener("pointerleave", handlePointerLeave);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (!prefersReducedMotion) {
        // Gentle levitation
        const floatY = Math.sin(elapsed * 2.1) * 0.09;

        // Spring hop physics
        hopVelocity -= hopY * 0.18;
        hopVelocity *= 0.84;
        hopY += hopVelocity;

        quincy.position.y = floatY + hopY;
        shadow.scale.setScalar(1 - (floatY + hopY) * 0.25);
        shadowMat.opacity = THREE.MathUtils.clamp(
          0.09 - (floatY + hopY) * 0.05,
          0.02,
          0.12
        );

        // Spring rotation towards cursor + drag release
        if (!isPointerDown) {
          dragRotOffsetY *= 0.9;
          dragRotOffsetX *= 0.9;
        }
        spinImpulse *= 0.9;

        targetRotY = pointerNormX * 0.42 + dragRotOffsetY + spinImpulse;
        targetRotX = pointerNormY * 0.22 + dragRotOffsetX;

        const stiffness = 0.12;
        const damping = 0.78;
        velY = (velY + (targetRotY - currentRotY) * stiffness) * damping;
        velX = (velX + (targetRotX - currentRotX) * stiffness) * damping;
        currentRotY += velY;
        currentRotX += velX;

        quincy.rotation.y = currentRotY;
        quincy.rotation.x = currentRotX;

        // Eyes track pointer inside visor
        eyesGroup.position.x = THREE.MathUtils.lerp(
          eyesGroup.position.x,
          pointerNormX * 0.11,
          0.15
        );
        eyesGroup.position.y = THREE.MathUtils.lerp(
          eyesGroup.position.y,
          0.31 - pointerNormY * 0.08,
          0.15
        );

        // Natural blinking + happy squint on hover/listening
        blinkTimer += dt;
        let eyeScaleY = 1;
        if (blinkTimer > nextBlinkAt) {
          const blinkPhase = (blinkTimer - nextBlinkAt) / 0.16;
          if (blinkPhase < 1) {
            eyeScaleY = Math.max(0.08, Math.abs(Math.cos(blinkPhase * Math.PI)));
          } else {
            blinkTimer = 0;
            nextBlinkAt = 2.6 + Math.random() * 2.5;
          }
        } else if (isHovered || moodRef.current === "happy") {
          eyeScaleY = 0.72; // warm happy squint
        }
        leftEye.scale.y = THREE.MathUtils.lerp(leftEye.scale.y, eyeScaleY, 0.3);
        rightEye.scale.y = THREE.MathUtils.lerp(
          rightEye.scale.y,
          eyeScaleY,
          0.3
        );

        // Antenna beacon pulse (faster when listening)
        const pulseSpeed = moodRef.current === "listening" ? 9 : 3.2;
        const beaconScale = 1 + Math.sin(elapsed * pulseSpeed) * 0.14;
        beacon.scale.setScalar(beaconScale);

        // Orbiting halo
        halo.rotation.z = elapsed * 0.55;

        // Cute waving hands
        const waveAmp = isHovered ? 0.22 : 0.06;
        leftHand.position.y = -0.68 + Math.sin(elapsed * 3.2) * waveAmp;
        rightHand.position.y =
          -0.68 + Math.sin(elapsed * 3.2 + Math.PI) * waveAmp;
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", handleWindowPointerMove);
      container.removeEventListener("pointerdown", handlePointerDown);
      container.removeEventListener("pointerup", handlePointerUp);
      container.removeEventListener("pointercancel", handlePointerUp);
      container.removeEventListener("click", handleClick);
      container.removeEventListener("pointerenter", handlePointerEnter);
      container.removeEventListener("pointerleave", handlePointerLeave);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [size, onInteract]);

  return (
    <div
      ref={containerRef}
      aria-label="Quincy, the interactive 3D Cliniq mascot"
      role="img"
      className={`select-none touch-none ${
        isDragging ? "cursor-grabbing" : "cursor-grab"
      } ${className}`}
    />
  );
}
