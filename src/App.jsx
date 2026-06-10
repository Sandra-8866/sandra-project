import { useState, useEffect, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import init, { smooth_speed } from './pkg/floating_object_viewer_wasm.js';

// Fixed 4-color neon palette
const COLOR_PALETTE = ['#00f0ff', '#ff007f', '#ab00ff', '#ffaa00'];

// Initial 3 default objects
const DEFAULT_OBJECTS = [
  { id: 'cube-1', type: 'cube', position: [-2.5, 0, 0], color: '#00f0ff', phase: 0 },
  { id: 'sphere-2', type: 'sphere', position: [0, 0, 0], color: '#ff007f', phase: 2 },
  { id: 'torus-3', type: 'torus', position: [2.5, 0, 0], color: '#ab00ff', phase: 4 }
];

// Single floating 3D object component
function FloatingObject({ id, type, position, color, phase, speed, smoothingFactor, onClick, isSelected }) {
  const meshRef = useRef();
  const [hovered, setHovered] = useState(false);
  
  // Track speed locally for WASM smoothing per object
  const localSpeedRef = useRef(speed);

  useFrame((state) => {
    if (!meshRef.current) return;
    
    const time = state.clock.getElapsedTime();

    // Call Rust WASM smooth_speed function to interpolate speed smoothly
    localSpeedRef.current = smooth_speed(localSpeedRef.current, speed, smoothingFactor);

    // Apply floating sine wave motion along Y axis
    meshRef.current.position.y = position[1] + Math.sin(time * localSpeedRef.current * 1.5 + phase) * 0.4;

    // Apply gentle rotation for a premium floaty look
    meshRef.current.rotation.x += localSpeedRef.current * 0.005;
    meshRef.current.rotation.y += localSpeedRef.current * 0.01;
  });

  // Scale: increase base scale on hover or selection
  const baseScale = isSelected ? 1.35 : hovered ? 1.15 : 1.0;

  return (
    <mesh
      ref={meshRef}
      position={position}
      scale={[baseScale, baseScale, baseScale]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => {
        setHovered(false);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onClick(id);
      }}
    >
      {/* Geometries based on object type */}
      {type === 'cube' && <boxGeometry args={[1.1, 1.1, 1.1]} />}
      {type === 'sphere' && <sphereGeometry args={[0.7, 64, 64]} />}
      {type === 'torus' && <torusGeometry args={[0.55, 0.22, 32, 100]} />}

      {/* Premium glassmorphic-metallic physical material */}
      <meshPhysicalMaterial
        color={color}
        roughness={0.15}
        metalness={0.9}
        clearcoat={1.0}
        clearcoatRoughness={0.1}
        transmission={0.35}
        thickness={0.8}
        emissive={color}
        emissiveIntensity={isSelected ? 2.5 : hovered ? 1.6 : 0.2}
      />
    </mesh>
  );
}

// Scene wrapper to allow access to useFrame for currentSpeed UI updates
function SceneController({ speed, smoothingFactor, objects, onUpdateCurrentSpeed, onObjectClick, selectedObjectId }) {
  const localSpeedRef = useRef(speed);
  const frameCount = useRef(0);

  useFrame(() => {
    // Smoothen the overall current speed to display in UI
    localSpeedRef.current = smooth_speed(localSpeedRef.current, speed, smoothingFactor);
    
    // Throttle React state updates to every 4 frames to ensure 60fps rendering
    frameCount.current += 1;
    if (frameCount.current % 4 === 0) {
      onUpdateCurrentSpeed(localSpeedRef.current);
    }
  });

  return (
    <>
      {objects.map((obj) => (
        <FloatingObject
          key={obj.id}
          id={obj.id}
          type={obj.type}
          position={obj.position}
          color={obj.color}
          phase={obj.phase}
          speed={speed}
          smoothingFactor={smoothingFactor}
          onClick={onObjectClick}
          isSelected={obj.id === selectedObjectId}
        />
      ))}
    </>
  );
}

// Speed Visualizer Component (Canvas Line Chart)
function SpeedVisualizer({ targetSpeed, actualSpeed }) {
  const canvasRef = useRef(null);
  const historyRef = useRef([]);

  useEffect(() => {
    const history = historyRef.current;
    history.push({ target: targetSpeed, actual: actualSpeed });
    if (history.length > 80) {
      history.shift();
    }
  }, [targetSpeed, actualSpeed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const history = historyRef.current;
    if (history.length < 2) return;

    // Draw background grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let i = 20; i < canvas.width; i += 20) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, canvas.height);
      ctx.stroke();
    }
    for (let i = 15; i < canvas.height; i += 15) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(canvas.width, i);
      ctx.stroke();
    }

    const mapY = (val) => {
      // Speed range is 0.1 to 2.0. Let's map with margin.
      const minSpeed = 0.0;
      const maxSpeed = 2.2;
      return canvas.height - ((val - minSpeed) / (maxSpeed - minSpeed)) * canvas.height;
    };

    // Draw Target Speed (cyan line)
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 2]);
    for (let i = 0; i < history.length; i++) {
      const x = (i / 79) * canvas.width;
      const y = mapY(history[i].target);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]); // reset

    // Draw Actual Speed (magenta line with neon glow)
    ctx.beginPath();
    ctx.strokeStyle = '#ff007f';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < history.length; i++) {
      const x = (i / 79) * canvas.width;
      const y = mapY(history[i].actual);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }, [targetSpeed, actualSpeed]);

  return (
    <div className="speed-visualizer">
      <div className="visualizer-legend">
        <span className="legend-item"><span className="legend-dot target-dot"></span>Target</span>
        <span className="legend-item"><span className="legend-dot actual-dot"></span>WASM Speed</span>
      </div>
      <canvas
        ref={canvasRef}
        width={272}
        height={70}
        style={{ width: '100%', height: '70px', borderRadius: '8px', background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.05)' }}
      />
    </div>
  );
}

