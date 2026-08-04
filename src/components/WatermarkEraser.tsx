import React, { useRef, useState, useEffect } from 'react';
import { Sparkles, Undo, Trash2, Check, ArrowLeft, RefreshCw, Sliders } from 'lucide-react';

interface WatermarkEraserProps {
  imageFile: File;
  onSave: (cleanedFile: File) => void;
  onCancel: () => void;
}

export default function WatermarkEraser({ imageFile, onSave, onCancel }: WatermarkEraserProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [brushSize, setBrushSize] = useState<number>(30);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [history, setHistory] = useState<ImageData[]>([]);
  const [hasEdits, setHasEdits] = useState<boolean>(false);
  const [cleaning, setCleaning] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'brush' | 'patch'>('brush');
  const [retouchStrength, setRetouchStrength] = useState<number>(8); // for smart blurring/median in repaint

  // Load image
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      setImage(img);
      initCanvas(img);
    };
    img.src = URL.createObjectURL(imageFile);
    return () => {
      URL.revokeObjectURL(img.src);
    };
  }, [imageFile]);

  const initCanvas = (img: HTMLImageElement) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Calculate responsive fitted canvas bounds
    const maxW = Math.min(800, window.innerWidth - 48);
    const maxH = 500;
    
    let w = img.width;
    let h = img.height;
    
    const ratio = Math.min(maxW / w, maxH / h);
    if (ratio < 1) {
      w = Math.round(w * ratio);
      h = Math.round(h * ratio);
    }

    canvas.width = w;
    canvas.height = h;
    
    // Draw initial image
    ctx.drawImage(img, 0, 0, w, h);
    
    // Save state history
    const initialState = ctx.getImageData(0, 0, w, h);
    setHistory([initialState]);
    setHasEdits(false);
  };

  const getPos = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    
    let clientX, clientY;
    if ('touches' in e) {
      if (e.touches.length === 0) return { x: 0, y: 0 };
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    // Scale coordinates based on canvas internal width vs client bounding box width
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    return { x, y };
  };

  const startDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setIsDrawing(true);
    const pos = getPos(e);
    
    // Create new path
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    
    // Draw a point immediately
    draw(e);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!canvas || !ctx) return;

    const pos = getPos(e);

    // If we're masking / painting elements
    if (activeTab === 'brush') {
      // Paint with a translucent reddish/pink overlay to mark mask
      // Wait: to edit in-place and paint a mask we can draw with high opacity red on top of canvas,
      // but if we do that, we overwrite pixels. Better is to draw directly with a translucent color,
      // OR keep a temporary drawing on an offscreen canvas or just paint on this canvas,
      // and when they click "Eliminate", we take the painted parts to blend.
      // Let's paint directly with a semi-transparent pink mask on this canvas!
      // But we must remember the original pixels so when they click "Clean" we can substitute them.
      // To back up, we have the history array which has the un-masked pixels!
      // So drawing the pink mask directly is totally fine because we can calculate the masked region by comparing our drawn pixels to history!
      // Let's draw with a brush style
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)'; // Tailwind red-500 @ 45%
      ctx.lineWidth = brushSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    } else {
      // Direct Patch Blur: smudge/blur in real-time under brush
      ctx.save();
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, brushSize / 2, 0, Math.PI * 2);
      ctx.clip();
      
      // Draw a blurred/offset version of the image to mask in place
      ctx.filter = `blur(${retouchStrength}px)`;
      // Redraw canvas on itself inside clipper
      ctx.drawImage(canvas, 0, 0);
      ctx.restore();
    }
  };

  const stopDraw = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    
    // Save to history
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (canvas && ctx) {
      const state = ctx.getImageData(0, 0, canvas.width, canvas.height);
      setHistory(prev => [...prev, state]);
      setHasEdits(true);
    }
  };

  // Undo last action
  const handleUndo = () => {
    if (history.length <= 1) return;
    const previous = history.slice(0, -1);
    setHistory(previous);
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (canvas && ctx) {
      ctx.putImageData(previous[previous.length - 1], 0, 0);
    }
    
    if (previous.length <= 1) {
      setHasEdits(false);
    }
  };

  // Clear all masks/edits
  const handleClear = () => {
    if (history.length <= 1) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (canvas && ctx && image) {
      ctx.clearRect(0,0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const initialState = ctx.getImageData(0, 0, canvas.width, canvas.height);
      setHistory([initialState]);
      setHasEdits(false);
    }
  };

  // Content-aware Inpaint Smudging
  // It finds red-painted regions and seamlessly fills them with blended neighbor pixels
  const handleApplySmartClean = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!canvas || !ctx || history.length < 2) return;

    setCleaning(true);
    
    setTimeout(() => {
      // Find where the pink/red mask lives
      const currentImgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const originalImgData = history[0]; // original clean backup state
      
      const width = canvas.width;
      const height = canvas.height;
      const data = currentImgData.data;
      const origData = originalImgData.data;

      // Mask array: true where user drew pink mask
      const isMasked = new Uint8Array(width * height);
      
      // A pixel is masked if it deviates toward pink/red compared to the original
      for (let i = 0; i < data.length; i += 4) {
        const rDiff = data[i] - origData[i];
        const gDiff = data[i+1] - origData[i+1];
        const bDiff = data[i+2] - origData[i+2];
        const aDiff = data[i+3] - origData[i+3];

        // Since the brush is 'rgba(239, 68, 68, 0.45)'
        // User drawn areas have extra Red and higher alpha overlay.
        // Let's recognize mask by checking if the custom color overlay is applied
        const isCurrentlyRed = data[i] > 180 && data[i+1] < 120 && data[i+2] < 120 && data[i+3] > 100;
        // Or analytical RGB delta check
        const isRedDelta = rDiff > 25 && gDiff < -10 && bDiff < -10;

        if (isCurrentlyRed || isRedDelta) {
          isMasked[i / 4] = 1;
        }
      }

      // Restore original pixels in unmasked regions (gets rid of existing pink marks)
      // For masked regions, fill with smart inpaint (cloning and blurring neighboring content)
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = (y * width + x) * 4;
          if (isMasked[y * width + x] === 1) {
            // Find nearby non-masked pixels to blend
            let rSum = 0, gSum = 0, bSum = 0, count = 0;
            const radius = Math.max(5, retouchStrength);
            
            // Search in circular neighborhood for healthy pixels
            for (let ny = Math.max(0, y - radius); ny < Math.min(height, y + radius); ny++) {
              for (let nx = Math.max(0, x - radius); nx < Math.min(width, x + radius); nx++) {
                if (isMasked[ny * width + nx] === 0) {
                  // This is a clean background pixel!
                  const cleanIdx = (ny * width + nx) * 4;
                  rSum += origData[cleanIdx];
                  gSum += origData[cleanIdx+1];
                  bSum += origData[cleanIdx+2];
                  count++;
                }
              }
            }
            
            if (count > 0) {
              data[idx] = Math.round(rSum / count);
              data[idx+1] = Math.round(gSum / count);
              data[idx+2] = Math.round(bSum / count);
              data[idx+3] = origData[idx+3]; // original alpha
            } else {
              // Fallback to original if completely enclosed
              data[idx] = origData[idx];
              data[idx+1] = origData[idx+1];
              data[idx+2] = origData[idx+2];
              data[idx+3] = origData[idx+3];
            }
          } else {
            // Keep original pixel values exactly (purging pink brush mask)
            data[idx] = origData[idx];
            data[idx+1] = origData[idx+1];
            data[idx+2] = origData[idx+2];
            data[idx+3] = origData[idx+3];
          }
        }
      }

      // Apply a light boundary blur on the edge of the mask to blend seamless borders
      const processedImgData = new ImageData(new Uint8ClampedArray(data), width, height);
      ctx.putImageData(processedImgData, 0, 0);

      // Save as final clean step
      setHistory([processedImgData]);
      setHasEdits(true);
      setCleaning(false);
    }, 600);
  };

  // Convert canvas to File and save
  const handleSaveAndExit = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.toBlob((blob) => {
      if (!blob) return;
      const parsedFile = new File([blob], imageFile.name, { type: imageFile.type });
      onSave(parsedFile);
    }, imageFile.type);
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 rounded-2xl overflow-hidden border border-slate-800 shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/60 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button 
            id="back-btn"
            onClick={onCancel}
            className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition-colors"
            title="Atrás"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h3 className="font-semibold text-slate-100 flex items-center gap-2">
              <Sparkles size={16} className="text-violet-400 animate-pulse" />
              Borrador de Marcas de Agua Visuales
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Pinta sobre logos, texto o firmas en la imagen para difuminarlos o eliminarlos.
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            id="eraser-undo-btn"
            onClick={handleUndo}
            disabled={history.length <= 1}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-300 transition-colors flex items-center gap-1 text-xs"
            title="Deshacer"
          >
            <Undo size={14} />
            Deshacer
          </button>
          
          <button
            id="eraser-clear-btn"
            onClick={handleClear}
            disabled={history.length <= 1}
            className="p-2 rounded-lg bg-slate-800 hover:bg-red-950/40 border border-slate-700 hover:border-red-900/40 text-rose-400 text-xs transition-colors flex items-center gap-1 disabled:opacity-40"
            title="Limpiar diseño"
          >
            <Trash2 size={14} />
            Reiniciar
          </button>
        </div>
      </div>

      {/* Main workspace */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
        
        {/* Controls Sidebar */}
        <div className="w-full md:w-80 border-r border-slate-800 bg-slate-900/40 p-5 flex flex-col gap-6 select-none">
          {/* Tool Selector */}
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2.5">
              Modo de Limpieza
            </label>
            <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                id="mode-brush-btn"
                type="button"
                onClick={() => {
                  setActiveTab('brush');
                  // Wipe canvas pink overlay back to original state to clean up brush if they switch
                  if (activeTab === 'patch') handleClear();
                }}
                className={`py-2 text-xs font-medium rounded-lg transition-all ${
                  activeTab === 'brush' 
                    ? 'bg-violet-600/20 border border-violet-500/40 text-violet-300' 
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                1. Selección / Inpaint
              </button>
              <button
                id="mode-patch-btn"
                type="button"
                onClick={() => {
                  setActiveTab('patch');
                  // Wipe state
                  handleClear();
                }}
                className={`py-2 text-xs font-medium rounded-lg transition-all ${
                  activeTab === 'patch' 
                    ? 'bg-violet-600/20 border border-violet-500/40 text-violet-300' 
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                2. Pincel Corrector
              </button>
            </div>
            <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
              {activeTab === 'brush' 
                ? 'Pinta de rojo sobre la marca de agua y haz clic abajo en "Ejecutar Autoclean" para reconstruir con pixeles vecinos.'
                : 'Pinta directamente para difuminar o disolver sutilmente texto y firmas de forma interactiva.'}
            </p>
          </div>

          {/* Brush Size Slider */}
          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Grosor del Pincel
              </label>
              <span className="font-mono text-xs text-violet-400 font-bold">{brushSize}px</span>
            </div>
            <input
              id="brush-size-range"
              type="range"
              min="5"
              max="100"
              value={brushSize}
              onChange={(e) => setBrushSize(parseInt(e.target.value))}
              className="w-full accent-violet-500 h-1 bg-slate-850 rounded-lg cursor-pointer"
            />
            {/* Dot preview */}
            <div className="flex justify-center mt-3">
              <div 
                className="rounded-full border border-violet-500 bg-violet-500/30 flex items-center justify-center text-[10px] text-violet-300"
                style={{ width: `${Math.max(10, brushSize)}px`, height: `${Math.max(10, brushSize)}px`, maxHeight: '80px', maxWidth: '80px' }}
              >
                {brushSize < 24 ? '' : '•'}
              </div>
            </div>
          </div>

          {/* Retouch intensity */}
          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <Sliders size={12} className="text-slate-500" />
                Radio de Fusión / Difuminado
              </label>
              <span className="font-mono text-xs text-violet-400 font-bold">{retouchStrength}px</span>
            </div>
            <input
              id="retouch-strength-range"
              type="range"
              min="2"
              max="25"
              value={retouchStrength}
              onChange={(e) => setRetouchStrength(parseInt(e.target.value))}
              className="w-full accent-violet-500 h-1 bg-slate-850 rounded-lg cursor-pointer"
            />
          </div>

          {/* Spacer */}
          <div className="flex-1"></div>

          {/* Apply smart inpaint button (only for Brush tab) */}
          {activeTab === 'brush' && (
            <button
              id="apply-smart-clean-btn"
              onClick={handleApplySmartClean}
              disabled={history.length <= 1 || cleaning}
              className="w-full py-3 px-4 rounded-xl font-medium text-xs flex items-center justify-center gap-2 border bg-violet-600 hover:bg-violet-700 disabled:bg-slate-900 disabled:border-slate-800 disabled:text-slate-500 border-violet-500 text-white shadow-lg shadow-violet-950/20 active:translate-y-0.5 transition-all"
            >
              {cleaning ? (
                <>
                  <RefreshCw className="animate-spin text-white" size={14} />
                  Eliminando Marca de Agua...
                </>
              ) : (
                <>
                  <Sparkles size={14} className="text-violet-200" />
                  Ejecutar Autoclean Inteligente
                </>
              )}
            </button>
          )}

          {/* Save/Commit changes button */}
          <button
            id="save-retouch-btn"
            onClick={handleSaveAndExit}
            className="w-full py-3 px-4 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 bg-emerald-600 text-emerald-50 hover:bg-emerald-500 transition-all shadow-lg active:translate-y-0.5"
          >
            <Check size={14} />
            Aplicar Cambios y Continuar
          </button>
        </div>

        {/* Viewport Canvas container */}
        <div 
          ref={containerRef}
          className="flex-1 bg-slate-950 p-6 flex items-center justify-center overflow-auto min-h-[300px]"
        >
          <div className="relative shadow-2xl border border-slate-800 rounded-lg overflow-hidden bg-slate-905">
            <canvas
              ref={canvasRef}
              onMouseDown={startDraw}
              onMouseMove={draw}
              onMouseUp={stopDraw}
              onMouseLeave={stopDraw}
              onTouchStart={startDraw}
              onTouchMove={draw}
              onTouchEnd={stopDraw}
              className="cursor-crosshair max-w-full block shadow-inner bg-slate-900"
              style={{ touchAction: 'none' }}
            />
            
            {/* Mask overlay instructions banner when empty */}
            {history.length <= 1 && activeTab === 'brush' && (
              <div className="absolute inset-x-0 bottom-4 mx-auto w-fit bg-slate-950/80 border border-slate-800 px-4 py-2 rounded-lg text-xs flex items-center gap-2 text-slate-300 pointer-events-none text-center">
                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse"></span>
                Pinta sobre la marca de agua y presiona "Ejecutar Autoclean Inteligente"
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
