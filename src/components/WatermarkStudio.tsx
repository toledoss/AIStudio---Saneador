import React, { useState, useRef, useEffect, useCallback, MouseEvent as ReactMouseEvent } from 'react';
import { UploadCloud, Download, Trash2, PenTool, Type, Move, Droplets, ZoomIn, ZoomOut } from 'lucide-react';

interface StyleConfig {
  id: string;
  name: string;
  fontFamily: string;
  color: string;
  compositeMode: GlobalCompositeOperation;
  baseOpacity: number;
  shadowBlur: number;
}

const WATERMARK_STYLES: StyleConfig[] = [
  {
    id: 'tattoo-ink',
    name: 'Tatuaje / Tinta (Piel)',
    fontFamily: '"Caveat", cursive',
    color: '#0a101d', // very dark blueish black
    compositeMode: 'multiply',
    baseOpacity: 0.85,
    shadowBlur: 2, // slight ink bleed
  },
  {
    id: 'pencil-sketch',
    name: 'Dibujo a Lápiz',
    fontFamily: '"Rock Salt", cursive',
    color: '#2a2a2a', // graphite gray
    compositeMode: 'multiply',
    baseOpacity: 0.7,
    shadowBlur: 0,
  },
  {
    id: 'marker',
    name: 'Marcador Permanente',
    fontFamily: '"Shadows Into Light", cursive',
    color: '#111111',
    compositeMode: 'source-over',
    baseOpacity: 0.9,
    shadowBlur: 0,
  },
  {
    id: 'scar',
    name: 'Cicatriz / Marca Blanca',
    fontFamily: '"Caveat", cursive',
    color: '#ffffff',
    compositeMode: 'overlay',
    baseOpacity: 0.8,
    shadowBlur: 1,
  },
  {
    id: 'blood',
    name: 'Sangre Seca',
    fontFamily: '"Rock Salt", cursive',
    color: '#3b0000',
    compositeMode: 'multiply',
    baseOpacity: 0.8,
    shadowBlur: 0,
  },
  {
    id: 'digital-clean',
    name: 'Digital Limpio',
    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
    color: '#ffffff',
    compositeMode: 'source-over',
    baseOpacity: 0.5,
    shadowBlur: 4, // glowing shadow to see on any bg
  },
  {
    id: 'social-pill',
    name: 'Etiqueta Social (Logos + Cápsula)',
    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
    color: '#ffffff',
    compositeMode: 'source-over',
    baseOpacity: 0.9,
    shadowBlur: 0,
  },
  {
    id: 'social-clean',
    name: 'Logos Sociales (Solo Trazo)',
    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
    color: '#ffffff',
    compositeMode: 'source-over',
    baseOpacity: 0.8,
    shadowBlur: 3,
  }
];

const applySphericalWarp = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  centerX: number,
  centerY: number,
  radius: number,
  strength: number
) => {
  if (strength === 0) return;

  const x1 = Math.max(0, Math.floor(centerX - radius));
  const y1 = Math.max(0, Math.floor(centerY - radius));
  const x2 = Math.min(width, Math.ceil(centerX + radius));
  const y2 = Math.min(height, Math.ceil(centerY + radius));
  const w = x2 - x1;
  const h = y2 - y1;

  if (w <= 0 || h <= 0) return;

  const imgData = ctx.getImageData(x1, y1, w, h);
  const data = imgData.data;
  const outData = new Uint8ClampedArray(data.length);

  // Calculate exponent for warp
  const power = strength >= 0 ? 1.0 + (strength * 2.0) : 1.0 / (1.0 - (strength * 2.0));

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const absX = x1 + x;
      const absY = y1 + y;
      
      const dx = absX - centerX;
      const dy = absY - centerY;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance < radius) {
        const rDist = distance / radius;
        const srcRDist = Math.pow(rDist, power);
        const srcDist = srcRDist * radius;
        
        const angle = Math.atan2(dy, dx);
        
        const srcAbsX = centerX + Math.cos(angle) * srcDist;
        const srcAbsY = centerY + Math.sin(angle) * srcDist;
        
        const srcX = Math.round(srcAbsX - x1);
        const srcY = Math.round(srcAbsY - y1);

        if (srcX >= 0 && srcX < w && srcY >= 0 && srcY < h) {
          const srcIdx = (srcY * w + srcX) * 4;
          const destIdx = (y * w + x) * 4;
          outData[destIdx] = data[srcIdx];
          outData[destIdx + 1] = data[srcIdx + 1];
          outData[destIdx + 2] = data[srcIdx + 2];
          outData[destIdx + 3] = data[srcIdx + 3];
        }
      } else {
        const destIdx = (y * w + x) * 4;
        outData[destIdx] = data[destIdx];
        outData[destIdx + 1] = data[destIdx + 1];
        outData[destIdx + 2] = data[destIdx + 2];
        outData[destIdx + 3] = data[destIdx + 3];
      }
    }
  }
  ctx.putImageData(new ImageData(outData, w, h), x1, y1);
};

