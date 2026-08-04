import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Upload, 
  Trash2, 
  ArrowUp, 
  ArrowDown, 
  Download, 
  Eye, 
  Sliders, 
  Type, 
  Sparkles, 
  RefreshCw, 
  Check, 
  Plus, 
  EyeOff, 
  Layers,
  ArrowLeft,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ShieldAlert,
  Wand2,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Palette,
  Grid
} from 'lucide-react';
import { injectCensorTextMetadata } from '../utils/metadata';

interface UploadedSlot {
  id: string;
  file: File;
  previewUrl: string;
  imgElement: HTMLImageElement | null;
  opacity: number;
  blur: number;
  pixelate: number; // pixel size 1 (none) to 50 (heavy)
}

interface ImageCensorCompositorProps {
  onBackToMenu?: () => void;
  onSwitchMode?: (mode: 'censor' | 'manga') => void;
}

export default function ImageCensorCompositor({ onBackToMenu, onSwitchMode }: ImageCensorCompositorProps) {
  const [slots, setSlots] = useState<UploadedSlot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [layout, setLayout] = useState<'auto' | 'grid' | 'horizontal' | 'vertical'>('auto');
  const [backColor, setBackColor] = useState<'transparent' | 'black' | 'white' | 'slate'>('transparent');
  const [exportFormat, setExportFormat] = useState<'png' | 'jpeg' | 'webp'>('jpeg');
  const [isExporting, setIsExporting] = useState(false);

  // Studio Workspace Canvas States (Infinite Workbench Engine)
  const [studioZoom, setStudioZoom] = useState(100);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isMiddlePanning, setIsMiddlePanning] = useState(false);
  const [activeTool, setActiveTool] = useState<'select' | 'pan'>('select');
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const canvasViewportRef = useRef<HTMLDivElement | null>(null);
  const panStartRef = useRef<{ x: number; y: number; initialPanX: number; initialPanY: number } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(prev => prev === msg ? null : prev), 2200);
  }, []);

  // Text overlay configurations
  const [showOverlayText, setShowOverlayText] = useState(true);
  const [overlayText, setOverlayText] = useState(
    "Support my work and get high-res art on Patreon:\nhttps://www.patreon.com/gooddinesai\n\nPatreonでのご支援・高画質版はこちら：\nhttps://www.patreon.com/gooddinesai"
  );
  const [textFontSize, setTextFontSize] = useState(60);
  const [textColor, setTextColor] = useState('#ffffff');
  const [textBgStyle, setTextBgStyle] = useState<'band' | 'box' | 'glass' | 'stripes' | 'neon' | 'shadow' | 'none'>('box');
  const [textBgOpacity, setTextBgOpacity] = useState(0.20);
  const [textBgColor, setTextBgColor] = useState('#090d16');
  const [textLineHeight, setTextLineHeight] = useState(1.4);
  const [textFontType, setTextFontType] = useState<'sans' | 'serif' | 'mono'>('sans');
  const [textCase, setTextCase] = useState<'normal' | 'uppercase' | 'uppercase-spaced'>('uppercase');
  const [textBorders, setTextBorders] = useState<'none' | 'top-bottom' | 'double-line' | 'corners'>('corners');
  const [neonColor, setNeonColor] = useState('#d946ef');
  
  // Custom enhanced shadow styles
  const [textShadowType, setTextShadowType] = useState<'retro-offset' | 'soft-glow' | 'thick-outline' | 'none'>('retro-offset');
  const [textShadowColor, setTextShadowColor] = useState('#000000');
  const [textShadowBlur, setTextShadowBlur] = useState(5);
  const [textShadowOffset, setTextShadowOffset] = useState(3);

  // Grid / render options
  const [canvasResolution, setCanvasResolution] = useState<'auto' | 'fhd' | 'qhd' | 'uhd' | 'square' | 'square-large' | 'dslr' | 'dslr-large'>('fhd');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Wheel Zoom focused on mouse cursor location (Infinite Workspace)
  useEffect(() => {
    const viewport = canvasViewportRef.current;
    if (!viewport) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();

      const rect = viewport.getBoundingClientRect();
      const mouseX = e.clientX - (rect.left + rect.width / 2);
      const mouseY = e.clientY - (rect.top + rect.height / 2);

      const zoomChange = e.deltaY < 0 ? 12 : -12;

      setStudioZoom(prevZoom => {
        const newZoom = Math.max(15, Math.min(500, prevZoom + zoomChange));
        if (newZoom === prevZoom) return prevZoom;

        const oldScale = prevZoom / 100;
        const newScale = newZoom / 100;
        const scaleRatio = newScale / oldScale;

        setPanOffset(prevPan => ({
          x: mouseX - (mouseX - prevPan.x) * scaleRatio,
          y: mouseY - (mouseY - prevPan.y) * scaleRatio
        }));

        return newZoom;
      });
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, []);

  // Middle Click (Scroll Wheel Button) or Pan Tool Infinite Drag Panning
  useEffect(() => {
    const viewport = canvasViewportRef.current;
    if (!viewport) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (e.button === 1 || (activeTool === 'pan' && e.button === 0)) {
        e.preventDefault();
        setIsMiddlePanning(true);
        panStartRef.current = {
          x: e.clientX,
          y: e.clientY,
          initialPanX: panOffset.x,
          initialPanY: panOffset.y
        };
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isMiddlePanning || !panStartRef.current) return;
      e.preventDefault();
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      setPanOffset({
        x: panStartRef.current.initialPanX + dx,
        y: panStartRef.current.initialPanY + dy
      });
    };

    const handleMouseUp = () => {
      if (isMiddlePanning) {
        setIsMiddlePanning(false);
        panStartRef.current = null;
      }
    };

    viewport.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      viewport.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [activeTool, isMiddlePanning, panOffset]);

  // Keybindings Effect (Delete, Ctrl+C, Ctrl+V, Ctrl+X)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) {
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedSlotId) {
          e.preventDefault();
          const slot = slots.find(s => s.id === selectedSlotId);
          if (slot) {
            removeSlot(slot.id, slot.previewUrl);
            showToast('Imagen eliminada del compositor');
          }
        }
      } else if (e.ctrlKey || e.metaKey) {
        if (e.key === 'c' || e.key === 'C') {
          if (selectedSlotId) {
            e.preventDefault();
            showToast('Ajustes de ranura copiados');
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedSlotId, slots, showToast]);

  // Global settings for ease of use
  const applyParamsToAll = (type: 'opacity' | 'blur' | 'pixelate', val: number) => {
    setSlots(prev => prev.map(slot => ({
      ...slot,
      [type]: val
    })));
    showToast(`Aplicado a todas: ${type} = ${val}`);
  };

  // Add files callback
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      addFiles(Array.from(e.target.files));
    }
  };

  const addFiles = (filesList: File[]) => {
    const spaceLeft = 4 - slots.length;
    if (spaceLeft <= 0) return;

    const filesToAdd = filesList.slice(0, spaceLeft);
    
    filesToAdd.forEach(file => {
      const previewUrl = URL.createObjectURL(file);
      const img = new Image();
      img.src = previewUrl;
      
      const newSlot: UploadedSlot = {
        id: Math.random().toString(36).substring(2, 9),
        file,
        previewUrl,
        imgElement: null,
        opacity: 1.0,
        blur: 20,
        pixelate: 1
      };

      img.onload = () => {
        setSlots(prev => prev.map(s => s.id === newSlot.id ? { ...s, imgElement: img } : s));
      };

      setSlots(prev => [...prev, newSlot]);
    });

    if (fileInputRef.current) fileInputRef.current.value = '';
    showToast(`${filesToAdd.length} imagen(es) añadida(s)`);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files) {
      addFiles(Array.from(e.dataTransfer.files));
    }
  };

  const moveSlot = (index: number, direction: 'up' | 'down') => {
    const newSlots = [...slots];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex >= 0 && targetIndex < slots.length) {
      const temp = newSlots[index];
      newSlots[index] = newSlots[targetIndex];
      newSlots[targetIndex] = temp;
      setSlots(newSlots);
    }
  };

  const removeSlot = (id: string, url: string) => {
    URL.revokeObjectURL(url);
    setSlots(prev => prev.filter(s => s.id !== id));
    if (selectedSlotId === id) setSelectedSlotId(null);
  };

  const updateSlot = (id: string, updates: Partial<UploadedSlot>) => {
    setSlots(prev => prev.map(s => s.id === id ? { ...s, ...updates } : s));
  };

  // Load saved preferences on mount
  useEffect(() => {
    try {
      const savedLayout = localStorage.getItem('censor_layout');
      if (savedLayout) setLayout(savedLayout as any);

      const savedBackColor = localStorage.getItem('censor_backColor');
      if (savedBackColor) setBackColor(savedBackColor as any);

      const savedExportFormat = localStorage.getItem('censor_exportFormat');
      if (savedExportFormat) setExportFormat(savedExportFormat as any);

      const savedShowOverlayText = localStorage.getItem('censor_showOverlayText');
      if (savedShowOverlayText !== null) setShowOverlayText(savedShowOverlayText === 'true');

      const savedOverlayText = localStorage.getItem('censor_overlayText');
      if (savedOverlayText) setOverlayText(savedOverlayText);

      const savedTextFontSize = localStorage.getItem('censor_textFontSize');
      if (savedTextFontSize) setTextFontSize(parseInt(savedTextFontSize));

      const savedTextColor = localStorage.getItem('censor_textColor');
      if (savedTextColor) setTextColor(savedTextColor);

      const savedTextBgStyle = localStorage.getItem('censor_textBgStyle');
      if (savedTextBgStyle) setTextBgStyle(savedTextBgStyle as any);

      const savedTextBgOpacity = localStorage.getItem('censor_textBgOpacity');
      if (savedTextBgOpacity) setTextBgOpacity(parseFloat(savedTextBgOpacity));

      const savedTextBgColor = localStorage.getItem('censor_textBgColor');
      if (savedTextBgColor) setTextBgColor(savedTextBgColor);

      const savedTextLineHeight = localStorage.getItem('censor_textLineHeight');
      if (savedTextLineHeight) setTextLineHeight(parseFloat(savedTextLineHeight));

      const savedTextFontType = localStorage.getItem('censor_textFontType');
      if (savedTextFontType) setTextFontType(savedTextFontType as any);

      const savedTextCase = localStorage.getItem('censor_textCase');
      if (savedTextCase) setTextCase(savedTextCase as any);

      const savedTextBorders = localStorage.getItem('censor_textBorders');
      if (savedTextBorders) setTextBorders(savedTextBorders as any);

      const savedNeonColor = localStorage.getItem('censor_neonColor');
      if (savedNeonColor) setNeonColor(savedNeonColor);

      const savedCanvasResolution = localStorage.getItem('censor_canvasResolution');
      if (savedCanvasResolution) setCanvasResolution(savedCanvasResolution as any);

      const savedShadowType = localStorage.getItem('censor_textShadowType');
      if (savedShadowType) setTextShadowType(savedShadowType as any);

      const savedShadowColor = localStorage.getItem('censor_textShadowColor');
      if (savedShadowColor) setTextShadowColor(savedShadowColor);

      const savedShadowBlur = localStorage.getItem('censor_textShadowBlur');
      if (savedShadowBlur) setTextShadowBlur(parseFloat(savedShadowBlur));

      const savedShadowOffset = localStorage.getItem('censor_textShadowOffset');
      if (savedShadowOffset) setTextShadowOffset(parseFloat(savedShadowOffset));
    } catch (e) {
      console.warn("No se pudo cargar desde el almacenamiento local:", e);
    }
  }, []);

  // Save preferences whenever they change
  useEffect(() => {
    try {
      localStorage.setItem('censor_layout', layout);
      localStorage.setItem('censor_backColor', backColor);
      localStorage.setItem('censor_exportFormat', exportFormat);
      localStorage.setItem('censor_showOverlayText', String(showOverlayText));
      localStorage.setItem('censor_overlayText', overlayText);
      localStorage.setItem('censor_textFontSize', String(textFontSize));
      localStorage.setItem('censor_textColor', textColor);
      localStorage.setItem('censor_textBgStyle', textBgStyle);
      localStorage.setItem('censor_textBgOpacity', String(textBgOpacity));
      localStorage.setItem('censor_textBgColor', textBgColor);
      localStorage.setItem('censor_textLineHeight', String(textLineHeight));
      localStorage.setItem('censor_textFontType', textFontType);
      localStorage.setItem('censor_textCase', textCase);
      localStorage.setItem('censor_textBorders', textBorders);
      localStorage.setItem('censor_neonColor', neonColor);
      localStorage.setItem('censor_canvasResolution', canvasResolution);
      
      localStorage.setItem('censor_textShadowType', textShadowType);
      localStorage.setItem('censor_textShadowColor', textShadowColor);
      localStorage.setItem('censor_textShadowBlur', String(textShadowBlur));
      localStorage.setItem('censor_textShadowOffset', String(textShadowOffset));
    } catch (e) {
      console.warn("No se pudo guardar en el almacenamiento local:", e);
    }
  }, [
    layout, backColor, exportFormat, showOverlayText, overlayText, textFontSize,
    textColor, textBgStyle, textBgOpacity, textBgColor, textLineHeight,
    textFontType, textCase, textBorders, neonColor, canvasResolution,
    textShadowType, textShadowColor, textShadowBlur, textShadowOffset
  ]);

  // Live Canvas Compilation rendering
  useEffect(() => {
    renderComposite();
  }, [
    slots, layout, backColor, showOverlayText, overlayText, textFontSize, 
    textColor, textBgStyle, textBgOpacity, textBgColor, canvasResolution, 
    textLineHeight, textFontType, textCase, textBorders, neonColor,
    textShadowType, textShadowColor, textShadowBlur, textShadowOffset
  ]);

  const renderComposite = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 1920;
    let height = 1080;

    if (canvasResolution === 'square') {
      width = 1200;
      height = 1200;
    } else if (canvasResolution === 'square-large') {
      width = 2400;
      height = 2400;
    } else if (canvasResolution === 'qhd') {
      width = 2560;
      height = 1440;
    } else if (canvasResolution === 'uhd') {
      width = 3840;
      height = 2160;
    } else if (canvasResolution === 'dslr') {
      width = 3600;
      height = 2400;
    } else if (canvasResolution === 'dslr-large') {
      width = 5400;
      height = 3600;
    } else if (canvasResolution === 'auto' && slots.length > 0 && slots[0].imgElement) {
      width = slots[0].imgElement.naturalWidth || 1920;
      height = slots[0].imgElement.naturalHeight || 1080;
    }

    canvas.width = width;
    canvas.height = height;

    ctx.clearRect(0, 0, width, height);

    if (backColor === 'black') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);
    } else if (backColor === 'white') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    } else if (backColor === 'slate') {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, width, height);
    } else {
      const gp = 20;
      ctx.fillStyle = '#0e1726';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#152033';
      for (let y = 0; y < height; y += gp * 2) {
        for (let x = 0; x < width; x += gp * 2) {
          ctx.fillRect(x, y, gp, gp);
          ctx.fillRect(x + gp, y + gp, gp, gp);
        }
      }
    }

    if (slots.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 36px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Suba imágenes de origen para componer su previsualización', width / 2, height / 2);
      return;
    }

    const numFiles = slots.length;
    let currentLayout = layout;
    if (currentLayout === 'auto') {
      if (numFiles === 1) currentLayout = 'vertical';
      else if (numFiles === 2) currentLayout = 'horizontal';
      else if (numFiles === 3) currentLayout = 'horizontal';
      else currentLayout = 'grid';
    }

    interface Rect { x: number; y: number; w: number; h: number }
    const rects: Rect[] = [];

    if (currentLayout === 'vertical') {
      const hPerImg = height / numFiles;
      for (let i = 0; i < numFiles; i++) {
        rects.push({ x: 0, y: i * hPerImg, w: width, h: hPerImg });
      }
    } else if (currentLayout === 'horizontal') {
      const wPerImg = width / numFiles;
      for (let i = 0; i < numFiles; i++) {
        rects.push({ x: i * wPerImg, y: 0, w: wPerImg, h: height });
      }
    } else if (currentLayout === 'grid') {
      if (numFiles === 1) {
        rects.push({ x: 0, y: 0, w: width, h: height });
      } else if (numFiles === 2) {
        rects.push({ x: 0, y: 0, w: width / 2, h: height });
        rects.push({ x: width / 2, y: 0, w: width / 2, h: height });
      } else if (numFiles === 3) {
        rects.push({ x: 0, y: 0, w: width / 2, h: height / 2 });
        rects.push({ x: width / 2, y: 0, w: width / 2, h: height / 2 });
        rects.push({ x: 0, y: height / 2, w: width, h: height / 2 });
      } else {
        rects.push({ x: 0, y: 0, w: width / 2, h: height / 2 });
        rects.push({ x: width / 2, y: 0, w: width / 2, h: height / 2 });
        rects.push({ x: 0, y: height / 2, w: width / 2, h: height / 2 });
        rects.push({ x: width / 2, y: height / 2, w: width / 2, h: height / 2 });
      }
    }

    slots.forEach((slot, index) => {
      const el = slot.imgElement;
      if (!el) return;
      const r = rects[index];
      if (!r) return;

      ctx.save();
      
      ctx.beginPath();
      ctx.rect(r.x, r.y, r.w, r.h);
      ctx.clip();

      ctx.globalAlpha = slot.opacity;

      const iW = el.naturalWidth;
      const iH = el.naturalHeight;
      const imgRatio = iW / iH;
      const rectRatio = r.w / r.h;

      let drawW = r.w;
      let drawH = r.h;
      let drawX = r.x;
      let drawY = r.y;

      if (imgRatio > rectRatio) {
        drawW = r.h * imgRatio;
        drawX = r.x + (r.w - drawW) / 2;
      } else {
        drawH = r.w / imgRatio;
        drawY = r.y + (r.h - drawH) / 2;
      }

      const shouldBlur = slot.blur > 0;
      const shouldPixelate = slot.pixelate > 1;

      if (shouldBlur && 'filter' in ctx) {
        ctx.filter = `blur(${slot.blur}px)`;
      }

      if (shouldPixelate) {
        const pxSize = Math.max(2, slot.pixelate);
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = r.w / pxSize;
        tempCanvas.height = r.h / pxSize;
        const tempCtx = tempCanvas.getContext('2d');
        
        if (tempCtx) {
          tempCtx.imageSmoothingEnabled = false;
          tempCtx.drawImage(el, 0, 0, tempCanvas.width, tempCanvas.height);
          
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(tempCanvas, r.x, r.y, r.w, r.h);
          ctx.imageSmoothingEnabled = true;
        }
      } else {
        ctx.drawImage(el, drawX, drawY, drawW, drawH);
      }

      ctx.restore();
    });

    if (showOverlayText && overlayText.trim()) {
      ctx.save();

      let rawLines = overlayText.split('\n');
      let textLines = [...rawLines];
      if (textCase === 'uppercase') {
        textLines = textLines.map(line => line.toUpperCase());
      } else if (textCase === 'uppercase-spaced') {
        textLines = textLines.map(line => line.toUpperCase().split('').map(char => char === ' ' ? '   ' : char).join(' '));
      }

      let fontFamily = 'system-ui, -apple-system, sans-serif';
      if (textFontType === 'serif') {
        fontFamily = '"Playfair Display", Georgia, "Times New Roman", serif';
      } else if (textFontType === 'mono') {
        fontFamily = '"JetBrains Mono", Courier New, monospace';
      }
      
      ctx.font = `bold ${textFontSize}px ${fontFamily}`;
      ctx.textAlign = 'center';
      
      const parsedLineHeight = textFontSize * textLineHeight;
      const totalTextHeight = textLines.length * parsedLineHeight;
      
      const centerY = height / 2;
      const startY = centerY - (totalTextHeight / 2) + (parsedLineHeight / 2);

      let maxLineWidth = 0;
      textLines.forEach(line => {
        const m = ctx.measureText(line).width;
        if (m > maxLineWidth) maxLineWidth = m;
      });

      if (textBgStyle !== 'none' && textBgStyle !== 'shadow' && textBgStyle !== 'neon') {
        ctx.fillStyle = textBgColor;
        ctx.globalAlpha = textBgOpacity;

        if (textBgStyle === 'band') {
          const bandHeight = totalTextHeight + textFontSize * 1.5;
          ctx.fillRect(0, centerY - (bandHeight / 2), width, bandHeight);
        } else if (textBgStyle === 'box') {
          const boxW = Math.min(width - 60, maxLineWidth + textFontSize * 2.2);
          const boxH = totalTextHeight + textFontSize * 1.5;
          const boxX = (width - boxW) / 2;
          const boxY = centerY - (boxH / 2);
          
          ctx.beginPath();
          ctx.roundRect?.(boxX, boxY, boxW, boxH, 16);
          ctx.fill();
        } else if (textBgStyle === 'glass') {
          const boxW = Math.min(width - 60, maxLineWidth + textFontSize * 2.2);
          const boxH = totalTextHeight + textFontSize * 1.6;
          const boxX = (width - boxW) / 2;
          const boxY = centerY - (boxH / 2);

          ctx.fillStyle = textBgColor;
          ctx.beginPath();
          ctx.roundRect?.(boxX, boxY, boxW, boxH, 20);
          ctx.fill();

          const grad = ctx.createLinearGradient(boxX, boxY, boxX + boxW, boxY + boxH);
          grad.addColorStop(0, 'rgba(255, 255, 255, 0.15)');
          grad.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
          ctx.fillStyle = grad;
          ctx.globalAlpha = 1.0;
          ctx.beginPath();
          ctx.roundRect?.(boxX, boxY, boxW, boxH, 20);
          ctx.fill();

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect?.(boxX, boxY, boxW, boxH, 20);
          ctx.stroke();
        } else if (textBgStyle === 'stripes') {
          const bandHeight = totalTextHeight + textFontSize * 1.8;
          const bandY = centerY - (bandHeight / 2);

          ctx.fillStyle = '#fabf0c';
          ctx.fillRect(0, bandY, width, bandHeight);

          ctx.save();
          ctx.beginPath();
          ctx.rect(0, bandY, width, bandHeight);
          ctx.clip();
          ctx.fillStyle = '#0f172a';
          const stripeWidth = 32;
          const stripeGap = 40;
          for (let x = -bandHeight; x < width + bandHeight; x += stripeWidth + stripeGap) {
            ctx.beginPath();
            ctx.moveTo(x, bandY);
            ctx.lineTo(x + stripeWidth, bandY);
            ctx.lineTo(x + stripeWidth + bandHeight * 0.8, bandY + bandHeight);
            ctx.lineTo(x + bandHeight * 0.8, bandY + bandHeight);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();

          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 6;
          ctx.strokeRect(0, bandY, width, bandHeight);

          const stripeBoxW = Math.min(width - 80, maxLineWidth + textFontSize * 1.6);
          const stripeBoxH = totalTextHeight + textFontSize * 0.9;
          ctx.fillStyle = '#020617';
          ctx.globalAlpha = 0.94;
          ctx.beginPath();
          ctx.roundRect?.((width - stripeBoxW) / 2, centerY - (stripeBoxH / 2), stripeBoxW, stripeBoxH, 12);
          ctx.fill();
        }
      }

      if (textBorders !== 'none') {
        ctx.globalAlpha = 1.0;
        ctx.strokeStyle = textColor;
        
        if (textBorders === 'top-bottom') {
          ctx.lineWidth = Math.max(1.5, textFontSize * 0.04);
          const lineOffset = textFontSize * 0.55;
          const w = Math.min(width - 100, maxLineWidth + 40);
          ctx.beginPath();
          ctx.moveTo(width / 2 - w / 2, centerY - (totalTextHeight / 2) - lineOffset);
          ctx.lineTo(width / 2 + w / 2, centerY - (totalTextHeight / 2) - lineOffset);
          ctx.moveTo(width / 2 - w / 2, centerY + (totalTextHeight / 2) + lineOffset);
          ctx.lineTo(width / 2 + w / 2, centerY + (totalTextHeight / 2) + lineOffset);
          ctx.stroke();
        } else if (textBorders === 'double-line') {
          ctx.lineWidth = 1;
          const lineOffset = textFontSize * 0.6;
          const w = Math.min(width - 100, maxLineWidth + 60);
          
          ctx.beginPath();
          ctx.moveTo(width / 2 - w / 2, centerY - (totalTextHeight / 2) - lineOffset);
          ctx.lineTo(width / 2 + w / 2, centerY - (totalTextHeight / 2) - lineOffset);
          ctx.moveTo(width / 2 - w / 2, centerY - (totalTextHeight / 2) - lineOffset - 6);
          ctx.lineTo(width / 2 + w / 2, centerY - (totalTextHeight / 2) - lineOffset - 6);
          
          ctx.moveTo(width / 2 - w / 2, centerY + (totalTextHeight / 2) + lineOffset);
          ctx.lineTo(width / 2 + w / 2, centerY + (totalTextHeight / 2) + lineOffset);
          ctx.moveTo(width / 2 - w / 2, centerY + (totalTextHeight / 2) + lineOffset + 6);
          ctx.lineTo(width / 2 + w / 2, centerY + (totalTextHeight / 2) + lineOffset + 6);
          ctx.stroke();
        } else if (textBorders === 'corners') {
          ctx.lineWidth = Math.max(2, textFontSize * 0.06);
          const borderOffset = textFontSize * 0.4;
          const w = Math.min(width - 40, maxLineWidth + borderOffset * 2);
          const h = totalTextHeight + borderOffset * 1.4;
          
          const x1 = (width - w) / 2;
          const y1 = centerY - h / 2;
          const x2 = x1 + w;
          const y2 = y1 + h;
          const cornerLen = Math.max(20, textFontSize * 0.6);

          ctx.beginPath(); ctx.moveTo(x1 + cornerLen, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 + cornerLen); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x2 - cornerLen, y1); ctx.lineTo(x2, y1); ctx.lineTo(x2, y1 + cornerLen); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x1 + cornerLen, y2); ctx.lineTo(x1, y2); ctx.lineTo(x1, y2 - cornerLen); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x2 - cornerLen, y2); ctx.lineTo(x2, y2); ctx.lineTo(x2, y2 - cornerLen); ctx.stroke();
        }
      }

      ctx.globalAlpha = 1.0;
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      textLines.forEach((line, i) => {
        const lineY = startY + (i * parsedLineHeight);
        
        if (textBgStyle === 'neon') {
          ctx.save();
          ctx.shadowColor = neonColor;
          ctx.shadowBlur = 24;
          ctx.strokeStyle = neonColor;
          ctx.lineWidth = Math.max(5, textFontSize * 0.15);
          ctx.strokeText(line, width / 2, lineY);
          
          ctx.shadowBlur = 8;
          ctx.lineWidth = Math.max(2, textFontSize * 0.05);
          ctx.strokeText(line, width / 2, lineY);
          ctx.restore();
        }
        
        if (textShadowType !== 'none') {
          ctx.save();
          if (textShadowType === 'retro-offset') {
            ctx.fillStyle = textShadowColor;
            ctx.fillText(line, width / 2 + textShadowOffset, lineY + textShadowOffset);
          } else if (textShadowType === 'soft-glow') {
            ctx.shadowColor = textShadowColor;
            ctx.shadowBlur = textShadowBlur * 1.5;
            ctx.shadowOffsetX = textShadowOffset * 0.4;
            ctx.shadowOffsetY = textShadowOffset * 0.4;
            ctx.fillStyle = textShadowColor;
            ctx.fillText(line, width / 2, lineY);
            ctx.fillText(line, width / 2, lineY);
          } else if (textShadowType === 'thick-outline') {
            ctx.strokeStyle = textShadowColor;
            ctx.lineWidth = Math.max(2, textShadowBlur);
            ctx.lineJoin = 'round';
            ctx.strokeText(line, width / 2, lineY);
          }
          ctx.restore();
        }

        ctx.fillStyle = textColor;
        ctx.fillText(line, width / 2, lineY);
      });

      ctx.restore();
    }
  };

  const handleExport = () => {
    const canvas = canvasRef.current;
    if (!canvas || slots.length === 0) {
      showToast('Añada al menos 1 imagen para exportar');
      return;
    }

    setIsExporting(true);
    showToast('Procesando exportación de censura...');
    
    setTimeout(() => {
      let mime = 'image/webp';
      let ext = 'webp';
      if (exportFormat === 'png') {
        mime = 'image/png';
        ext = 'png';
      } else if (exportFormat === 'jpeg') {
        mime = 'image/jpeg';
        ext = 'jpg';
      }

      canvas.toBlob(async (blob) => {
        if (blob) {
          const processedBlob = await injectCensorTextMetadata(blob, overlayText);
          const url = URL.createObjectURL(processedBlob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `Censored_Composition_${Date.now()}.${ext}`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
          showToast('¡Composición exportada exitosamente!');
        }
        setIsExporting(false);
      }, mime, exportFormat === 'png' ? 1.0 : 0.92);
    }, 400);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#090d16] w-screen h-screen overflow-hidden select-none font-sans flex flex-col">
      
      {/* ----------------------------------------------------
          1. FLOATING TOP TOOLBAR (GLASSMORPHIC HEADER)
         ---------------------------------------------------- */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900/90 border border-slate-700/80 rounded-2xl px-4 py-2 shadow-2xl backdrop-blur-xl flex items-center gap-3 max-w-6xl w-[94%] justify-between">
        
        {/* Project Info & Back Button */}
        <div className="flex items-center gap-3">
          {onBackToMenu && (
            <button
              onClick={onBackToMenu}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all border border-slate-700 shadow-sm group"
              title="Volver al menú principal / Saneador"
            >
              <ArrowLeft size={14} className="group-hover:-translate-x-0.5 transition-transform" />
              <span className="hidden sm:inline">Menú</span>
            </button>
          )}

          <div className="p-2 bg-gradient-to-tr from-violet-600 to-indigo-500 rounded-xl text-white shadow-md flex-shrink-0">
            <ShieldAlert size={18} />
          </div>
          
          <div className="hidden sm:flex flex-col">
            <span className="text-xs font-black text-slate-100">Compositor de Censura & Teasers</span>
            <span className="text-[10px] text-slate-400 font-mono">
              {slots.length}/4 Imágenes · Formato {exportFormat.toUpperCase()}
            </span>
          </div>

          {/* MODE SWITCHER BUTTON GROUP */}
          {onSwitchMode && (
            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 ml-2">
              <button
                className="px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 bg-violet-600 text-white shadow"
                title="Modo Compositor de Censura Activo"
              >
                <ShieldAlert size={13} />
                <span className="hidden md:inline">Censura</span>
              </button>
              <button
                onClick={() => onSwitchMode('manga')}
                className="px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-900"
                title="Cambiar al Modo Manga Composer"
              >
                <Wand2 size={13} className="text-cyan-400" />
                <span className="hidden md:inline">Manga</span>
              </button>
            </div>
          )}
        </div>

        {/* Center Canvas Viewport & Wheel Zoom Controls */}
        <div className="flex items-center gap-2 bg-slate-950/80 px-3 py-1.5 rounded-xl border border-slate-800">
          <button
            onClick={() => setStudioZoom(z => Math.max(15, z - 10))}
            className="text-slate-400 hover:text-slate-100 p-1"
            title="Alejar Zoom (o Rueda del Mouse)"
          >
            <ZoomOut size={15} />
          </button>
          
          <button
            onClick={() => {
              setStudioZoom(100);
              setPanOffset({ x: 0, y: 0 });
              showToast('Lienzo centrado a 100%');
            }}
            className="text-xs font-mono font-bold text-violet-400 px-1.5 py-0.5 hover:bg-slate-800 rounded transition-colors"
            title="Restablecer Zoom a 100% y Centrar Lienzo"
          >
            {Math.round(studioZoom)}%
          </button>

          <button
            onClick={() => setStudioZoom(z => Math.min(500, z + 10))}
            className="text-slate-400 hover:text-slate-100 p-1"
            title="Acercar Zoom (o Rueda del Mouse)"
          >
            <ZoomIn size={15} />
          </button>

          <div className="h-4 w-px bg-slate-800 mx-1" />

          <button
            onClick={() => {
              setPanOffset({ x: 0, y: 0 });
              showToast('Lienzo re-centrado');
            }}
            className="text-[10px] font-bold text-slate-300 hover:text-white px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 transition-colors flex items-center gap-1.5"
            title="Re-centrar Lienzo en Pantalla"
          >
            <Maximize2 size={11} />
            <span>Centrar</span>
          </button>
        </div>

        {/* Navigation / Shortcut Legends */}
        <div className="hidden lg:flex items-center gap-2 text-[10px] text-slate-400 font-mono bg-slate-950/50 px-3 py-1 rounded-xl border border-slate-800/80">
          <span className="text-amber-400 font-bold">Rueda</span>=Zoom cursor
          <span className="text-slate-600">•</span>
          <span className="text-emerald-400 font-bold">Botón central</span>=Recorrido Infinito
        </div>

        {/* Action Button */}
        <button
          onClick={handleExport}
          disabled={isExporting || slots.length === 0}
          className="flex items-center gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-lg transition-all border border-violet-400/30 disabled:opacity-40"
        >
          {isExporting ? <RefreshCw className="animate-spin" size={14} /> : <Download size={14} />}
          <span>Exportar Censurado</span>
        </button>
      </div>

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 border border-violet-500/50 text-violet-200 text-xs font-bold px-4 py-2 rounded-xl shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-2 flex items-center gap-2">
          <Sparkles size={14} className="text-violet-400 animate-pulse" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* MAIN WORKSPACE ENGINE: WORKBENCH + SIDEBARS */}
      <div className="flex-1 relative overflow-hidden flex pt-16">
        
        {/* LEFT COLLAPSIBLE SIDEBAR: SLOTS & QUEUE */}
        <div 
          className={`relative z-30 bg-slate-900/95 border-r border-slate-800 flex flex-col transition-all duration-300 ${
            leftPanelOpen ? 'w-80' : 'w-12'
          }`}
        >
          {/* Toggle expand/collapse button */}
          <button
            onClick={() => setLeftPanelOpen(!leftPanelOpen)}
            className="absolute -right-3 top-4 z-40 bg-slate-800 text-slate-300 hover:text-white p-1 rounded-full border border-slate-700 shadow-md"
            title={leftPanelOpen ? "Ocultar panel de imágenes" : "Mostrar panel de imágenes"}
          >
            {leftPanelOpen ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
          </button>

          {leftPanelOpen ? (
            <div className="p-4 flex flex-col gap-4 overflow-y-auto h-full scrollbar-thin scrollbar-thumb-slate-800">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <Layers size={15} className="text-violet-400" />
                  <span className="font-bold text-xs text-slate-200 uppercase tracking-wider">Imágenes (1 a 4)</span>
                </div>
                <span className="text-[10px] font-mono bg-slate-950 px-2 py-0.5 rounded text-slate-400">
                  {slots.length}/4
                </span>
              </div>

              {/* Upload Dropzone */}
              {slots.length < 4 ? (
                <div 
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-800 hover:border-violet-600/60 bg-slate-950/40 hover:bg-slate-950/80 transition-all p-4 rounded-xl flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer group"
                >
                  <Upload className="w-6 h-6 text-slate-500 group-hover:text-violet-400 transition-colors duration-200" />
                  <div className="text-xs font-semibold text-slate-300">Arrastra o sube imágenes</div>
                  <div className="text-[9px] text-slate-500">Quedan {4 - slots.length} espacios</div>
                  <input 
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </div>
              ) : (
                <div className="bg-slate-950 border border-slate-800 p-2.5 rounded-xl text-center text-[11px] text-violet-400 font-semibold flex items-center justify-center gap-1.5">
                  <Check size={13} /> Límite de 4 imágenes alcanzado
                </div>
              )}

              {/* Slot Cards List */}
              <div className="flex flex-col gap-3">
                {slots.map((slot, index) => (
                  <div 
                    key={slot.id}
                    onClick={() => setSelectedSlotId(slot.id)}
                    className={`bg-slate-950 p-3 rounded-xl border transition-all flex flex-col gap-2.5 cursor-pointer ${
                      selectedSlotId === slot.id ? 'border-violet-500 shadow-md shadow-violet-500/10' : 'border-slate-850 hover:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-900 pb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-slate-900 border border-slate-800 flex-shrink-0">
                          <img 
                            src={slot.previewUrl} 
                            alt="Previsualización" 
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute top-0.5 left-0.5 bg-slate-950 text-slate-200 font-bold text-[9px] w-4 h-4 rounded flex items-center justify-center border border-slate-800">
                            {index + 1}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-200 truncate">{slot.file.name}</p>
                          <p className="text-[10px] text-slate-500">{(slot.file.size / 1024).toFixed(0)} KB</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={(e) => { e.stopPropagation(); moveSlot(index, 'up'); }}
                          disabled={index === 0}
                          className="p-1 rounded bg-slate-900 border border-slate-850 text-slate-400 hover:text-slate-200 disabled:opacity-30"
                          title="Mover arriba"
                        >
                          <ArrowUp size={11} />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); moveSlot(index, 'down'); }}
                          disabled={index === slots.length - 1}
                          className="p-1 rounded bg-slate-900 border border-slate-850 text-slate-400 hover:text-slate-200 disabled:opacity-30"
                          title="Mover abajo"
                        >
                          <ArrowDown size={11} />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); removeSlot(slot.id, slot.previewUrl); }}
                          className="p-1 rounded bg-red-950/20 border border-red-900/30 text-red-400 hover:bg-red-900/30 hover:text-red-200"
                          title="Eliminar"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>

                    {/* Controls */}
                    <div className="space-y-2">
                      <div>
                        <div className="flex justify-between items-center mb-0.5">
                          <label className="text-[9px] text-slate-400 uppercase font-semibold">Opacidad</label>
                          <span className="text-[9px] font-mono text-violet-400">{Math.round(slot.opacity * 100)}%</span>
                        </div>
                        <input 
                          type="range"
                          min="0"
                          max="1"
                          step="0.05"
                          value={slot.opacity}
                          onChange={(e) => updateSlot(slot.id, { opacity: parseFloat(e.target.value) })}
                          className="w-full h-1 bg-slate-900 rounded-lg appearance-none cursor-pointer accent-violet-500"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between items-center mb-0.5">
                          <label className="text-[9px] text-slate-400 uppercase font-semibold">Difuminado</label>
                          <span className="text-[9px] font-mono text-violet-400">{slot.blur}px</span>
                        </div>
                        <input 
                          type="range"
                          min="0"
                          max="80"
                          step="1"
                          value={slot.blur}
                          onChange={(e) => updateSlot(slot.id, { blur: parseInt(e.target.value) })}
                          className="w-full h-1 bg-slate-900 rounded-lg appearance-none cursor-pointer accent-violet-500"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between items-center mb-0.5">
                          <label className="text-[9px] text-slate-400 uppercase font-semibold">Pixelado (Mosaico)</label>
                          <span className="text-[9px] font-mono text-violet-400">{slot.pixelate === 1 ? 'Sin efecto' : `${slot.pixelate}px`}</span>
                        </div>
                        <input 
                          type="range"
                          min="1"
                          max="50"
                          step="1"
                          value={slot.pixelate}
                          onChange={(e) => updateSlot(slot.id, { pixelate: parseInt(e.target.value) })}
                          className="w-full h-1 bg-slate-900 rounded-lg appearance-none cursor-pointer accent-violet-500"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Preset Macros */}
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-850 flex flex-col gap-2">
                <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Ajustes Rápidos Globales</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button 
                    onClick={() => applyParamsToAll('opacity', 1.0)}
                    className="text-[9px] bg-slate-900 hover:bg-slate-800 text-slate-200 font-semibold py-1 px-2 rounded border border-slate-800 transition-colors"
                  >
                    Opacidad 100%
                  </button>
                  <button 
                    onClick={() => applyParamsToAll('opacity', 0.5)}
                    className="text-[9px] bg-slate-900 hover:bg-slate-800 text-slate-300 font-semibold py-1 px-2 rounded border border-slate-800 transition-colors"
                  >
                    Opacidad 50%
                  </button>
                  <button 
                    onClick={() => applyParamsToAll('blur', 20)}
                    className="text-[9px] bg-slate-900 hover:bg-slate-800 text-slate-200 font-semibold py-1 px-2 rounded border border-slate-800 transition-colors"
                  >
                    Difuminado 20px
                  </button>
                  <button 
                    onClick={() => {
                      applyParamsToAll('opacity', 1.0);
                      applyParamsToAll('blur', 0);
                      applyParamsToAll('pixelate', 1);
                    }}
                    className="text-[9px] bg-red-950/40 hover:bg-red-900/60 text-red-300 font-semibold py-1 px-2 rounded border border-red-900/50 transition-colors col-span-2"
                  >
                    Sin Censura (Nitidez Total)
                  </button>
                </div>
              </div>

              {/* Layout Mode */}
              <div className="space-y-1.5 pt-2 border-t border-slate-800">
                <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Disposición del Mosaico</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['auto', 'grid', 'horizontal', 'vertical'] as const).map(m => (
                    <button
                      key={m}
                      onClick={() => setLayout(m)}
                      className={`text-[10px] font-bold py-1.5 px-2 rounded border transition-all capitalize ${
                        layout === m ? 'bg-violet-600 border-violet-500 text-white' : 'bg-slate-950 border-slate-850 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {/* Resolution selection */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Resolución del Lienzo</label>
                <select
                  value={canvasResolution}
                  onChange={(e) => setCanvasResolution(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-xl p-2 font-mono focus:outline-none focus:border-violet-500"
                >
                  <option value="fhd">FHD (1920x1080)</option>
                  <option value="qhd">2K QHD (2560x1440)</option>
                  <option value="uhd">4K UHD (3840x2160)</option>
                  <option value="square">Cuadrado (1200x1200)</option>
                  <option value="square-large">Cuadrado 2.4K (2400x2400)</option>
                  <option value="dslr">DSLR 3:2 (3600x2400)</option>
                  <option value="dslr-large">DSLR 5.4K (5400x3600)</option>
                  <option value="auto">Auto (Según 1ª imagen)</option>
                </select>
              </div>

            </div>
          ) : (
            <div className="p-2 flex flex-col items-center gap-4 pt-6">
              <Layers size={18} className="text-violet-400" />
            </div>
          )}
        </div>

        {/* CENTER INFINITE GRAPHIC WORKBENCH */}
        <div 
          ref={canvasViewportRef}
          className={`flex-1 relative overflow-hidden flex items-center justify-center bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] ${
            isMiddlePanning ? 'cursor-grabbing select-none' : activeTool === 'pan' ? 'cursor-grab' : 'cursor-default'
          }`}
        >
          {/* Infinite Canvas Container Sheet */}
          <div 
            style={{
              transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${studioZoom / 100})`,
              transformOrigin: 'center center'
            }}
            className="transition-transform duration-75 ease-out flex-shrink-0"
          >
            <div className="relative bg-slate-950 shadow-[0_0_90px_rgba(0,0,0,0.85)] border border-slate-800 rounded-none overflow-hidden max-w-none flex-shrink-0">
              <canvas 
                ref={canvasRef} 
                className="block max-w-none max-h-none shadow-2xl"
              />
            </div>
          </div>
        </div>

        {/* RIGHT COLLAPSIBLE SIDEBAR: TEXT & SHADOW CONTROLS */}
        <div 
          className={`relative z-30 bg-slate-900/95 border-l border-slate-800 flex flex-col transition-all duration-300 ${
            rightPanelOpen ? 'w-80' : 'w-12'
          }`}
        >
          {/* Toggle expand/collapse button */}
          <button
            onClick={() => setRightPanelOpen(!rightPanelOpen)}
            className="absolute -left-3 top-4 z-40 bg-slate-800 text-slate-300 hover:text-white p-1 rounded-full border border-slate-700 shadow-md"
            title={rightPanelOpen ? "Ocultar panel de texto" : "Mostrar panel de texto"}
          >
            {rightPanelOpen ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>

          {rightPanelOpen ? (
            <div className="p-4 flex flex-col gap-4 overflow-y-auto h-full scrollbar-thin scrollbar-thumb-slate-800">
              
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <Type size={15} className="text-violet-400" />
                  <span className="font-bold text-xs text-slate-200 uppercase tracking-wider">Texto & Marcas Teaser</span>
                </div>
                <button
                  onClick={() => setShowOverlayText(!showOverlayText)}
                  className={`p-1 rounded text-xs transition-colors ${
                    showOverlayText ? 'bg-violet-600 text-white' : 'bg-slate-950 text-slate-500'
                  }`}
                  title={showOverlayText ? "Desactivar texto" : "Activar texto"}
                >
                  {showOverlayText ? <Eye size={13} /> : <EyeOff size={13} />}
                </button>
              </div>

              {showOverlayText && (
                <>
                  {/* Overlay Text Textarea */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Mensaje / Enlace promocional</label>
                    <textarea
                      rows={3}
                      value={overlayText}
                      onChange={(e) => setOverlayText(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-xl p-2.5 focus:outline-none focus:border-violet-500 resize-y font-mono leading-relaxed"
                      placeholder="Ingrese el texto promocional..."
                    />
                  </div>

                  {/* Font Size & Line Height */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between items-center mb-0.5">
                        <label className="text-[9px] text-slate-400 uppercase font-semibold">Tamaño</label>
                        <span className="text-[9px] font-mono text-violet-400">{textFontSize}px</span>
                      </div>
                      <input 
                        type="range"
                        min="20"
                        max="140"
                        step="2"
                        value={textFontSize}
                        onChange={(e) => setTextFontSize(parseInt(e.target.value))}
                        className="w-full h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-violet-500"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-0.5">
                        <label className="text-[9px] text-slate-400 uppercase font-semibold">Interlineado</label>
                        <span className="text-[9px] font-mono text-violet-400">{textLineHeight}</span>
                      </div>
                      <input 
                        type="range"
                        min="1.0"
                        max="2.5"
                        step="0.1"
                        value={textLineHeight}
                        onChange={(e) => setTextLineHeight(parseFloat(e.target.value))}
                        className="w-full h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-violet-500"
                      />
                    </div>
                  </div>

                  {/* Typography Family & Case */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">Tipografía</label>
                      <select
                        value={textFontType}
                        onChange={(e) => setTextFontType(e.target.value as any)}
                        className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-xl p-2 focus:outline-none focus:border-violet-500"
                      >
                        <option value="sans">Sans-serif</option>
                        <option value="serif">Serif Elegante</option>
                        <option value="mono">JetBrains Mono</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">Caja de Texto</label>
                      <select
                        value={textCase}
                        onChange={(e) => setTextCase(e.target.value as any)}
                        className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-xl p-2 focus:outline-none focus:border-violet-500"
                      >
                        <option value="normal">Normal</option>
                        <option value="uppercase">MAYÚSCULAS</option>
                        <option value="uppercase-spaced">M A Y Ú S C U L A S</option>
                      </select>
                    </div>
                  </div>

                  {/* Text Color Picker */}
                  <div className="flex items-center justify-between bg-slate-950 p-2.5 rounded-xl border border-slate-850">
                    <span className="text-[10px] text-slate-400 font-semibold uppercase">Color del Texto</span>
                    <input 
                      type="color"
                      value={textColor}
                      onChange={(e) => setTextColor(e.target.value)}
                      className="w-7 h-7 bg-transparent cursor-pointer rounded border border-slate-700"
                    />
                  </div>

                  {/* Background Style options */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-800">
                    <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Fondo del Texto</label>
                    <select
                      value={textBgStyle}
                      onChange={(e) => setTextBgStyle(e.target.value as any)}
                      className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-xl p-2 focus:outline-none focus:border-violet-500"
                    >
                      <option value="box">Caja Compacta Redondeada</option>
                      <option value="band">Banda Horizontal Completa</option>
                      <option value="glass">Efecto Cristal Glassmorphic</option>
                      <option value="stripes">Franjas de Advertencia / Teaser</option>
                      <option value="neon">Brillo Neón Futurista</option>
                      <option value="none">Sin Fondo</option>
                    </select>

                    {textBgStyle !== 'none' && textBgStyle !== 'stripes' && textBgStyle !== 'neon' && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div className="flex items-center justify-between bg-slate-950 p-2 rounded-lg border border-slate-850">
                          <span className="text-[9px] text-slate-400 font-semibold uppercase">Color Fondo</span>
                          <input 
                            type="color"
                            value={textBgColor}
                            onChange={(e) => setTextBgColor(e.target.value)}
                            className="w-6 h-6 bg-transparent cursor-pointer rounded border border-slate-700"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between items-center mb-0.5">
                            <label className="text-[9px] text-slate-400 uppercase font-semibold">Opacidad</label>
                            <span className="text-[9px] font-mono text-violet-400">{Math.round(textBgOpacity * 100)}%</span>
                          </div>
                          <input 
                            type="range"
                            min="0"
                            max="1"
                            step="0.05"
                            value={textBgOpacity}
                            onChange={(e) => setTextBgOpacity(parseFloat(e.target.value))}
                            className="w-full h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-violet-500"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Borders Style */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Bordes Decorativos</label>
                    <select
                      value={textBorders}
                      onChange={(e) => setTextBorders(e.target.value as any)}
                      className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-xl p-2 focus:outline-none focus:border-violet-500"
                    >
                      <option value="none">Sin bordes</option>
                      <option value="top-bottom">Líneas Arriba / Abajo</option>
                      <option value="double-line">Doble Línea Fina</option>
                      <option value="corners">Esquinas de Enfoque Teaser</option>
                    </select>
                  </div>

                  {/* Shadows Style */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-800">
                    <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Sombra & Contornos de Texto</label>
                    <select
                      value={textShadowType}
                      onChange={(e) => setTextShadowType(e.target.value as any)}
                      className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-xl p-2 focus:outline-none focus:border-violet-500"
                    >
                      <option value="retro-offset">Sombra Retro Plana</option>
                      <option value="soft-glow">Resplandor Suave Cloud</option>
                      <option value="thick-outline">Contorno Cómic Grueso</option>
                      <option value="none">Sin Sombra</option>
                    </select>

                    {textShadowType !== 'none' && (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between bg-slate-950 p-2 rounded-lg border border-slate-850">
                          <span className="text-[9px] text-slate-400 font-semibold uppercase">Color Sombra</span>
                          <input 
                            type="color"
                            value={textShadowColor}
                            onChange={(e) => setTextShadowColor(e.target.value)}
                            className="w-6 h-6 bg-transparent cursor-pointer rounded border border-slate-700"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <div className="flex justify-between items-center mb-0.5">
                              <label className="text-[9px] text-slate-400 uppercase font-semibold">Difuminado</label>
                              <span className="text-[9px] font-mono text-violet-400">{textShadowBlur}px</span>
                            </div>
                            <input 
                              type="range"
                              min="0"
                              max="30"
                              step="1"
                              value={textShadowBlur}
                              onChange={(e) => setTextShadowBlur(parseInt(e.target.value))}
                              className="w-full h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-violet-500"
                            />
                          </div>

                          <div>
                            <div className="flex justify-between items-center mb-0.5">
                              <label className="text-[9px] text-slate-400 uppercase font-semibold">Desplazamiento</label>
                              <span className="text-[9px] font-mono text-violet-400">{textShadowOffset}px</span>
                            </div>
                            <input 
                              type="range"
                              min="0"
                              max="20"
                              step="1"
                              value={textShadowOffset}
                              onChange={(e) => setTextShadowOffset(parseInt(e.target.value))}
                              className="w-full h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-violet-500"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

            </div>
          ) : (
            <div className="p-2 flex flex-col items-center gap-4 pt-6">
              <Type size={18} className="text-violet-400" />
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
