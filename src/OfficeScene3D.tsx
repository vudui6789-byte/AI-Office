import { useEffect, useRef, useState } from "react";
import { Pause, Play, Route } from "lucide-react";
import type { PhaseKey } from "./workflow";

interface OfficeScene3DProps {
  phaseKey?: PhaseKey;
  isWaitingApproval: boolean;
  activeAgents: number;
  projectTitle?: string;
}

const phaseRoom: Record<PhaseKey, string> = {
  A: "reception",
  B: "research",
  C: "studio",
  D: "boardroom",
  E: "build",
  F: "build",
  G: "quality",
  H: "operations",
};

const phaseOrder: PhaseKey[] = ["A", "B", "C", "D", "E", "F", "G", "H"];

const roomLayout = [
  { id: "reception", x: -4.4, z: -2.6, w: 2.1, d: 1.7, agents: 1 },
  { id: "research", x: -1.25, z: -2.6, w: 3.4, d: 1.7, agents: 4 },
  { id: "studio", x: 2.65, z: -2.6, w: 3.1, d: 1.7, agents: 3 },
  { id: "build", x: -3.35, z: 0.2, w: 3.8, d: 2.1, agents: 3 },
  { id: "quality", x: 0.55, z: 0.2, w: 2.8, d: 2.1, agents: 2 },
  { id: "boardroom", x: 3.75, z: 0.2, w: 2.25, d: 2.1, agents: 1 },
  { id: "operations", x: 0, z: 3, w: 5.3, d: 1.8, agents: 3 },
] as const;

function phaseLabel(phaseKey?: PhaseKey, isWaitingApproval?: boolean) {
  if (!phaseKey) return "Đang chờ một workflow mới";
  if (isWaitingApproval) return `Phase ${phaseKey} đang chờ quyết định của con người`;
  return `Phase ${phaseKey} đang được thực thi`;
}

