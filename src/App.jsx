import React, { useState, useRef, useEffect } from 'react';
import { Camera, Mic, RotateCcw, Check, Zap, ArrowRight, Play, AlertCircle, ArrowLeft } from 'lucide-react';

/**
 * PopcornAI v3.4 - Full Screen Camera & Navigation
 * - Added Back Button to Camera View
 * - Optimized Camera Layout to fill available screen space
 * - Removed restrictive max-width/height constraints on camera container
 */

// --- Constants ---
const STEP_INTRO = 'INTRO';
const STEP_CAMERA = 'CAMERA';
const STEP_ANALYSIS = 'ANALYSIS';
const STEP_COOKING = 'COOKING';
const STEP_DONE = 'DONE';

// --- Core Logic: CV & Audio ---
const countBlobs = (imageData, threshold, minSize) => {
  const { width, height, data } = imageData;
  const visited = new Uint8Array(width * height);
  const blobs = [];
  const isSeed = (r, g, b) => (r + g + b) / 3 > threshold;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (visited[idx]) continue;
      
      const pxIdx = idx * 4;
      if (isSeed(data[pxIdx], data[pxIdx + 1], data[pxIdx + 2])) {
        let stack = [[x, y]];
        let currentBlobSize = 0;
        visited[idx] = 1;
        
        while (stack.length > 0) {
          const [cx, cy] = stack.pop();
          currentBlobSize++;
          
          const neighbors = [
            [cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]
          ];

          for (let i = 0; i < neighbors.length; i++) {
            const [nx, ny] = neighbors[i];
            if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
              const nIdx = ny * width + nx;
              if (!visited[nIdx]) {
                const nPxIdx = nIdx * 4;
                if (isSeed(data[nPxIdx], data[nPxIdx+1], data[nPxIdx+2])) {
                  visited[nIdx] = 1;
                  stack.push([nx, ny]);
                }
              }
            }
          }
        }
        if (currentBlobSize >= minSize) blobs.push({ size: currentBlobSize });
      }
    }
  }
  return blobs.length;
};