export function WatermarkStudio() {
  const [baseImageFile, setBaseImageFile] = useState<File | null>(null);
  const [baseImageUrl, setBaseImageUrl] = useState<string | null>(null);
  const [baseImgObj, setBaseImgObj] = useState<HTMLImageElement | null>(null);

  const [text, setText] = useState('@GooddinesAI');
  const [styleId, setStyleId] = useState<string>('tattoo-ink');
  
  // Transform states
  const [position, setPosition] = useState({ x: 500, y: 500 });
  const [rotation, setRotation] = useState(0); // degrees
  const [fontSize, setFontSize] = useState(80);
  const [opacityOffset, setOpacityOffset] = useState(100); // 0-100 relative to base opacity
  const [volumeWarp, setVolumeWarp] = useState(0); // -100 to 100
  const [zoom, setZoom] = useState(1);
  const [fitScale, setFitScale] = useState(1);
  
  const [isDragging, setIsDragging] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [scrollStart, setScrollStart] = useState({ left: 0, top: 0 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Ctrl+Wheel to Zoom
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
        const zoomDelta = e.deltaY > 0 ? -0.15 : 0.15;
        setZoom(z => Math.max(0.25, Math.min(5, z + zoomDelta)));
      }
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, []);

  // Calculate container fit scale
  useEffect(() => {
    if (!baseImgObj || !containerRef.current) return;
    const cw = containerRef.current.clientWidth - 48; // padding
    const ch = containerRef.current.clientHeight - 48;
    if (cw <= 0 || ch <= 0) return;
    
    const scaleX = cw / baseImgObj.width;
    const scaleY = ch / baseImgObj.height;
    setFitScale(Math.min(scaleX, scaleY));
  }, [baseImgObj]);

  // Load image object when file changes
  useEffect(() => {
    if (!baseImageUrl) {
      setBaseImgObj(null);
      return;
    }
    const img = new Image();
    img.src = baseImageUrl;
    img.onload = () => {
      setBaseImgObj(img);
      // default position to center
      setPosition({ x: img.width / 2, y: img.height / 2 });
    };
  }, [baseImageUrl]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (baseImageUrl) URL.revokeObjectURL(baseImageUrl);
      setBaseImageFile(file);
      setBaseImageUrl(URL.createObjectURL(file));
    }
  };

  const clearImage = () => {
    if (baseImageUrl) URL.revokeObjectURL(baseImageUrl);
    setBaseImageFile(null);
    setBaseImageUrl(null);
    setBaseImgObj(null);
  };

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !baseImgObj) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas dimensions to match image
    canvas.width = baseImgObj.width;
    canvas.height = baseImgObj.height;

    // 1. Draw base image
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // ensure standard composite mode for base image
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1.0;
    ctx.shadowBlur = 0;
    ctx.drawImage(baseImgObj, 0, 0);

    if (!text.trim()) return;

    // 2. Setup watermark style
    const styleDef = WATERMARK_STYLES.find(s => s.id === styleId) || WATERMARK_STYLES[0];
    
    // Create an offscreen canvas to allow for warping
    const textCanvas = document.createElement('canvas');
    textCanvas.width = canvas.width;
    textCanvas.height = canvas.height;
    const textCtx = textCanvas.getContext('2d');
    if (!textCtx) return;

    textCtx.font = `${fontSize}px ${styleDef.fontFamily}`;
    textCtx.textAlign = 'center';
    textCtx.textBaseline = 'middle';
    textCtx.fillStyle = styleDef.color;

    // Apply shadow directly if no warp is requested
    if (styleDef.shadowBlur > 0 && volumeWarp === 0) {
      textCtx.shadowColor = styleDef.id === 'digital-clean' ? '#000000' : styleDef.color;
      textCtx.shadowBlur = styleDef.shadowBlur;
    }
    
    // Text drawing transform
    textCtx.save();
    textCtx.translate(position.x, position.y);
    textCtx.rotate((rotation * Math.PI) / 180);
    
    if (styleDef.id === 'social-pill' || styleDef.id === 'social-clean') {
        const isPill = styleDef.id === 'social-pill';
        const lowerText = text.toLowerCase();
        
        let iconType: 'x' | 'patreon' | 'pixiv' | 'all' = 'all';
        if (lowerText.includes('twitter') || lowerText.includes('x.com')) iconType = 'x';
        else if (lowerText.includes('patreon')) iconType = 'patreon';
        else if (lowerText.includes('pixiv')) iconType = 'pixiv';
        
        let displayText = text.trim();
        if (iconType === 'x') {
           displayText = displayText.replace(/.*(x\.com\/|twitter\.com\/|x\/twitter:\s*|twitter:\s*|x:\s*)/i, '').replace(/\/$/, '').trim();
        } else if (iconType === 'patreon') {
           displayText = displayText.replace(/.*(patreon\.com\/|patreon:\s*)/i, '').replace(/\/$/, '').trim();
        } else if (iconType === 'pixiv') {
           displayText = displayText.replace(/.*(pixiv\.net\/(?:en\/)?(?:users\/)?|pixiv:\s*)/i, '').replace(/\/$/, '').trim();
        }

        const xPath = new Path2D("M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.008 4.076H5.078z");
        const patreonPath = new Path2D("M15.38 0A8.62 8.62 0 1 0 24 8.62 8.61 8.61 0 0 0 15.38 0zM0 24h5.45V0H0v24z");

        const iconSize = fontSize * 0.8;
        const spacing = fontSize * 0.4;
        
        textCtx.font = `bold ${fontSize * 0.9}px ui-sans-serif, system-ui, sans-serif`;
        const pixivText = 'pixiv';
        const pixivWidth = textCtx.measureText(pixivText).width;
        
        textCtx.font = `600 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
        const textWidth = textCtx.measureText(displayText).width;
        
        const sepText = '•';
        textCtx.font = `400 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
        const sepWidth = textCtx.measureText(sepText).width;

        let totalW = textWidth;
        if (iconType === 'all') {
            totalW += iconSize + spacing + iconSize + spacing + pixivWidth + spacing * 1.5 + sepWidth + spacing * 1.5;
        } else if (iconType === 'pixiv') {
            totalW += pixivWidth + spacing * 1.2;
        } else {
            totalW += iconSize + spacing;
        }
        
        let cursorX = -totalW / 2;
        
        if (isPill) {
            textCtx.fillStyle = 'rgba(0, 0, 0, 0.65)';
            if (volumeWarp === 0) { // Only shadow if not warping
                textCtx.shadowColor = 'rgba(0,0,0,0.5)';
                textCtx.shadowBlur = 10;
            }
            const padX = fontSize * 0.8;
            const padY = fontSize * 0.6;
            const radius = fontSize * 0.5;
            
            textCtx.beginPath();
            textCtx.roundRect(-totalW/2 - padX, -fontSize/2 - padY * 0.8, totalW + padX*2, fontSize + padY*1.6, radius);
            textCtx.fill();
            textCtx.shadowBlur = 0; // reset for text
        }

        if (styleDef.id === 'social-clean') {
            textCtx.fillStyle = 'rgba(255, 255, 255, 0.98)';
            textCtx.shadowColor = 'rgba(0,0,0,0.8)';
            textCtx.shadowBlur = 4;
        } else {
            textCtx.fillStyle = styleDef.color;
        }
        
        const drawIcon = (path: Path2D, x: number, y: number, size: number) => {
            textCtx.save();
            textCtx.translate(x, y - size / 2.2);
            textCtx.scale(size / 24, size / 24);
            textCtx.fill(path);
            textCtx.restore();
        };

        if (iconType === 'all') {
            // Draw X
            drawIcon(xPath, cursorX, 0, iconSize);
            cursorX += iconSize + spacing;
            
            // Draw Patreon
            drawIcon(patreonPath, cursorX, 0, iconSize);
            cursorX += iconSize + spacing;
            
            // Draw Pixiv
            textCtx.font = `bold ${fontSize * 0.9}px ui-sans-serif, system-ui, sans-serif`;
            textCtx.textAlign = 'left';
            textCtx.textBaseline = 'middle';
            textCtx.fillText(pixivText, cursorX, 0);
            cursorX += pixivWidth + spacing * 1.5;
            
            // Draw Separator
            textCtx.font = `400 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
            textCtx.fillText(sepText, cursorX, 0);
            cursorX += sepWidth + spacing * 1.5;
        } else if (iconType === 'x') {
            drawIcon(xPath, cursorX, 0, iconSize);
            cursorX += iconSize + spacing;
        } else if (iconType === 'patreon') {
            drawIcon(patreonPath, cursorX, 0, iconSize);
            cursorX += iconSize + spacing;
        } else if (iconType === 'pixiv') {
            textCtx.font = `bold ${fontSize * 0.9}px ui-sans-serif, system-ui, sans-serif`;
            textCtx.textAlign = 'left';
            textCtx.textBaseline = 'middle';
            textCtx.fillText(pixivText, cursorX, 0);
            cursorX += pixivWidth + spacing * 1.2;
        }
        
        // Draw User Text
        textCtx.font = `600 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
        
        if (styleDef.id === 'social-clean') {
            textCtx.strokeStyle = "rgba(0, 0, 0, 0.9)";
            textCtx.lineWidth = Math.max(2, fontSize * 0.22);
            textCtx.lineJoin = "round";
            textCtx.strokeText(displayText, cursorX, 0);
        }
        textCtx.fillText(displayText, cursorX, 0);
        textCtx.shadowBlur = 0;
    } else {
        textCtx.fillText(text, 0, 0);
    }
    
    textCtx.restore();

    // Now apply Warp Displacement on textCanvas if needed
    if (volumeWarp !== 0) {
      const measured = textCtx.measureText(text);
      const textWidth = measured.width;
      const radius = Math.max(textWidth / 2, fontSize) * 1.5; 
      
      applySphericalWarp(textCtx, textCanvas.width, textCanvas.height, position.x, position.y, radius, volumeWarp / 100);
    }

    // Now composite textCanvas onto main canvas
    ctx.globalCompositeOperation = styleDef.compositeMode;
    ctx.globalAlpha = styleDef.baseOpacity * (opacityOffset / 100);
    
    // Add shadow back on composite if we warped it
    if (styleDef.shadowBlur > 0 && volumeWarp !== 0) {
       ctx.shadowColor = styleDef.id === 'digital-clean' ? '#000000' : styleDef.color;
       ctx.shadowBlur = styleDef.shadowBlur;
    }

    ctx.drawImage(textCanvas, 0, 0);

  }, [baseImgObj, text, styleId, position, rotation, fontSize, opacityOffset, volumeWarp]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  // Interactivity capabilities
  const getCanvasCoordinates = (e: ReactMouseEvent<HTMLCanvasElement> | MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const onMouseDown = (e: ReactMouseEvent<HTMLCanvasElement>) => {
    // Middle click for panning
    if (e.button === 1) {
      e.preventDefault();
      setIsPanning(true);
      setPanStart({ x: e.clientX, y: e.clientY });
      if (containerRef.current) {
        setScrollStart({ left: containerRef.current.scrollLeft, top: containerRef.current.scrollTop });
      }
      return;
    }
    
    // Left click for drag
    if (e.button === 0) {
      setIsDragging(true);
      const coords = getCanvasCoordinates(e);
      setPosition(coords);
    }
  };

  const onMouseMove = (e: ReactMouseEvent<HTMLCanvasElement>) => {
    if (isPanning && containerRef.current) {
      const dx = e.clientX - panStart.x;
      const dy = e.clientY - panStart.y;
      containerRef.current.scrollLeft = scrollStart.left - dx;
      containerRef.current.scrollTop = scrollStart.top - dy;
      return;
    }

    if (!isDragging) return;
    const coords = getCanvasCoordinates(e);
    setPosition(coords);
  };

  const onMouseUp = () => {
    setIsDragging(false);
    setIsPanning(false);
  };

  const exportImage = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ext = baseImageFile?.type === 'image/png' ? 'png' : 'jpeg';
    const mime = baseImageFile?.type || 'image/jpeg';
    
    canvas.toBlob((blob) => {
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Watermark_${Date.now()}.${ext}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
    }, mime, 0.95);
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-slate-900/40 border border-slate-800 p-6 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-6 relative overflow-hidden shadow-lg">
        <div className="absolute top-0 left-0 w-2 h-full bg-violet-500"></div>
        <div className="max-w-2xl flex flex-col gap-2 relative z-10">
          <h2 className="text-lg md:text-xl font-bold text-slate-50 tracking-tight flex items-center gap-2">
            <PenTool size={20} className="text-violet-400" />
            Estudio de Marcas de Agua y Tatuajes
          </h2>
          <p className="text-xs md:text-sm text-slate-300 leading-relaxed">
            Personaliza tus imágenes firmándolas de manera orgánica. Utiliza el texturizado de mezcla (blend-modes) 
            para que el texto se fusione con la imagen como si fuera un <strong>dibujo a lápiz</strong>, una marca de tinta, 
            o un <strong>tatuaje realista en la piel</strong> del personaje. <br/><span className="text-violet-300">Arrastra el texto directamente sobre la imagen para posicionarlo.</span><br/><span className="text-slate-400 text-xs">Usa <kbd className="bg-slate-800 px-1 rounded">Control + Rueda</kbd> para hacer zoom y mantén el botón central/rueda del ratón para desplazarte libremente.</span>
          </p>
        </div>
      </div>

      {!baseImgObj ? (
        <div 
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-slate-800 hover:border-violet-500/50 bg-slate-900/20 hover:bg-slate-900/40 rounded-2xl p-12 flex flex-col items-center justify-center transition-all cursor-pointer group min-h-[300px]"
        >
          <div className="bg-slate-950 p-4 rounded-full mb-4 border border-slate-800 group-hover:bg-violet-600/10 group-hover:border-violet-500/30 transition-all">
            <UploadCloud className="text-slate-500 group-hover:text-violet-400" size={32} />
          </div>
          <p className="text-base text-slate-200 font-medium mb-1">Sube la imagen a firmar</p>
          <p className="text-sm text-slate-500">Haz clic aquí para seleccionar el archivo</p>
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileUpload} 
            className="hidden" 
            accept="image/png, image/jpeg, image/webp" 
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Controls Sidebar */}
          <div className="lg:col-span-1 space-y-4">
            <div className="bg-slate-950 border border-slate-850 p-5 rounded-2xl flex flex-col gap-5 sticky top-6">
              
              {/* Text Input */}
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold block mb-2">
                  Texto de Marca
                </label>
                <input 
                  type="text" 
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-violet-500"
                  placeholder="@GooddinesAI"
                />
              </div>

              {/* Styles */}
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold block mb-2">
                  Estilo Visual (Blend)
                </label>
                <div className="flex flex-col gap-2">
                  {WATERMARK_STYLES.map(style => (
                    <button
                      key={style.id}
                      onClick={() => setStyleId(style.id)}
                      className={`text-left px-3 py-2.5 rounded-lg border text-xs font-medium transition-all flex items-center gap-2 ${
                        styleId === style.id 
                          ? 'bg-violet-600/10 border-violet-500 text-violet-300' 
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:bg-slate-800/50'
                      }`}
                    >
                      {style.id === 'tattoo-ink' ? <Droplets size={14} /> : style.id === 'pencil-sketch' ? <PenTool size={14} /> : <Type size={14} />}
                      {style.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sliders */}
              <div className="space-y-4 pt-2 border-t border-slate-800/50">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] text-slate-400 uppercase tracking-wider">Tamaño</label>
                    <span className="text-[10px] font-mono text-violet-400 font-bold">{fontSize}px</span>
                  </div>
                  <input 
                    type="range" min="10" max="600" step="5"
                    value={fontSize} onChange={(e) => setFontSize(parseInt(e.target.value))}
                    className="w-full h-1 bg-slate-900 rounded-lg appearance-none cursor-pointer accent-violet-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] text-slate-400 uppercase tracking-wider">Rotación</label>
                    <span className="text-[10px] font-mono text-violet-400 font-bold">{rotation}°</span>
                  </div>
                  <input 
                    type="range" min="-180" max="180" step="1"
                    value={rotation} onChange={(e) => setRotation(parseInt(e.target.value))}
                    className="w-full h-1 bg-slate-900 rounded-lg appearance-none cursor-pointer accent-violet-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] text-slate-400 uppercase tracking-wider">Intensidad (Opacidad)</label>
                    <span className="text-[10px] font-mono text-violet-400 font-bold">{opacityOffset}%</span>
                  </div>
                  <input 
                    type="range" min="10" max="100" step="1"
                    value={opacityOffset} onChange={(e) => setOpacityOffset(parseInt(e.target.value))}
                    className="w-full h-1 bg-slate-900 rounded-lg appearance-none cursor-pointer accent-violet-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[10px] text-slate-400 uppercase tracking-wider">Volumen (Piel / Curvas)</label>
                    <span className="text-[10px] font-mono text-violet-400 font-bold">{volumeWarp}%</span>
                  </div>
                  <input 
                    type="range" min="-100" max="100" step="2"
                    value={volumeWarp} onChange={(e) => setVolumeWarp(parseInt(e.target.value))}
                    className="w-full h-1 bg-slate-900 rounded-lg appearance-none cursor-pointer accent-violet-500"
                  />
                  <span className="text-[9px] text-slate-500 block mt-1 leading-tight">Positivo: Expande (Seno/Músculo). Negativo: Contrae. 0: Plano.</span>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800/50 flex flex-col gap-2">
                <button
                  onClick={exportImage}
                  className="w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all bg-violet-600 hover:bg-violet-500 text-white shadow-violet-900/20 shadow-lg border border-violet-500"
                >
                  <Download size={16} />
                  Descargar Imagen
                </button>
                <button
                  onClick={clearImage}
                  className="w-full py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-all bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800"
                >
                  <Trash2 size={14} />
                  Descartar
                </button>
              </div>

            </div>
          </div>

          {/* Canvas Workspace */}
          <div className="lg:col-span-3">
            <div className="bg-slate-950 border border-slate-850 rounded-2xl flex flex-col relative h-[80vh] overflow-hidden">
              
              {/* Zoom Controls overlays */}
              <div className="absolute top-4 right-6 flex items-center gap-1 bg-slate-900/80 backdrop-blur border border-slate-800 p-1.5 rounded-lg z-20 shadow-lg pointer-events-auto">
                <button onClick={() => setZoom(z => Math.max(0.25, z - 0.25))} className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors">
                  <ZoomOut size={16} />
                </button>
                <div className="text-[10px] text-slate-300 font-mono w-10 text-center font-bold">
                  {Math.round(zoom * 100)}%
                </div>
                <button onClick={() => setZoom(z => Math.min(4, z + 0.25))} className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors">
                  <ZoomIn size={16} />
                </button>
              </div>

              <div className="absolute top-4 left-6 flex items-center gap-2 bg-slate-900/80 backdrop-blur border border-slate-800 px-3 py-2 rounded-lg z-20 pointer-events-none shadow-lg">
                <Move size={14} className="text-violet-400" />
                <span className="text-[10px] text-slate-300 font-semibold uppercase tracking-wider">Arrastra para posicionar</span>
              </div>
              
              {/* Scrollable explicit scaled workspace */}
              <div ref={containerRef} className="overflow-auto w-full h-full bg-slate-900/30 flex">
                <div className="m-auto flex p-6 min-w-full min-h-full">
                  <canvas
                    ref={canvasRef}
                    onMouseDown={onMouseDown}
                    onMouseMove={onMouseMove}
                    onMouseUp={onMouseUp}
                    onMouseLeave={onMouseUp}
                    className="cursor-move touch-none m-auto shadow-2xl rounded-md border border-slate-800 bg-slate-950 transition-all duration-200"
                    style={{ 
                      display: 'block',
                      width: baseImgObj ? `${baseImgObj.width * fitScale * zoom}px` : 'auto',
                      height: baseImgObj ? `${baseImgObj.height * fitScale * zoom}px` : 'auto',
                      flexShrink: 0
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