export default function App() {
  const [wasmReady, setWasmReady] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [smoothingFactor, setSmoothingFactor] = useState(0.05);
  const [currentSpeed, setCurrentSpeed] = useState(1.0);
  const [objects, setObjects] = useState(DEFAULT_OBJECTS);
  const [selectedObjectId, setSelectedObjectId] = useState(null);
  const [theme, setTheme] = useState('dark');

  // Load Rust WASM module on mount
  useEffect(() => {
    init()
      .then(() => {
        setWasmReady(true);
        console.log('Rust WASM module loaded successfully!');
      })
      .catch((err) => {
        console.error('Failed to load Rust WASM module:', err);
      });
  }, []);

  // Handle adding a new shape (max 5 objects total)
  const handleAddShape = (type) => {
    if (objects.length >= 5) return;

    // Generate random positions spaced apart
    const x = (Math.random() - 0.5) * 6;
    const y = (Math.random() - 0.5) * 2;
    const z = (Math.random() - 0.5) * 4;

    // Pick a random color from the neon palette
    const color = COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)];
    const newShape = {
      id: `${type}-${Date.now()}`,
      type: type,
      position: [x, y, z],
      color: color,
      phase: Math.random() * Math.PI * 2
    };

    setObjects([...objects, newShape]);
    setSelectedObjectId(newShape.id);
  };

  // Handle deleting a shape (min 1 object required)
  const handleDeleteShape = (id, event) => {
    if (event) event.stopPropagation();
    if (objects.length <= 1) return;

    setObjects((prev) => prev.filter((obj) => obj.id !== id));
    if (selectedObjectId === id) {
      setSelectedObjectId(null);
    }
  };

  // Update selected shape's color
  const handleUpdateColor = (id, newColor) => {
    setObjects((prev) =>
      prev.map((obj) => (obj.id === id ? { ...obj, color: newColor } : obj))
    );
  };

  // Reset scene to original 3 objects
  const handleResetScene = () => {
    setObjects(DEFAULT_OBJECTS);
    setSelectedObjectId(null);
  };

  // Handle object selection on click
  const handleObjectClick = (id) => {
    setSelectedObjectId(id);
  };

  // Show loading spinner until WASM is loaded
  if (!wasmReady) {
    return (
      <div className="loading-screen">
        <div className="spinner"></div>
        <p style={{ color: '#00f0ff', fontWeight: 600, letterSpacing: '1px' }}>
          INITIALIZING WASM RUNTIME...
        </p>
      </div>
    );
  }

  // Get currently selected object details
  const selectedObject = objects.find((obj) => obj.id === selectedObjectId);

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      
      {/* UI Overlay Panel (Glassmorphism) */}
      <div className={`ui-overlay ${theme === 'neon' ? 'theme-neon' : ''}`}>
        <div className="title-container">
          <h1 className="title">Floating Objects</h1>
          <p className="subtitle">3D Object Viewer</p>
        </div>

        {/* Speed Controls */}
        <div className="control-group">
          <label className="control-label">
            Target Speed
            <span className="control-value">{speed.toFixed(2)}x</span>
          </label>
          <div className="slider-container">
            <input
              type="range"
              min="0.1"
              max="2.0"
              step="0.05"
              value={speed}
              onChange={(e) => setSpeed(parseFloat(e.target.value))}
            />
          </div>
        </div>

        {/* WASM Smoothing Factor */}
        <div className="control-group">
          <label className="control-label">
            WASM Smoothing Factor
            <span className="control-value">{smoothingFactor.toFixed(3)}</span>
          </label>
          <div className="slider-container">
            <input
              type="range"
              min="0.005"
              max="0.30"
              step="0.005"
              value={smoothingFactor}
              onChange={(e) => setSmoothingFactor(parseFloat(e.target.value))}
            />
          </div>
        </div>

        {/* Real-time speed comparison visualizer */}
        <SpeedVisualizer targetSpeed={speed} actualSpeed={currentSpeed} />

        {/* Object Manager Section */}
        <div className="control-group">
          <label className="control-label">Shapes Manager</label>
          <div className="shape-add-buttons">
            <button
              className="btn btn-shape-add"
              onClick={() => handleAddShape('cube')}
              disabled={objects.length >= 5}
              title="Add Cube"
            >
              + Cube
            </button>
            <button
              className="btn btn-shape-add"
              onClick={() => handleAddShape('sphere')}
              disabled={objects.length >= 5}
              title="Add Sphere"
            >
              + Sphere
            </button>
            <button
              className="btn btn-shape-add"
              onClick={() => handleAddShape('torus')}
              disabled={objects.length >= 5}
              title="Add Torus"
            >
              + Torus
            </button>
          </div>

          <div className="shapes-list">
            {objects.map((obj) => (
              <div
                key={obj.id}
                className={`shape-item ${obj.id === selectedObjectId ? 'active' : ''}`}
                onClick={() => setSelectedObjectId(obj.id)}
              >
                <div className="shape-info">
                  <span className="shape-color-dot" style={{ backgroundColor: obj.color }}></span>
                  <span className="shape-name">
                    {obj.type.charAt(0).toUpperCase() + obj.type.slice(1)}
                  </span>
                </div>
                <button
                  className="btn-delete"
                  disabled={objects.length <= 1}
                  onClick={(e) => handleDeleteShape(obj.id, e)}
                  title="Remove Shape"
                >
                  &times;
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Selected Shape Editor */}
        {selectedObject && (
          <div className="editor-group card-glass">
            <div className="editor-title">
              Edit {selectedObject.type.toUpperCase()}
            </div>
            <div className="color-palette-picker">
              {COLOR_PALETTE.map((color) => (
                <button
                  key={color}
                  className={`color-picker-dot ${selectedObject.color === color ? 'selected' : ''}`}
                  style={{ backgroundColor: color }}
                  onClick={() => handleUpdateColor(selectedObject.id, color)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Scene controls */}
        <div className="btn-container">
          <button className="btn" onClick={handleResetScene}>
            Reset Scene
          </button>
          <button
            className="btn"
            onClick={() => setTheme((t) => (t === 'dark' ? 'neon' : 'dark'))}
          >
            Theme: {theme === 'dark' ? 'Dark' : 'Neon Space'}
          </button>
        </div>
      </div>

      {/* Interactive controls tooltip */}
      <div className={`instruction-overlay ${theme === 'neon' ? 'theme-neon' : ''}`}>
        Drag to <span>rotate</span> • Scroll to <span>zoom</span> • Select shape to <span>edit</span>
      </div>

      {/* 3D Canvas */}
      <Canvas
        camera={{ position: [0, 0, 6], fov: 50 }}
        drei={{}}
        style={{ width: '100%', height: '100%' }}
      >
        {/* Theme-dependent background color */}
        <color attach="background" args={[theme === 'dark' ? '#050505' : '#1a0033']} />
        
        {/* Ambient & Directional Lighting */}
        <ambientLight intensity={0.5} />
        <directionalLight position={[5, 5, 5]} intensity={1.5} castShadow />
        <pointLight position={[-5, -5, -5]} intensity={0.5} />

        {/* Space background stars */}
        <Stars radius={100} depth={50} count={1500} factor={4} saturation={0.5} fade speed={1} />

        {/* Scene controller managing shapes and update cycles */}
        <SceneController
          speed={speed}
          smoothingFactor={smoothingFactor}
          objects={objects}
          onUpdateCurrentSpeed={setCurrentSpeed}
          onObjectClick={handleObjectClick}
          selectedObjectId={selectedObjectId}
        />

        {/* Orbit Camera Controls */}
        <OrbitControls
          enableDamping
          dampingFactor={0.05}
          minDistance={3}
          maxDistance={12}
        />
      </Canvas>
    </div>
  );
}