export default function PopcornAI() {
  const [step, setStep] = useState(STEP_INTRO);
  const [seedCount, setSeedCount] = useState(0);
  const [popCount, setPopCount] = useState(0);
  
  // Hardware References
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animationFrameRef = useRef(null);
  const simulationInterval = useRef(null);
  
  // State
  const [imageSrc, setImageSrc] = useState(null);
  const [threshold, setThreshold] = useState(100);
  const [minSize, setMinSize] = useState(10);
  const [audioLevel, setAudioLevel] = useState(0);
  const [hardwareError, setHardwareError] = useState(null);
  const [isSimulating, setIsSimulating] = useState(false);
  
  // Audio Config
  const POP_THRESHOLD = 50;
  const COOLDOWN_MS = 300;
  const lastPopTime = useRef(0);

  // --- Bootstrapping ---
  useEffect(() => {
    // Inject Fonts & CSS
    if (!document.getElementById('app-fonts')) {
      const link = document.createElement('link');
      link.id = 'app-fonts';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600;800&display=swap';
      document.head.appendChild(link);
    }
    if (!document.querySelector('script[src*="tailwindcss"]')) {
      const script = document.createElement('script');
      script.src = "https://cdn.tailwindcss.com";
      script.async = true;
      document.head.appendChild(script);
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopHardware();
      if (simulationInterval.current) clearInterval(simulationInterval.current);
    };
  }, []);

  const stopHardware = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject.getTracks().forEach(t => t.stop());
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
  };

  // --- Actions ---

  const startCamera = async () => {
    setHardwareError(null);
    setIsSimulating(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'environment' } 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current.play();
        };
      }
    } catch (e) {
      console.error("Camera Error:", e);
      setHardwareError("Camera access blocked. Use simulation?");
    }
  };

  const startSimulationCamera = () => {
    setIsSimulating(true);
    setHardwareError(null);
    const fakeImage = "https://images.unsplash.com/photo-1578849278619-e73505e9610f?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80";
    setImageSrc(fakeImage);
    setStep(STEP_ANALYSIS);
    setSeedCount(42); 
    setThreshold(120);
  };

  const captureImage = () => {
    if (!videoRef.current || !canvasRef.current) return;
    
    if (videoRef.current.videoWidth === 0) {
      alert("Camera not ready yet, wait a moment...");
      return;
    }

    const { videoWidth, videoHeight } = videoRef.current;
    const maxWidth = 800;
    const scale = Math.min(1, maxWidth / videoWidth);
    
    canvasRef.current.width = videoWidth * scale;
    canvasRef.current.height = videoHeight * scale;
    
    canvasRef.current.getContext('2d').drawImage(videoRef.current, 0, 0, canvasRef.current.width, canvasRef.current.height);
    setImageSrc(canvasRef.current.toDataURL('image/png'));
    
    stopHardware();
    setStep(STEP_ANALYSIS);
  };

  const processImage = () => {
    if (!canvasRef.current || !imageSrc) return;
    const ctx = canvasRef.current.getContext('2d');
    const img = new Image();
    img.crossOrigin = "Anonymous"; 
    img.src = imageSrc;
    
    img.onload = () => {
      if (isSimulating) {
        canvasRef.current.width = img.width > 800 ? 800 : img.width;
        canvasRef.current.height = img.height * (canvasRef.current.width / img.width);
        ctx.drawImage(img, 0, 0, canvasRef.current.width, canvasRef.current.height);
      }
      
      const imageData = ctx.getImageData(0, 0, canvasRef.current.width, canvasRef.current.height);
      const count = countBlobs(imageData, threshold, minSize);
      setSeedCount(count);
    };
  };

  useEffect(() => {
    if (step === STEP_ANALYSIS) processImage();
  }, [step, imageSrc, threshold, minSize]);

  const startListening = async () => {
    if (isSimulating) {
      simulationInterval.current = setInterval(() => {
        setAudioLevel(Math.random() * 100);
        if (Math.random() > 0.7) {
          setPopCount(prev => prev + 1);
        }
      }, 200);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
      analyserRef.current = audioContextRef.current.createAnalyser();
      analyserRef.current.fftSize = 256;
      const src = audioContextRef.current.createMediaStreamSource(stream);
      src.connect(analyserRef.current);
      
      const loop = () => {
        if (!analyserRef.current) return;
        
        const data = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(data);
        const avg = data.reduce((a,b)=>a+b,0) / data.length;
        setAudioLevel(avg);
        
        const now = Date.now();
        if (avg > POP_THRESHOLD && (now - lastPopTime.current > COOLDOWN_MS)) {
          setPopCount(p => p + 1);
          lastPopTime.current = now;
        }
        animationFrameRef.current = requestAnimationFrame(loop);
      };
      loop();
    } catch(e) {
      console.error("Mic Error:", e);
      setIsSimulating(true);
      startListening(); 
    }
  };

  useEffect(() => {
    if (step === STEP_COOKING && seedCount > 0 && popCount >= seedCount) {
      setTimeout(() => {
        stopHardware();
        if (simulationInterval.current) clearInterval(simulationInterval.current);
        setStep(STEP_DONE);
      }, 1500);
    }
  }, [popCount, seedCount, step]);

  // --- Render ---
  return (
    <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 font-sans selection:bg-amber-500/30 overflow-hidden flex flex-col">
      <style>{`
        :root { font-family: 'Inter', sans-serif; }
        .glass { background: rgba(23, 23, 23, 0.6); backdrop-filter: blur(12px); border: 1px solid rgba(255,255,255,0.05); }
        .hero-gradient { background: radial-gradient(circle at center, rgba(245, 158, 11, 0.15) 0%, transparent 70%); }
        .btn-primary { 
          background: #f59e0b; color: #000; font-weight: 600; 
          box-shadow: 0 0 20px rgba(245, 158, 11, 0.2);
          transition: all 0.2s;
        }
        .btn-primary:hover { transform: translateY(-1px); box-shadow: 0 0 30px rgba(245, 158, 11, 0.3); background: #fbbf24; }
        
        input[type="range"] { -webkit-appearance: none; background: transparent; }
        input[type="range"]::-webkit-slider-thumb { -webkit-appearance: none; height: 16px; width: 16px; border-radius: 50%; background: #f59e0b; margin-top: -6px; cursor: pointer; }
        input[type="range"]::-webkit-slider-runnable-track { width: 100%; height: 4px; background: #262626; border-radius: 2px; }

        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes zoomIn { from { transform: scale(0.95); opacity: 0; } to { transform: scale(1); opacity: 1; } }
        .animate-in { animation: fadeIn 0.5s ease-out forwards; }
        .zoom-in { animation: zoomIn 0.5s ease-out forwards; }
      `}</style>

      {/* Navbar */}
      <nav className="fixed top-0 w-full p-6 flex justify-between items-center z-50 pointer-events-none bg-gradient-to-b from-black/80 to-transparent">
        <div className="flex items-center gap-3 pointer-events-auto">
          <div className="w-8 h-8 bg-amber-500 rounded-md flex items-center justify-center">
            <Zap size={18} className="text-black fill-current" />
          </div>
          <span className="font-bold tracking-tight text-lg">Popcorn<span className="text-neutral-600">.AI</span></span>
        </div>
        {isSimulating && (
          <div className="px-3 py-1 bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded-full text-xs font-mono pointer-events-auto">
            SIMULATION MODE
          </div>
        )}
      </nav>

      {/* Main Container - Added padding-top (pt-24) to clear fixed nav */}
      <main className="flex-grow flex flex-col relative w-full max-w-[1600px] mx-auto pt-24 px-4 pb-8 h-full">
        
        {/* --- INTRO --- */}
        {step === STEP_INTRO && (
          <div className="flex-grow w-full flex flex-col items-center justify-center text-center p-6 hero-gradient animate-in">
             <div className="space-y-6 max-w-2xl z-10">
               <h1 className="text-5xl md:text-8xl font-black tracking-tighter text-white">
                 PERFECT<br/>
                 <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-500 to-orange-600">POPCORN</span>
               </h1>
               <p className="text-lg md:text-xl text-neutral-400 font-light">
                 Computer vision counting & audio-based cooking termination.
               </p>
               <div className="pt-8 flex flex-col gap-4 items-center">
                 <button onClick={() => { startCamera(); setStep(STEP_CAMERA); }} className="btn-primary px-8 py-4 rounded-full flex items-center gap-3 text-sm tracking-wide uppercase">
                   Start Experiment <ArrowRight size={16} />
                 </button>
               </div>
             </div>
             
             <div className="mt-12 md:mt-auto flex gap-8 text-xs text-neutral-600 font-mono tracking-widest uppercase">
               <span>React</span>
               <span>Web Audio API</span>
               <span>Canvas CV</span>
             </div>
          </div>
        )}

        {/* --- CAMERA --- */}
        {step === STEP_CAMERA && (
          <div className="flex-grow flex flex-col items-center justify-center animate-in zoom-in w-full relative">
            {/* Expanded Camera Container: Removed max-width constraints and max-height constraints */}
            <div className="relative w-full flex-1 bg-neutral-900 rounded-2xl overflow-hidden shadow-2xl border border-neutral-800 group flex items-center justify-center">
              
              {/* BACK BUTTON */}
              <button 
                onClick={() => { stopHardware(); setStep(STEP_INTRO); }}
                className="absolute top-4 left-4 z-50 p-3 bg-black/40 text-white rounded-full hover:bg-black/60 backdrop-blur-md transition-colors border border-white/10"
                title="Go Back"
              >
                <ArrowLeft size={24} />
              </button>

              {/* Error State Overlay */}
              {hardwareError ? (
                <div className="absolute inset-0 z-40 bg-neutral-900 flex flex-col items-center justify-center text-center p-8">
                  <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mb-4 text-red-500">
                    <AlertCircle size={32} />
                  </div>
                  <h3 className="text-xl font-bold text-white mb-2">Camera Access Blocked</h3>
                  <p className="text-neutral-400 mb-6 max-w-md">
                    We couldn't access your camera. This is common in some browser previews. 
                    You can continue in Simulation Mode to see how the app works.
                  </p>
                  <button 
                    onClick={startSimulationCamera}
                    className="px-6 py-3 bg-neutral-800 hover:bg-neutral-700 text-white rounded-full font-medium transition-colors"
                  >
                    Use Simulation Mode
                  </button>
                </div>
              ) : (
                <video 
                  ref={videoRef} 
                  autoPlay 
                  playsInline 
                  muted
                  className="w-full h-full object-contain" 
                />
              )}
              
              {/* Guides (Only if no error) */}
              {!hardwareError && (
                <>
                  <div className="absolute inset-0 flex flex-col justify-between p-6 md:p-12 pointer-events-none opacity-50">
                    <div className="flex justify-between w-full">
                      <div className="w-8 h-8 border-t-2 border-l-2 border-white" />
                      <div className="w-8 h-8 border-t-2 border-r-2 border-white" />
                    </div>
                    <div className="flex justify-between w-full">
                      <div className="w-8 h-8 border-b-2 border-l-2 border-white" />
                      <div className="w-8 h-8 border-b-2 border-r-2 border-white" />
                    </div>
                  </div>

                  <div className="absolute bottom-6 left-0 right-0 flex justify-center z-20 pointer-events-auto">
                    <button onClick={captureImage} className="group/btn relative">
                      <div className="w-16 h-16 rounded-full border border-neutral-500/30 flex items-center justify-center backdrop-blur-sm transition-transform group-hover/btn:scale-110">
                        <div className="w-12 h-12 bg-white rounded-full" />
                      </div>
                    </button>
                  </div>
                </>
              )}
            </div>
            {!hardwareError && <p className="mt-4 text-neutral-500 text-sm font-medium tracking-wide">ALIGN KERNELS WITHIN FRAME</p>}
          </div>
        )}

        {/* --- ANALYSIS --- */}
        {step === STEP_ANALYSIS && (
          <div className="flex-grow flex flex-col md:flex-row gap-6 animate-in">
            {/* Left: Visual */}
            <div className="flex-1 glass rounded-2xl p-2 relative flex items-center justify-center bg-neutral-900/50 min-h-[40vh]">
               <canvas ref={canvasRef} className="w-full h-full object-contain rounded-xl" />
               <button onClick={() => { setStep(STEP_CAMERA); startCamera(); }} className="absolute top-4 left-4 p-2 bg-black/40 text-white rounded-lg hover:bg-black/60 backdrop-blur-md transition-colors">
                 <RotateCcw size={16} />
               </button>
            </div>

            {/* Right: Data */}
            <div className="w-full md:w-96 flex flex-col justify-center space-y-8 p-4">
              <div>
                <h3 className="text-neutral-500 text-xs font-bold tracking-widest uppercase mb-1">Detected Count</h3>
                <div className="flex items-baseline gap-2">
                  <span className="text-7xl font-light text-white tracking-tighter">{seedCount}</span>
                  <span className="text-amber-500 font-medium">seeds</span>
                </div>
              </div>

              <div className="space-y-6 bg-neutral-900/50 p-6 rounded-xl border border-neutral-800">
                <div className="space-y-3">
                  <div className="flex justify-between text-xs text-neutral-400 font-medium uppercase tracking-wider">
                    <span>Threshold</span>
                    <span>{threshold}</span>
                  </div>
                  <input type="range" min="1" max="255" value={threshold} onChange={(e) => setThreshold(parseInt(e.target.value))} />
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between text-xs text-neutral-400 font-medium uppercase tracking-wider">
                    <span>Min Size</span>
                    <span>{minSize}px</span>
                  </div>
                  <input type="range" min="1" max="100" value={minSize} onChange={(e) => setMinSize(parseInt(e.target.value))} />
                </div>
              </div>

              <button onClick={() => { startListening(); setStep(STEP_COOKING); }} className="btn-primary w-full py-4 rounded-xl flex items-center justify-center gap-2 text-sm uppercase tracking-widest">
                <Play size={16} fill="black" /> Start Cooking
              </button>
            </div>
          </div>
        )}

        {/* --- COOKING --- */}
        {step === STEP_COOKING && (
          <div className="flex-grow flex flex-col items-center justify-center p-6 relative overflow-hidden animate-in">
             {/* Background Visualizer */}
             <div className="absolute inset-0 flex items-end justify-between px-2 opacity-20 pointer-events-none gap-1">
               {Array.from({ length: 64 }).map((_, i) => (
                 <div key={i} className="bg-amber-500 w-full transition-all duration-75 ease-out rounded-t-sm" 
                      style={{ height: `${Math.max(2, (audioLevel / 255) * 100 * (Math.random() * 0.5 + 0.5))}%` }} />
               ))}
             </div>

             {/* Main Dashboard */}
             <div className="relative z-10 text-center space-y-8">
                <div className="relative inline-flex items-center justify-center">
                  {/* Progress Circle SVG */}
                  <svg className="w-64 h-64 md:w-80 md:h-80 transform -rotate-90">
                    <circle cx="50%" cy="50%" r="48%" className="stroke-neutral-800 fill-none" strokeWidth="8" />
                    {seedCount > 0 && (
                      <circle cx="50%" cy="50%" r="48%" className="stroke-amber-500 fill-none transition-all duration-500 ease-out" 
                            strokeWidth="8" strokeDasharray="301" strokeDashoffset={301 - (Math.min(100, (popCount/seedCount)*100)/100)*301} strokeLinecap="round" />
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-6xl md:text-8xl font-black text-white tracking-tighter">
                      {seedCount > 0 ? Math.round((popCount/seedCount)*100) : 0}<span className="text-2xl text-neutral-600">%</span>
                    </span>
                    <span className="text-xs font-bold text-amber-500 uppercase tracking-widest mt-2 animate-pulse">Listening...</span>
                  </div>
                </div>

                <div className="flex gap-12 justify-center text-left">
                  <div>
                    <div className="text-neutral-500 text-xs font-bold uppercase tracking-wider">Popped</div>
                    <div className="text-2xl text-white font-mono">{popCount}</div>
                  </div>
                  <div>
                    <div className="text-neutral-500 text-xs font-bold uppercase tracking-wider">Target</div>
                    <div className="text-2xl text-neutral-400 font-mono">{seedCount}</div>
                  </div>
                </div>
             </div>
          </div>
        )}

        {/* --- DONE --- */}
        {step === STEP_DONE && (
          <div className="flex-grow flex flex-col items-center justify-center text-center p-6 animate-in">
             <div className="w-24 h-24 bg-green-500 rounded-full flex items-center justify-center mb-8 shadow-[0_0_40px_rgba(34,197,94,0.3)]">
               <Check size={48} className="text-black" />
             </div>
             <h2 className="text-4xl md:text-6xl font-black text-white tracking-tight mb-2">COMPLETE</h2>
             <p className="text-neutral-400 text-lg mb-12">Batch analysis finished successfully.</p>
             
             <div className="grid grid-cols-2 gap-4 w-full max-w-sm mb-12">
               <div className="glass p-6 rounded-2xl">
                 <div className="text-xs text-neutral-500 font-bold uppercase tracking-wider">Total</div>
                 <div className="text-3xl font-light text-white mt-1">{seedCount}</div>
               </div>
               <div className="glass p-6 rounded-2xl bg-white/5">
                 <div className="text-xs text-green-500 font-bold uppercase tracking-wider">Popped</div>
                 <div className="text-3xl font-light text-green-400 mt-1">{popCount}</div>
               </div>
             </div>

             <button onClick={() => { setStep(STEP_INTRO); setSeedCount(0); setPopCount(0); setImageSrc(null); setIsSimulating(false); }} 
                     className="text-neutral-400 hover:text-white flex items-center gap-2 text-sm uppercase tracking-widest transition-colors">
               <RotateCcw size={16} /> New Experiment
             </button>
          </div>
        )}
      </main>
    </div>
  );
}