export function OfficeScene3D({ phaseKey, isWaitingApproval, activeAgents, projectTitle }: OfficeScene3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const pausedRef = useRef(false);
  const syncLoopRef = useRef<(() => void) | null>(null);
  const [paused, setPaused] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [ready, setReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    pausedRef.current = paused;
    syncLoopRef.current?.();
  }, [paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    let disposed = false;
    let cleanupScene = () => {};
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(motionQuery.matches);

    void import("three").then((THREE) => {
      if (disposed) return;

      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: window.devicePixelRatio <= 1.5,
          alpha: false,
          powerPreference: "high-performance",
        });
      } catch {
        setFallback(true);
        return;
      }

      const styles = getComputedStyle(document.documentElement);
      const color = (token: string, fallbackColor: string) => styles.getPropertyValue(token).trim() || fallbackColor;
      const palette = {
        background: color("--scene-background", "#07111e"),
        floor: color("--scene-floor", "#0b1725"),
        room: color("--scene-room", "#17283a"),
        roomEdge: color("--scene-room-edge", "#35516b"),
        active: color("--scene-active", "#42d8c5"),
        review: color("--scene-review", "#ff8a65"),
        agent: color("--scene-agent", "#8ca0b5"),
        route: color("--scene-route", "#f2c46d"),
      };

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.shadowMap.enabled = window.innerWidth >= 768;
      renderer.shadowMap.type = THREE.PCFShadowMap;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(palette.background);
      scene.fog = new THREE.FogExp2(palette.background, 0.035);

      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
      const cameraBase = new THREE.Vector3(8.4, 7.3, 10.8);
      camera.position.copy(cameraBase);
      camera.lookAt(0, 0.25, 0.1);

      const world = new THREE.Group();
      world.rotation.y = -0.055;
      scene.add(world);

      const ambient = new THREE.HemisphereLight(0x9ed9ff, 0x06101b, 1.8);
      scene.add(ambient);

      const keyLight = new THREE.DirectionalLight(0xcdeaff, 3.2);
      keyLight.position.set(-3, 8, 6);
      keyLight.castShadow = renderer.shadowMap.enabled;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 24;
      keyLight.shadow.camera.left = -8;
      keyLight.shadow.camera.right = 8;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -7;
      scene.add(keyLight);

      const accentLight = new THREE.PointLight(
        isWaitingApproval ? palette.review : palette.active,
        28,
        13,
        2,
      );
      accentLight.position.set(1.5, 4.2, -1);
      scene.add(accentLight);

      const floorGeometry = new THREE.BoxGeometry(13.5, 0.16, 9.3);
      const floorMaterial = new THREE.MeshStandardMaterial({ color: palette.floor, roughness: 0.9, metalness: 0.08 });
      const floor = new THREE.Mesh(floorGeometry, floorMaterial);
      floor.position.y = -0.12;
      floor.receiveShadow = true;
      world.add(floor);

      const grid = new THREE.GridHelper(13, 26, palette.roomEdge, palette.roomEdge);
      grid.position.y = -0.025;
      const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
      gridMaterials.forEach((material) => {
        material.opacity = 0.13;
        material.transparent = true;
      });
      world.add(grid);

      const activeRoom = phaseKey ? phaseRoom[phaseKey] : "reception";
      const activeColor = isWaitingApproval ? palette.review : palette.active;
      const activeAgentGroups: Array<InstanceType<typeof THREE.Group>> = [];
      const roomCenters = new Map<string, InstanceType<typeof THREE.Vector3>>();

      roomLayout.forEach((room) => {
        roomCenters.set(room.id, new THREE.Vector3(room.x, 0.4, room.z));
        const isActive = room.id === activeRoom;
        const roomGeometry = new THREE.BoxGeometry(room.w, isActive ? 0.34 : 0.25, room.d);
        const roomMaterial = new THREE.MeshStandardMaterial({
          color: isActive ? activeColor : palette.room,
          emissive: isActive ? activeColor : palette.background,
          emissiveIntensity: isActive ? 0.16 : 0.02,
          roughness: 0.7,
          metalness: 0.16,
        });
        const roomMesh = new THREE.Mesh(roomGeometry, roomMaterial);
        roomMesh.position.set(room.x, isActive ? 0.17 : 0.125, room.z);
        roomMesh.castShadow = renderer.shadowMap.enabled;
        roomMesh.receiveShadow = true;
        world.add(roomMesh);

        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(roomGeometry),
          new THREE.LineBasicMaterial({ color: isActive ? activeColor : palette.roomEdge, transparent: true, opacity: isActive ? 0.9 : 0.45 }),
        );
        edges.position.copy(roomMesh.position);
        world.add(edges);

        const columns = Math.ceil(Math.sqrt(room.agents));
        for (let index = 0; index < room.agents; index += 1) {
          const agent = new THREE.Group();
          const column = index % columns;
          const row = Math.floor(index / columns);
          const spacingX = Math.min(0.7, room.w / (columns + 1));
          const spacingZ = Math.min(0.62, room.d / (Math.ceil(room.agents / columns) + 1));
          agent.position.set(
            room.x + (column - (columns - 1) / 2) * spacingX,
            0.48,
            room.z + (row - (Math.ceil(room.agents / columns) - 1) / 2) * spacingZ,
          );

          const agentMaterial = new THREE.MeshStandardMaterial({
            color: isActive ? activeColor : palette.agent,
            emissive: isActive ? activeColor : palette.background,
            emissiveIntensity: isActive ? 0.35 : 0.03,
            roughness: 0.42,
            metalness: 0.3,
          });
          const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.27, 12), agentMaterial);
          body.castShadow = renderer.shadowMap.enabled;
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 10), agentMaterial);
          head.position.y = 0.24;
          head.castShadow = renderer.shadowMap.enabled;
          agent.add(body, head);
          world.add(agent);
          if (isActive) activeAgentGroups.push(agent);
        }
      });

      const phaseIndex = phaseKey ? phaseOrder.indexOf(phaseKey) : 0;
      const routeKeys = phaseOrder.slice(Math.max(0, phaseIndex - 1), Math.min(phaseOrder.length, phaseIndex + 2));
      const routeRooms = [...new Set(routeKeys.map((key) => phaseRoom[key]))];
      if (routeRooms.length < 2) routeRooms.push("research");
      const routePoints = routeRooms.map((roomId) => roomCenters.get(roomId)?.clone()).filter(Boolean) as Array<InstanceType<typeof THREE.Vector3>>;
      routePoints.forEach((point, index) => { point.y = 0.62 + index * 0.04; });
      const routeCurve = new THREE.CatmullRomCurve3(routePoints);
      const routeMesh = new THREE.Mesh(
        new THREE.TubeGeometry(routeCurve, 48, 0.026, 8, false),
        new THREE.MeshBasicMaterial({ color: palette.route, transparent: true, opacity: 0.7 }),
      );
      world.add(routeMesh);

      const courier = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 14, 10),
        new THREE.MeshBasicMaterial({ color: activeColor }),
      );
      world.add(courier);

      let visible = true;
      let pointerX = 0;
      let pointerY = 0;
      let animationStartedAt = performance.now();

      const renderFrame = (time: number) => {
        const elapsed = (time - animationStartedAt) / 1000;
        const motionScale = motionQuery.matches ? 0 : 1;
        activeAgentGroups.forEach((agent, index) => {
          agent.position.y = 0.48 + Math.sin(elapsed * 1.7 + index * 0.8) * 0.045 * motionScale;
        });
        const routeProgress = ((elapsed * 0.075) % 1 + 1) % 1;
        const courierPoint = routeCurve.getPointAt(motionQuery.matches ? 0.58 : routeProgress);
        courier.position.copy(courierPoint);
        const drift = Math.sin(elapsed * 0.12) * 0.22 * motionScale;
        camera.position.set(cameraBase.x + drift + pointerX * 0.32, cameraBase.y + pointerY * 0.16, cameraBase.z - drift * 0.35);
        camera.lookAt(0, 0.25, 0.1);
        renderer.render(scene, camera);
      };

      const renderStatic = () => renderFrame(animationStartedAt + 7800);
      const syncLoop = () => {
        const shouldAnimate = visible && !document.hidden && !pausedRef.current && !motionQuery.matches;
        renderer.setAnimationLoop(shouldAnimate ? renderFrame : null);
        if (!shouldAnimate) renderStatic();
      };
      syncLoopRef.current = syncLoop;

      const resize = () => {
        const width = Math.max(1, canvas.clientWidth);
        const height = Math.max(1, canvas.clientHeight);
        const pixelRatio = Math.min(window.devicePixelRatio || 1, width < 640 ? 1.25 : 1.6);
        const targetWidth = Math.floor(width * pixelRatio);
        const targetHeight = Math.floor(height * pixelRatio);
        if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
          renderer.setSize(targetWidth, targetHeight, false);
          camera.aspect = width / height;
          camera.updateProjectionMatrix();
        }
        if (pausedRef.current || motionQuery.matches) renderStatic();
      };

      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(canvas);
      const intersectionObserver = new IntersectionObserver(([entry]) => {
        visible = entry?.isIntersecting ?? true;
        syncLoop();
      }, { threshold: 0.05 });
      intersectionObserver.observe(stage);

      const handleVisibility = () => syncLoop();
      const handleMotion = () => {
        setReducedMotion(motionQuery.matches);
        syncLoop();
      };
      const handlePointer = (event: PointerEvent) => {
        if (motionQuery.matches || event.pointerType === "touch") return;
        const bounds = canvas.getBoundingClientRect();
        pointerX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
        pointerY = ((event.clientY - bounds.top) / bounds.height - 0.5) * -2;
      };
      document.addEventListener("visibilitychange", handleVisibility);
      motionQuery.addEventListener("change", handleMotion);
      stage.addEventListener("pointermove", handlePointer);

      resize();
      syncLoop();
      setReady(true);

      cleanupScene = () => {
        renderer.setAnimationLoop(null);
        resizeObserver.disconnect();
        intersectionObserver.disconnect();
        document.removeEventListener("visibilitychange", handleVisibility);
        motionQuery.removeEventListener("change", handleMotion);
        stage.removeEventListener("pointermove", handlePointer);
        scene.traverse((object) => {
          const mesh = object as InstanceType<typeof THREE.Mesh>;
          if (mesh.geometry) mesh.geometry.dispose();
          const materials = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
          materials.forEach((material) => material.dispose());
        });
        renderer.dispose();
        syncLoopRef.current = null;
      };
    }).catch(() => {
      if (!disposed) setFallback(true);
    });

    return () => {
      disposed = true;
      cleanupScene();
    };
  }, [phaseKey, isWaitingApproval]);

  const motionPaused = paused || reducedMotion;

  return (
    <section ref={stageRef} className="cinematic-stage" aria-labelledby="digital-twin-title">
      <canvas ref={canvasRef} className="cinematic-canvas" aria-hidden="true" data-ready={ready || undefined} />
      <div className="cinematic-scrim" aria-hidden="true" />
      <div className="cinematic-copy">
        <span className="cinematic-kicker"><Route size={15} aria-hidden="true" />Digital twin · live workflow</span>
        <h2 id="digital-twin-title">Văn phòng AI có chiều sâu vận hành</h2>
        <p>{phaseLabel(phaseKey, isWaitingApproval)} · {activeAgents} agent đang nhận vai trò chính.</p>
        <span className="cinematic-project">{projectTitle || "Chưa chọn dự án"}</span>
      </div>
      {!fallback && (
        <button
          className="cinematic-control"
          type="button"
          aria-label={motionPaused ? "Phát chuyển động văn phòng 3D" : "Tạm dừng chuyển động văn phòng 3D"}
          aria-pressed={motionPaused}
          disabled={reducedMotion}
          onClick={() => setPaused((value) => !value)}
        >
          {motionPaused ? <Play size={17} aria-hidden="true" /> : <Pause size={17} aria-hidden="true" />}
          <span>{reducedMotion ? "Giảm chuyển động" : paused ? "Phát chuyển động" : "Tạm dừng"}</span>
        </button>
      )}
      {fallback && <p className="cinematic-fallback" role="status">Thiết bị này không hỗ trợ WebGL. Sơ đồ vận hành 2D bên dưới vẫn hoạt động đầy đủ.</p>}
    </section>
  );
}
