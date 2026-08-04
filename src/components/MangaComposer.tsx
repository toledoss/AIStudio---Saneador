import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Upload, 
  Trash2, 
  Download, 
  Maximize2, 
  RotateCw, 
  Type, 
  Grid, 
  Sparkles, 
  Layers, 
  Sliders, 
  Check, 
  Plus, 
  Minus, 
  HelpCircle, 
  Eye, 
  ChevronRight, 
  Compass, 
  Image as ImageIcon,
  FileText,
  Copy,
  BookOpen,
  ArrowLeft,
  ArrowRight,
  FolderOpen,
  Save,
  Volume2,
  ZoomIn,
  ZoomOut,
  X,
  Move,
  Film,
  Maximize,
  Minimize,
  MousePointer,
  Hand,
  Combine,
  Wand2,
  Zap,
  Flame,
  Palette,
  Layout,
  MessageSquare,
  ShieldAlert,
  Crop,
  Focus,
  RefreshCw
} from 'lucide-react';
import { jsPDF } from 'jspdf';

// ---------- TYPES ----------
export interface MangaPanel {
  id: string;
  imageSrc: string | null;
  imageFile: File | null;
  zoom: number;       // scale factor: 0.2 to 4.0
  fitMode: 'cover' | 'contain';
  bgColor: string;   
  panX: number;       // offset X in %
  panY: number;       // offset Y in %
  rotation: number;   // degrees: -180 to 180
  flipH: boolean;
  flipV: boolean;
  fxOverlay: 'none' | 'radial-speed' | 'vertical-action' | 'gloom-shadow' | 'focus-burst';
  filter: 'original' | 'grayscale' | 'manga-ink' | 'screentone' | 'retro-sepia';
  inkThreshold: number; // 0 to 255 for B&W binarization
  label: string;
}

export interface MangaBubble {
  id: string;
  text: string;
  type: 'speech' | 'thought' | 'scream' | 'whisper' | 'box' | 'onomatopoeia';
  x: number;          // percent from left (0 - 100)
  y: number;          // percent from top (0 - 100)
  width: number;      // percent width (default ~20)
  height: number;     // percent height (default ~15)
  fontSize: number;   // px
  color: 'black' | 'red' | 'blue' | 'purple' | 'gold' | 'cyan';
  scale: number;      // scale factor
  rotation: number;  // degrees
  fontFamily: 'default' | 'anime' | 'comic' | 'mono' | 'editorial' | 'gothic';
  sfxStyle?: 'standard' | '3d-shadow' | 'dual-outline' | 'speed-slash';
  fusedWithId?: string | null; // ID of bubble it is fused with
}

export interface MangaPageData {
  id: string;
  pageNumber: number;
  selectedTemplateId: string;
  useCustomGrid: boolean;
  customPanelsCount: number;
  panels: MangaPanel[];
  bubbles: MangaBubble[];
  mangaBorderColor: 'black' | 'white' | 'transparent';
  mangaGutterSize: 'none' | 'thin' | 'medium' | 'thick';
  mangaScreentoneDensity: 'none' | 'dots-fine' | 'dots-coarse' | 'lines';
  pageAspectRatio: 'manga-a4' | 'tall-3-4' | 'square' | 'webtoon';
  fusedPanelsMode: boolean; // whether panels bleed/fuse together
}

interface MangaTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  panelsCount: number;
}

interface PanelPositionPercent {
  x: number;      // percent (0-100)
  y: number;      // percent (0-100)
  w: number;      // percent (0-100)
  h: number;      // percent (0-100)
  clipPath?: string;
}

// ---------- TEMPLATES DATA ----------
const MANGA_TEMPLATES: MangaTemplate[] = [
  {
    id: 'shonen-jump-6',
    name: 'Shonen Jump Climax (6 Viñetas)',
    description: '1 viñeta superior ancha, 2 centrales en diagonal y 3 inferiores de acción.',
    icon: '💥',
    panelsCount: 6,
  },
  {
    id: 'climax-5',
    name: 'Clímax de Batalla (5 Paneles)',
    description: '1 choque superior, 3 franjas de reacción y 1 gran panel de impacto.',
    icon: '🔥',
    panelsCount: 5,
  },
  {
    id: 'shojo-focus-4',
    name: 'Emocional Shojo (4 Paneles)',
    description: 'Gran panel vertical a la izquierda para retrato y 3 viñetas apiladas a la derecha.',
    icon: '🌸',
    panelsCount: 4,
  },
  {
    id: 'yonkoma',
    name: '4-Koma Clásico (Vertical)',
    description: '4 paneles verticales iguales, formato tradicional de tira cómica de manga.',
    icon: '📋',
    panelsCount: 4,
  },
  {
    id: 'classic-3',
    name: '3 Paneles (Típico)',
    description: '1 panel ancho arriba, 2 divididos simétricamente abajo.',
    icon: '📐',
    panelsCount: 3,
  },
  {
    id: 'grid-2x2',
    name: 'Cuadrícula 2x2 (4 Paneles)',
    description: '4 paneles rectangulares perfectamente simétricos.',
    icon: '田',
    panelsCount: 4,
  },
  {
    id: 'grid-3x2',
    name: '6 Paneles (Cuadrícula 2x3)',
    description: '6 viñetas organizadas en 2 columnas x 3 filas.',
    icon: '📑',
    panelsCount: 6,
  },
  {
    id: 'diagonal-3',
    name: 'Acción Dinámica (3 Cortes)',
    description: 'Paneles con cortes diagonales dramáticos.',
    icon: '⚡',
    panelsCount: 3,
  },
  {
    id: 'cinematic-widescreen-2',
    name: 'Cinematográfico (2 Panorámicos)',
    description: 'Dos paneles ultra-anchos ideales para paisajes o transiciones.',
    icon: '🎬',
    panelsCount: 2,
  },
  {
    id: 'splash-single',
    name: 'Página de Impacto (Splash Page)',
    description: 'Un único panel completo para portadas o ilustraciones principales.',
    icon: '🖼️',
    panelsCount: 1,
  }
];

// Helper for Layout Panel Positions
const getMangaLayoutPositions = (
  templateId: string,
  customCount: number,
  useCustom: boolean,
  gutter: number = 2,
  margin: number = 2
): PanelPositionPercent[] => {
  const positions: PanelPositionPercent[] = [];
  const renderW = 100 - margin * 2;
  const renderH = 100 - margin * 2;

  const template = MANGA_TEMPLATES.find(t => t.id === templateId);
  const count = useCustom ? customCount : (template?.panelsCount || 3);

  if (useCustom || templateId === 'yonkoma' || templateId === 'grid-2x2' || templateId === 'grid-3x2') {
    const cols = (templateId === 'yonkoma' && !useCustom) ? 1 : 2;
    const rows = Math.ceil(count / cols);
    const cellW = (renderW - (cols - 1) * gutter) / cols;
    const cellH = (renderH - (rows - 1) * gutter) / rows;

    for (let i = 0; i < count; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      positions.push({
        x: margin + col * (cellW + gutter),
        y: margin + row * (cellH + gutter),
        w: cellW,
        h: cellH
      });
    }
  } else if (templateId === 'classic-3') {
    const topH = (renderH - gutter) * 0.45;
    const botH = (renderH - gutter) * 0.55;
    const halfW = (renderW - gutter) / 2;

    positions.push({ x: margin, y: margin, w: renderW, h: topH });
    positions.push({ x: margin, y: margin + topH + gutter, w: halfW, h: botH });
    positions.push({ x: margin + halfW + gutter, y: margin + topH + gutter, w: halfW, h: botH });
  } else if (templateId === 'shonen-jump-6') {
    const topH = (renderH - gutter * 2) * 0.35;
    const midH = (renderH - gutter * 2) * 0.30;
    const botH = (renderH - gutter * 2) * 0.35;
    const halfW = (renderW - gutter) / 2;
    const thirdW = (renderW - gutter * 2) / 3;

    positions.push({ x: margin, y: margin, w: renderW, h: topH });
    positions.push({ x: margin, y: margin + topH + gutter, w: halfW, h: midH, clipPath: 'polygon(0 0, 100% 0, 85% 100%, 0 100%)' });
    positions.push({ x: margin + halfW + gutter, y: margin + topH + gutter, w: halfW, h: midH, clipPath: 'polygon(15% 0, 100% 0, 100% 100%, 0 100%)' });
    positions.push({ x: margin, y: margin + topH + midH + gutter * 2, w: thirdW, h: botH });
    positions.push({ x: margin + thirdW + gutter, y: margin + topH + midH + gutter * 2, w: thirdW, h: botH });
    positions.push({ x: margin + (thirdW + gutter) * 2, y: margin + topH + midH + gutter * 2, w: thirdW, h: botH });
  } else if (templateId === 'climax-5') {
    const topH = (renderH - gutter * 2) * 0.40;
    const midH = (renderH - gutter * 2) * 0.22;
    const botH = (renderH - gutter * 2) * 0.38;
    const thirdW = (renderW - gutter * 2) / 3;

    positions.push({ x: margin, y: margin, w: renderW, h: topH });
    positions.push({ x: margin, y: margin + topH + gutter, w: thirdW, h: midH });
    positions.push({ x: margin + thirdW + gutter, y: margin + topH + gutter, w: thirdW, h: midH });
    positions.push({ x: margin + (thirdW + gutter) * 2, y: margin + topH + gutter, w: thirdW, h: midH });
    positions.push({ x: margin, y: margin + topH + midH + gutter * 2, w: renderW, h: botH });
  } else if (templateId === 'shojo-focus-4') {
    const leftW = (renderW - gutter) * 0.42;
    const rightW = (renderW - gutter) * 0.58;
    const rowH = (renderH - gutter * 2) / 3;

    positions.push({ x: margin, y: margin, w: leftW, h: renderH });
    positions.push({ x: margin + leftW + gutter, y: margin, w: rightW, h: rowH });
    positions.push({ x: margin + leftW + gutter, y: margin + rowH + gutter, w: rightW, h: rowH });
    positions.push({ x: margin + leftW + gutter, y: margin + (rowH + gutter) * 2, w: rightW, h: rowH });
  } else if (templateId === 'diagonal-3') {
    const rowH = (renderH - gutter * 2) / 3;
    positions.push({ x: margin, y: margin, w: renderW, h: rowH, clipPath: 'polygon(0 0, 100% 0, 100% 80%, 0 100%)' });
    positions.push({ x: margin, y: margin + rowH + gutter, w: renderW, h: rowH, clipPath: 'polygon(0 20%, 100% 0, 100% 80%, 0 100%)' });
    positions.push({ x: margin, y: margin + (rowH + gutter) * 2, w: renderW, h: rowH, clipPath: 'polygon(0 20%, 100% 0, 100% 100%, 0 100%)' });
  } else if (templateId === 'cinematic-widescreen-2') {
    const rowH = (renderH - gutter) / 2;
    positions.push({ x: margin, y: margin, w: renderW, h: rowH });
    positions.push({ x: margin, y: margin + rowH + gutter, w: renderW, h: rowH });
  } else if (templateId === 'splash-single') {
    positions.push({ x: margin, y: margin, w: renderW, h: renderH });
  } else {
    // Fallback default
    const rowH = (renderH - gutter * (count - 1)) / count;
    for (let i = 0; i < count; i++) {
      positions.push({ x: margin, y: margin + i * (rowH + gutter), w: renderW, h: rowH });
    }
  }

  return positions;
};

// Japanese Sound Effects Presets
const MANGA_SFX_PRESETS = [
  { text: 'ゴゴゴ...', name: 'GOGOGO (Amenaza)', color: 'purple', style: '3d-shadow' },
  { text: 'ドドド...', name: 'DODODO (Impacto)', color: 'black', style: 'dual-outline' },
  { text: 'バーン!', name: 'BANG! (Explosión)', color: 'red', style: 'speed-slash' },
  { text: 'ズキュゥゥン!', name: 'ZUKYUUN (Choque)', color: 'gold', style: '3d-shadow' },
  { text: 'DON!', name: 'DON! (Revelación)', color: 'red', style: 'dual-outline' },
  { text: 'KABOOM!', name: 'KABOOM! (Bomba)', color: 'red', style: 'speed-slash' },
  { text: 'WHOOSH!', name: 'WHOOSH! (Corte)', color: 'blue', style: 'standard' },
  { text: 'ZAP!', name: 'ZAP! (Rayo)', color: 'gold', style: '3d-shadow' },
  { text: 'CLICK!', name: 'CLICK! (Gatillo)', color: 'black', style: 'standard' }
];

export default function MangaComposer({ 
  files = [], 
  onBackToMenu,
  onSwitchMode
}: { 
  files?: any[]; 
  onBackToMenu?: () => void;
  onSwitchMode?: (mode: 'censor' | 'manga') => void;
}) {
  // Story Metadata
  const [seriesTitle, setSeriesTitle] = useState('InkGuard Studio');
  const [chapterTitle, setChapterTitle] = useState('Capítulo 1: Fusión Creativa');
  const [authorName, setAuthorName] = useState('Mangaka Pro');

  // Refs for Canvas Viewport & Clipboard State
  const canvasViewportRef = useRef<HTMLDivElement | null>(null);
  const clipboardRef = useRef<{ type: 'bubble' | 'panel'; data: any } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(prev => prev === msg ? null : prev), 2200);
  }, []);

  // Pages State
  const [pages, setPages] = useState<MangaPageData[]>([
    {
      id: 'page-1',
      pageNumber: 1,
      selectedTemplateId: 'shonen-jump-6',
      useCustomGrid: false,
      customPanelsCount: 6,
      panels: Array.from({ length: 6 }, (_, i) => ({
        id: `p1-panel-${i + 1}`,
        imageSrc: null,
        imageFile: null,
        zoom: 1.0,
        fitMode: 'cover',
        bgColor: '#111827',
        panX: 0,
        panY: 0,
        rotation: 0,
        flipH: false,
        flipV: false,
        fxOverlay: 'none',
        filter: 'original',
        inkThreshold: 128,
        label: `Viñeta ${i + 1}`
      })),
      bubbles: [],
      mangaBorderColor: 'black',
      mangaGutterSize: 'medium',
      mangaScreentoneDensity: 'none',
      pageAspectRatio: 'manga-a4',
      fusedPanelsMode: false
    }
  ]);

  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const activePage = pages[activePageIndex] || pages[0];

  // Active Selected Element
  const [activePanelId, setActivePanelId] = useState<string | null>(activePage?.panels[0]?.id || null);
  const [activeBubbleId, setActiveBubbleId] = useState<string | null>(null);

  // Floating UI & Viewport State
  const [activeTool, setActiveTool] = useState<'select' | 'bubble' | 'sfx' | 'panel' | 'pan'>('select');
  const [activeDrawer, setActiveDrawer] = useState<'templates' | 'bubbles' | 'sfx' | 'filters' | 'filmstrip' | null>(null);
  const [studioZoom, setStudioZoom] = useState(100); // 40% to 200%
  const [showGuides, setShowGuides] = useState(true);
  const [autoFusionEnabled, setAutoFusionEnabled] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  // Dragging & Corner Scale Handle Tracking
  const studioSheetRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<{
    type: 'move-bubble' | 'scale-corner-bubble' | 'scale-corner-panel' | 'rotate-bubble' | null;
    targetId: string | null;
    handleCorner?: 'tl' | 'tr' | 'bl' | 'br';
    startX: number;
    startY: number;
    initialScale?: number;
    initialZoom?: number;
    initialWidth?: number;
    initialHeight?: number;
  }>({ type: null, targetId: null, startX: 0, startY: 0 });

  // Bubble Creation State
  const [newBubbleText, setNewBubbleText] = useState('');
  const [newBubbleType, setNewBubbleType] = useState<MangaBubble['type']>('speech');
  const [newBubbleColor, setNewBubbleColor] = useState<MangaBubble['color']>('black');

  // Handle template change
  const updateActivePageTemplate = (templateId: string, useCustom: boolean = false, customCount: number = 4) => {
    const temp = MANGA_TEMPLATES.find(t => t.id === templateId);
    const count = useCustom ? customCount : (temp?.panelsCount || 3);

    setPages(prev => prev.map((pg, idx) => {
      if (idx === activePageIndex) {
        const newPanels: MangaPanel[] = Array.from({ length: count }, (_, i) => {
          const existing = pg.panels[i];
          return existing || {
            id: `p${pg.pageNumber}-panel-${i + 1}`,
            imageSrc: null,
            imageFile: null,
            zoom: 1.0,
            fitMode: 'cover',
            bgColor: '#111827',
            panX: 0,
            panY: 0,
            rotation: 0,
            flipH: false,
            flipV: false,
            fxOverlay: 'none',
            filter: 'original',
            inkThreshold: 128,
            label: `Viñeta ${i + 1}`
          };
        });

        return {
          ...pg,
          selectedTemplateId: templateId,
          useCustomGrid: useCustom,
          customPanelsCount: customCount,
          panels: newPanels
        };
      }
      return pg;
    }));

    setActivePanelId(`p${activePage.pageNumber}-panel-1`);
  };

  // Page Functions
  const addNewPage = () => {
    const newPageNum = pages.length + 1;
    const newPage: MangaPageData = {
      id: `page-${Date.now()}`,
      pageNumber: newPageNum,
      selectedTemplateId: 'classic-3',
      useCustomGrid: false,
      customPanelsCount: 3,
      panels: Array.from({ length: 3 }, (_, i) => ({
        id: `p${newPageNum}-panel-${i + 1}`,
        imageSrc: null,
        imageFile: null,
        zoom: 1.0,
        fitMode: 'cover',
        bgColor: '#111827',
        panX: 0,
        panY: 0,
        rotation: 0,
        flipH: false,
        flipV: false,
        fxOverlay: 'none',
        filter: 'original',
        inkThreshold: 128,
        label: `Viñeta ${i + 1}`
      })),
      bubbles: [],
      mangaBorderColor: 'black',
      mangaGutterSize: 'medium',
      mangaScreentoneDensity: 'none',
      pageAspectRatio: 'manga-a4',
      fusedPanelsMode: false
    };

    setPages(prev => [...prev, newPage]);
    setActivePageIndex(pages.length);
  };

  const duplicatePage = (index: number) => {
    const source = pages[index];
    if (!source) return;

    const dupPageNum = pages.length + 1;
    const duplicated: MangaPageData = {
      ...source,
      id: `page-${Date.now()}`,
      pageNumber: dupPageNum,
      panels: source.panels.map((p, i) => ({
        ...p,
        id: `p${dupPageNum}-panel-${i + 1}`
      })),
      bubbles: source.bubbles.map(b => ({
        ...b,
        id: `b-${Math.random().toString(36).substring(2, 8)}`
      }))
    };

    setPages(prev => [...prev.slice(0, index + 1), duplicated, ...prev.slice(index + 1)]);
    setActivePageIndex(index + 1);
  };

  const deletePage = (index: number) => {
    if (pages.length <= 1) {
      alert("Debe haber al menos una página.");
      return;
    }
    const updated = pages.filter((_, i) => i !== index).map((p, i) => ({ ...p, pageNumber: i + 1 }));
    setPages(updated);
    setActivePageIndex(Math.max(0, index - 1));
  };

  // Update active panel properties
  const updateActivePanel = (updates: Partial<MangaPanel>) => {
    if (!activePanelId) return;
    setPages(prev => prev.map((pg, idx) => {
      if (idx === activePageIndex) {
        return {
          ...pg,
          panels: pg.panels.map(p => p.id === activePanelId ? { ...p, ...updates } : p)
        };
      }
      return pg;
    }));
  };

  // Panel Image Upload
  const handlePanelImageUpload = (panelId: string, file: File) => {
    const previewUrl = URL.createObjectURL(file);
    setPages(prev => prev.map((pg, idx) => {
      if (idx === activePageIndex) {
        return {
          ...pg,
          panels: pg.panels.map(p => {
            if (p.id === panelId) {
              if (p.imageSrc) URL.revokeObjectURL(p.imageSrc);
              return {
                ...p,
                imageSrc: previewUrl,
                imageFile: file,
                zoom: 1.0,
                panX: 0,
                panY: 0,
                rotation: 0
              };
            }
            return p;
          })
        };
      }
      return pg;
    }));
    setActivePanelId(panelId);
  };

  const removePanelImage = (panelId: string) => {
    setPages(prev => prev.map((pg, idx) => {
      if (idx === activePageIndex) {
        return {
          ...pg,
          panels: pg.panels.map(p => {
            if (p.id === panelId) {
              if (p.imageSrc) URL.revokeObjectURL(p.imageSrc);
              return { ...p, imageSrc: null, imageFile: null };
            }
            return p;
          })
        };
      }
      return pg;
    }));
  };

  // Bubble Functions & Auto Fusion Check
  const checkAndApplyBubbleFusion = useCallback((targetBubbleId: string, allBubbles: MangaBubble[]) => {
    if (!autoFusionEnabled) return allBubbles;
    const target = allBubbles.find(b => b.id === targetBubbleId);
    if (!target) return allBubbles;

    // Check proximity to other speech bubbles
    let fusedId: string | null = null;
    for (const other of allBubbles) {
      if (other.id === target.id) continue;
      const dx = target.x - other.x;
      const dy = target.y - other.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // If within 14% distance, trigger smart dialogue fusion!
      if (dist < 14) {
        fusedId = other.id;
        break;
      }
    }

    return allBubbles.map(b => b.id === targetBubbleId ? { ...b, fusedWithId: fusedId } : b);
  }, [autoFusionEnabled]);

  const addBubble = () => {
    if (!newBubbleText.trim()) return;
    const newB: MangaBubble = {
      id: `b-${Math.random().toString(36).substring(2, 9)}`,
      text: newBubbleText,
      type: newBubbleType,
      x: 35 + Math.random() * 30,
      y: 35 + Math.random() * 30,
      width: 25,
      height: 15,
      fontSize: newBubbleType === 'onomatopoeia' ? 34 : 20,
      color: newBubbleColor,
      scale: 1.0,
      rotation: 0,
      fontFamily: 'anime',
      sfxStyle: newBubbleType === 'onomatopoeia' ? '3d-shadow' : 'standard'
    };

    setPages(prev => prev.map((pg, idx) => {
      if (idx === activePageIndex) {
        const updated = [...pg.bubbles, newB];
        return { ...pg, bubbles: checkAndApplyBubbleFusion(newB.id, updated) };
      }
      return pg;
    }));

    setActiveBubbleId(newB.id);
    setNewBubbleText('');
  };

  const addPresetSFX = (preset: typeof MANGA_SFX_PRESETS[0]) => {
    const newB: MangaBubble = {
      id: `sfx-${Math.random().toString(36).substring(2, 9)}`,
      text: preset.text,
      type: 'onomatopoeia',
      x: 35 + Math.random() * 30,
      y: 35 + Math.random() * 30,
      width: 32,
      height: 22,
      fontSize: 38,
      color: preset.color as any,
      scale: 1.2,
      rotation: -10 + Math.round(Math.random() * 20),
      fontFamily: 'anime',
      sfxStyle: preset.style as any
    };

    setPages(prev => prev.map((pg, idx) => {
      if (idx === activePageIndex) {
        return { ...pg, bubbles: [...pg.bubbles, newB] };
      }
      return pg;
    }));

    setActiveBubbleId(newB.id);
  };

  const updateActiveBubble = (updates: Partial<MangaBubble>) => {
    if (!activeBubbleId) return;
    setPages(prev => prev.map((pg, idx) => {
      if (idx === activePageIndex) {
        const updatedBubbles = pg.bubbles.map(b => b.id === activeBubbleId ? { ...b, ...updates } : b);
        return {
          ...pg,
          bubbles: checkAndApplyBubbleFusion(activeBubbleId, updatedBubbles)
        };
      }
      return pg;
    }));
  };

  const deleteBubble = (bubbleId: string) => {
    setPages(prev => prev.map((pg, idx) => {
      if (idx === activePageIndex) {
        return { ...pg, bubbles: pg.bubbles.filter(b => b.id !== bubbleId) };
      }
      return pg;
    }));
    if (activeBubbleId === bubbleId) setActiveBubbleId(null);
  };

  // INFINITE CANVAS PAN OFFSET & ZOOM TOWARDS CURSOR
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isMiddlePanning, setIsMiddlePanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; initialPanX: number; initialPanY: number } | null>(null);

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
      if (!panStartRef.current) return;
      e.preventDefault();
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      setPanOffset({
        x: panStartRef.current.initialPanX + dx,
        y: panStartRef.current.initialPanY + dy
      });
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (panStartRef.current) {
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
  }, [activeTool, panOffset]);

  // KEYBOARD SHORTCUTS EFFECT (Delete/Supr, Ctrl+C, Ctrl+V, Ctrl+X)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea' || (document.activeElement as HTMLElement)?.isContentEditable) {
        return;
      }

      const isCtrl = e.ctrlKey || e.metaKey;

      // Delete / Backspace / Supr
      if (e.key === 'Delete' || e.key === 'Backspace' || e.key === 'Supr') {
        if (activeBubbleId) {
          deleteBubble(activeBubbleId);
          showToast('Elemento eliminado (Supr)');
          e.preventDefault();
        } else if (activePanelId) {
          const curPanel = activePage?.panels.find(p => p.id === activePanelId);
          if (curPanel?.imageSrc) {
            removePanelImage(activePanelId);
            showToast('Imagen de viñeta eliminada (Supr)');
            e.preventDefault();
          }
        }
      }

      const activeBubble = activePage?.bubbles.find(b => b.id === activeBubbleId);
      const activePanel = activePage?.panels.find(p => p.id === activePanelId);

      // Copy (Ctrl+C / Cmd+C)
      if (isCtrl && (e.key === 'c' || e.key === 'C')) {
        if (activeBubble) {
          clipboardRef.current = { type: 'bubble', data: { ...activeBubble } };
          showToast('Diálogo copiado al portapapeles (Ctrl+C)');
          e.preventDefault();
        } else if (activePanel?.imageSrc) {
          clipboardRef.current = { type: 'panel', data: { ...activePanel } };
          showToast('Imagen de viñeta copiada (Ctrl+C)');
          e.preventDefault();
        }
      }

      // Cut (Ctrl+X / Cmd+X)
      if (isCtrl && (e.key === 'x' || e.key === 'X')) {
        if (activeBubble) {
          clipboardRef.current = { type: 'bubble', data: { ...activeBubble } };
          deleteBubble(activeBubble.id);
          showToast('Diálogo cortado (Ctrl+X)');
          e.preventDefault();
        } else if (activePanel?.imageSrc) {
          clipboardRef.current = { type: 'panel', data: { ...activePanel } };
          removePanelImage(activePanel.id);
          showToast('Imagen de viñeta cortada (Ctrl+X)');
          e.preventDefault();
        }
      }

      // Paste (Ctrl+V / Cmd+V)
      if (isCtrl && (e.key === 'v' || e.key === 'V')) {
        if (clipboardRef.current?.type === 'bubble') {
          const source = clipboardRef.current.data;
          const newId = `b-${Math.random().toString(36).substring(2, 9)}`;
          const pastedBubble: MangaBubble = {
            ...source,
            id: newId,
            x: Math.min(90, source.x + 4),
            y: Math.min(90, source.y + 4)
          };

          setPages(prev => prev.map((pg, idx) => {
            if (idx === activePageIndex) {
              const updated = [...pg.bubbles, pastedBubble];
              return { ...pg, bubbles: checkAndApplyBubbleFusion(newId, updated) };
            }
            return pg;
          }));

          setActiveBubbleId(newId);
          showToast('Diálogo pegado en el lienzo (Ctrl+V)');
          e.preventDefault();
        } else if (clipboardRef.current?.type === 'panel' && activePanelId) {
          const sourcePanel = clipboardRef.current.data;
          if (sourcePanel.imageSrc) {
            updateActivePanel({
              imageSrc: sourcePanel.imageSrc,
              imageFile: sourcePanel.imageFile,
              zoom: sourcePanel.zoom,
              filter: sourcePanel.filter
            });
            showToast('Imagen de viñeta pegada (Ctrl+V)');
            e.preventDefault();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeBubbleId, activePanelId, activePage, activePageIndex, checkAndApplyBubbleFusion, showToast]);

  // Canvas Mouse Event Handlers for Dragging & Interactive Corner Scaling
  const handleSheetMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    // Handled inside target components or handles
  };

  const handleGlobalMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragState.type || !studioSheetRef.current) return;
    const rect = studioSheetRef.current.getBoundingClientRect();

    const currentXPercent = ((e.clientX - rect.left) / rect.width) * 100;
    const currentYPercent = ((e.clientY - rect.top) / rect.height) * 100;

    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;

    if (dragState.type === 'move-bubble' && dragState.targetId) {
      const clampedX = Math.max(5, Math.min(95, currentXPercent));
      const clampedY = Math.max(5, Math.min(95, currentYPercent));

      setPages(prev => prev.map((pg, idx) => {
        if (idx === activePageIndex) {
          const updatedBubbles = pg.bubbles.map(b => b.id === dragState.targetId ? { ...b, x: clampedX, y: clampedY } : b);
          return {
            ...pg,
            bubbles: checkAndApplyBubbleFusion(dragState.targetId!, updatedBubbles)
          };
        }
        return pg;
      }));
    } else if (dragState.type === 'scale-corner-bubble' && dragState.targetId) {
      // Scale bubble dynamically via corner handle pull
      const scaleDelta = (dx + dy) / 120;
      const newScale = Math.max(0.4, Math.min(3.5, (dragState.initialScale || 1.0) + scaleDelta));

      setPages(prev => prev.map((pg, idx) => {
        if (idx === activePageIndex) {
          return {
            ...pg,
            bubbles: pg.bubbles.map(b => b.id === dragState.targetId ? { ...b, scale: newScale } : b)
          };
        }
        return pg;
      }));
    } else if (dragState.type === 'scale-corner-panel' && dragState.targetId) {
      // Scale panel image zoom dynamically via corner handle
      const zoomDelta = (dx + dy) / 150;
      const newZoom = Math.max(0.2, Math.min(4.0, (dragState.initialZoom || 1.0) + zoomDelta));

      setPages(prev => prev.map((pg, idx) => {
        if (idx === activePageIndex) {
          return {
            ...pg,
            panels: pg.panels.map(p => p.id === dragState.targetId ? { ...p, zoom: newZoom } : p)
          };
        }
        return pg;
      }));
    }
  };

  const handleGlobalMouseUp = () => {
    if (dragState.type) {
      setDragState({ type: null, targetId: null, startX: 0, startY: 0 });
    }
  };

  // High-Resolution HTML5 Canvas Renderer
  const renderPageToCanvas = async (pageData: MangaPageData, exportWidth = 2400): Promise<string> => {
    const exportHeight = Math.round(exportWidth * 1.414);
    const canvas = document.createElement('canvas');
    canvas.width = exportWidth;
    canvas.height = exportHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error("Could not initialize 2D context");

    // Fill background
    ctx.fillStyle = pageData.mangaBorderColor === 'white' ? '#ffffff' : pageData.mangaBorderColor === 'transparent' ? '#111827' : '#000000';
    ctx.fillRect(0, 0, exportWidth, exportHeight);

    const gutterPercent = pageData.fusedPanelsMode ? 0 : pageData.mangaGutterSize === 'none' ? 0 : pageData.mangaGutterSize === 'thin' ? 1.0 : pageData.mangaGutterSize === 'thick' ? 3.2 : 2.0;
    const positions = getMangaLayoutPositions(
      pageData.selectedTemplateId,
      pageData.customPanelsCount,
      pageData.useCustomGrid,
      gutterPercent,
      pageData.fusedPanelsMode ? 0 : 2
    );

    // Draw Panels
    for (let i = 0; i < pageData.panels.length; i++) {
      const panel = pageData.panels[i];
      const posPercent = positions[i];
      if (!posPercent) continue;

      const pos = {
        x: (posPercent.x / 100) * exportWidth,
        y: (posPercent.y / 100) * exportHeight,
        w: (posPercent.w / 100) * exportWidth,
        h: (posPercent.h / 100) * exportHeight,
        clipPath: posPercent.clipPath
      };

      ctx.save();
      ctx.beginPath();
      ctx.rect(pos.x, pos.y, pos.w, pos.h);
      ctx.clip();

      ctx.fillStyle = panel.bgColor || '#111827';
      ctx.fillRect(pos.x, pos.y, pos.w, pos.h);

      if (panel.imageSrc) {
        try {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = panel.imageSrc;
          await new Promise((res, rej) => {
            img.onload = res;
            img.onerror = rej;
          });

          ctx.save();
          ctx.translate(pos.x + pos.w / 2, pos.y + pos.h / 2);

          const flipH = panel.flipH ? -1 : 1;
          const flipV = panel.flipV ? -1 : 1;
          ctx.scale(flipH, flipV);

          if (panel.rotation) {
            ctx.rotate((panel.rotation * Math.PI) / 180);
          }

          let drawW = pos.w;
          let drawH = pos.h;
          const imgRatio = img.width / img.height;
          const boxRatio = pos.w / pos.h;

          if (panel.fitMode === 'contain') {
            if (imgRatio > boxRatio) {
              drawW = pos.w;
              drawH = pos.w / imgRatio;
            } else {
              drawH = pos.h;
              drawW = pos.h * imgRatio;
            }
          } else {
            if (imgRatio > boxRatio) {
              drawH = pos.h;
              drawW = pos.h * imgRatio;
            } else {
              drawW = pos.w;
              drawH = pos.w / imgRatio;
            }
          }

          drawW *= panel.zoom;
          drawH *= panel.zoom;

          const panOffsetX = (panel.panX / 100) * pos.w;
          const panOffsetY = (panel.panY / 100) * pos.h;

          // Filters
          if (panel.filter !== 'original') {
            const filterCanvas = document.createElement('canvas');
            filterCanvas.width = drawW;
            filterCanvas.height = drawH;
            const fCtx = filterCanvas.getContext('2d')!;
            fCtx.drawImage(img, 0, 0, drawW, drawH);

            const imgData = fCtx.getImageData(0, 0, drawW, drawH);
            const data = imgData.data;

            for (let p = 0; p < data.length; p += 4) {
              const r = data[p];
              const g = data[p + 1];
              const b = data[p + 2];
              let gray = 0.299 * r + 0.587 * g + 0.114 * b;

              if (panel.filter === 'grayscale') {
                data[p] = gray;
                data[p + 1] = gray;
                data[p + 2] = gray;
              } else if (panel.filter === 'manga-ink') {
                const threshold = panel.inkThreshold ?? 128;
                const bw = gray > threshold ? 255 : 0;
                data[p] = bw;
                data[p + 1] = bw;
                data[p + 2] = bw;
              } else if (panel.filter === 'retro-sepia') {
                data[p] = Math.min(255, gray * 1.05);
                data[p + 1] = Math.min(255, gray * 0.9);
                data[p + 2] = Math.min(255, gray * 0.7);
              }
            }

            fCtx.putImageData(imgData, 0, 0);
            ctx.drawImage(filterCanvas, -drawW / 2 + panOffsetX, -drawH / 2 + panOffsetY, drawW, drawH);
          } else {
            ctx.drawImage(img, -drawW / 2 + panOffsetX, -drawH / 2 + panOffsetY, drawW, drawH);
          }

          ctx.restore();

        } catch (err) {
          console.error("Error rendering image:", err);
        }
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(pos.x, pos.y, pos.w, pos.h);
        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(panel.label, pos.x + pos.w / 2, pos.y + pos.h / 2);
      }

      ctx.restore();

      if (!pageData.fusedPanelsMode) {
        ctx.save();
        ctx.strokeStyle = pageData.mangaBorderColor === 'white' ? '#000000' : '#ffffff';
        ctx.lineWidth = 6;
        ctx.strokeRect(pos.x, pos.y, pos.w, pos.h);
        ctx.restore();
      }
    }

    // Draw Bubbles & SFX
    for (const bubble of pageData.bubbles) {
      ctx.save();
      const bX = (bubble.x / 100) * exportWidth;
      const bY = (bubble.y / 100) * exportHeight;
      const bSize = bubble.fontSize * (exportWidth / 600) * bubble.scale;

      ctx.translate(bX, bY);
      if (bubble.rotation) {
        ctx.rotate((bubble.rotation * Math.PI) / 180);
      }

      // Render Fusion Connection Beam if fused
      if (bubble.fusedWithId) {
        const other = pageData.bubbles.find(o => o.id === bubble.fusedWithId);
        if (other) {
          const oX = (other.x / 100) * exportWidth - bX;
          const oY = (other.y / 100) * exportHeight - bY;
          ctx.save();
          ctx.strokeStyle = '#06b6d4';
          ctx.lineWidth = 10;
          ctx.setLineDash([12, 8]);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(oX, oY);
          ctx.stroke();
          ctx.restore();
        }
      }

      if (bubble.type === 'onomatopoeia') {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `900 ${bSize}px Impact, Arial Black, sans-serif`;

        let mainColor = '#000000';
        if (bubble.color === 'red') mainColor = '#ef4444';
        if (bubble.color === 'blue') mainColor = '#3b82f6';
        if (bubble.color === 'purple') mainColor = '#a855f7';
        if (bubble.color === 'gold') mainColor = '#eab308';
        if (bubble.color === 'cyan') mainColor = '#06b6d4';

        ctx.lineWidth = bSize * 0.22;
        ctx.strokeStyle = '#000000';
        ctx.strokeText(bubble.text, 0, 0);

        ctx.lineWidth = bSize * 0.12;
        ctx.strokeStyle = '#ffffff';
        ctx.strokeText(bubble.text, 0, 0);

        ctx.fillStyle = mainColor;
        ctx.fillText(bubble.text, 0, 0);
      } else {
        const textWidth = Math.max(140, bubble.text.length * (bSize * 0.5));
        const paddingX = bSize * 0.8;
        const paddingY = bSize * 0.5;
        const radiusX = textWidth / 2 + paddingX;
        const radiusY = bSize + paddingY;

        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = bubble.color === 'red' ? '#ef4444' : bubble.color === 'cyan' ? '#06b6d4' : '#000000';
        ctx.lineWidth = 5;

        ctx.beginPath();
        if (bubble.type === 'scream') {
          const points = 16;
          for (let p = 0; p < points * 2; p++) {
            const angle = (p * Math.PI) / points;
            const rX = p % 2 === 0 ? radiusX * 1.25 : radiusX * 0.8;
            const rY = p % 2 === 0 ? radiusY * 1.25 : radiusY * 0.8;
            const px = Math.cos(angle) * rX;
            const py = Math.sin(angle) * rY;
            if (p === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        } else if (bubble.type === 'box') {
          ctx.rect(-radiusX, -radiusY, radiusX * 2, radiusY * 2);
        } else {
          ctx.ellipse(0, 0, radiusX, radiusY, 0, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#000000';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `bold ${bSize * 0.7}px Arial, sans-serif`;
        ctx.fillText(bubble.text, 0, 0);
      }

      ctx.restore();
    }

    return canvas.toDataURL('image/png');
  };

  // Export PDF Chapter
  const handleExportChapterPDF = async () => {
    setIsExporting(true);
    try {
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      for (let i = 0; i < pages.length; i++) {
        if (i > 0) pdf.addPage();
        const pageDataUrl = await renderPageToCanvas(pages[i], 1800);
        pdf.addImage(pageDataUrl, 'PNG', 0, 0, 210, 297);
      }
      pdf.save(`${seriesTitle.replace(/\s+/g, '_')}_Chapter_${chapterTitle.replace(/\s+/g, '_')}.pdf`);
    } catch (err) {
      alert("Error al compilar el capítulo a PDF.");
    } finally {
      setIsExporting(false);
    }
  };

  const activePanel = activePage?.panels.find(p => p.id === activePanelId);
  const activeBubble = activePage?.bubbles.find(b => b.id === activeBubbleId);

  const panelPositions = getMangaLayoutPositions(
    activePage.selectedTemplateId,
    activePage.customPanelsCount,
    activePage.useCustomGrid,
    activePage.fusedPanelsMode ? 0 : activePage.mangaGutterSize === 'none' ? 0 : activePage.mangaGutterSize === 'thin' ? 1.0 : activePage.mangaGutterSize === 'thick' ? 3.2 : 2.0,
    activePage.fusedPanelsMode ? 0 : 2
  );

  return (
    <div 
      className="fixed inset-0 z-50 bg-[#090d16] w-screen h-screen overflow-hidden select-none font-sans flex flex-col"
      onMouseMove={handleGlobalMouseMove}
      onMouseUp={handleGlobalMouseUp}
    >
      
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

          <div className="p-2 bg-gradient-to-tr from-violet-600 to-cyan-500 rounded-xl text-white shadow-md flex-shrink-0">
            <Wand2 size={18} />
          </div>
          
          <div className="hidden sm:flex flex-col">
            <input
              type="text"
              value={seriesTitle}
              onChange={(e) => setSeriesTitle(e.target.value)}
              className="bg-transparent text-xs font-black text-slate-100 focus:outline-none focus:border-b border-violet-500"
              placeholder="Título de la Serie..."
            />
            <span className="text-[10px] text-slate-400 font-mono">
              Página {activePageIndex + 1} de {pages.length} · {activePage.panels.length} Viñetas
            </span>
          </div>

          {/* MODE SWITCHER BUTTON GROUP */}
          {onSwitchMode && (
            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 ml-2">
              <button
                onClick={() => onSwitchMode('censor')}
                className="px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-900"
                title="Cambiar al Modo Compositor de Censura"
              >
                <ShieldAlert size={13} className="text-violet-400" />
                <span className="hidden md:inline">Censura</span>
              </button>
              <button
                className="px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 bg-violet-600 text-white shadow"
                title="Modo Manga Composer Activo"
              >
                <Wand2 size={13} />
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

        {/* Keyboard Shortcut Legend Chip */}
        <div className="hidden lg:flex items-center gap-1.5 text-[10px] font-mono text-slate-400 bg-slate-950/80 px-3 py-1.5 rounded-xl border border-slate-800">
          <span className="text-cyan-400 font-bold">Supr</span>=Eliminar
          <span className="text-slate-600">•</span>
          <span className="text-violet-400 font-bold">Ctrl+C/V/X</span>
          <span className="text-slate-600">•</span>
          <span className="text-amber-400 font-bold">Rueda</span>=Zoom al cursor
          <span className="text-slate-600">•</span>
          <span className="text-emerald-400 font-bold">Botón central</span>=Recorrido Infinito
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setAutoFusionEnabled(f => !f)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
              autoFusionEnabled
                ? 'bg-cyan-950/80 border-cyan-500 text-cyan-300 shadow-md shadow-cyan-950/40'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
            title="Auto-fusión de bocadillos y textos cercanos"
          >
            <Combine size={14} />
            <span className="hidden md:inline">Auto-Fusión</span>
          </button>

          <button
            onClick={handleExportChapterPDF}
            disabled={isExporting}
            className="px-4 py-1.5 bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-500 hover:brightness-110 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-violet-950/50 flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download size={14} />
            <span>Exportar PDF</span>
          </button>
        </div>
      </div>

      {/* ----------------------------------------------------
          2. FLOATING LEFT GRAPHIC TOOL DOCK
         ---------------------------------------------------- */}
      <div className="absolute top-24 left-6 z-40 flex flex-col gap-2.5 bg-slate-900/90 border border-slate-700/80 rounded-2xl p-2 shadow-2xl backdrop-blur-xl">
        <button
          onClick={() => { setActiveTool('select'); setActiveDrawer(null); }}
          className={`p-3 rounded-xl transition-all ${
            activeTool === 'select' && !activeDrawer
              ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/40'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
          title="Herramienta Seleccionar / Transformar"
        >
          <MousePointer size={18} />
        </button>

        <button
          onClick={() => setActiveDrawer(activeDrawer === 'templates' ? null : 'templates')}
          className={`p-3 rounded-xl transition-all ${
            activeDrawer === 'templates'
              ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/40'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
          title="Plantillas de Viñetas"
        >
          <Layout size={18} />
        </button>

        <button
          onClick={() => setActiveDrawer(activeDrawer === 'bubbles' ? null : 'bubbles')}
          className={`p-3 rounded-xl transition-all ${
            activeDrawer === 'bubbles'
              ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/40'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
          title="Añadir Diálogo / Bocadillo"
        >
          <MessageSquare size={18} />
        </button>

        <button
          onClick={() => setActiveDrawer(activeDrawer === 'sfx' ? null : 'sfx')}
          className={`p-3 rounded-xl transition-all ${
            activeDrawer === 'sfx'
              ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/40'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
          title="Efectos de Sonido Manga (SFX)"
        >
          <Zap size={18} />
        </button>

        <button
          onClick={() => setActiveDrawer(activeDrawer === 'filters' ? null : 'filters')}
          className={`p-3 rounded-xl transition-all ${
            activeDrawer === 'filters'
              ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/40'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
          title="Filtros & Screentones"
        >
          <Palette size={18} />
        </button>

        <button
          onClick={() => setActiveDrawer(activeDrawer === 'filmstrip' ? null : 'filmstrip')}
          className={`p-3 rounded-xl transition-all ${
            activeDrawer === 'filmstrip'
              ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/40'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
          title="Tira de Páginas / Storyboard"
        >
          <Film size={18} />
        </button>
      </div>

      {/* ----------------------------------------------------
          3. FLOATING FLYOUT DRAWERS
         ---------------------------------------------------- */}
      {activeDrawer && (
        <div className="absolute top-24 left-24 z-40 bg-slate-900/95 border border-slate-700/80 rounded-2xl p-4 shadow-2xl backdrop-blur-2xl w-80 max-h-[calc(100vh-160px)] overflow-y-auto space-y-4 animate-in slide-in-from-left-4 duration-200">
          
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-100 flex items-center gap-2">
              {activeDrawer === 'templates' && <><Layout size={15} className="text-violet-400" /> Plantillas de Viñetas</>}
              {activeDrawer === 'bubbles' && <><MessageSquare size={15} className="text-cyan-400" /> Añadir Diálogo</>}
              {activeDrawer === 'sfx' && <><Zap size={15} className="text-amber-400" /> Onomatopeyas Manga</>}
              {activeDrawer === 'filters' && <><Palette size={15} className="text-emerald-400" /> Estilo & Tramado</>}
              {activeDrawer === 'filmstrip' && <><Film size={15} className="text-indigo-400" /> Storyboard de Páginas</>}
            </h4>
            <button onClick={() => setActiveDrawer(null)} className="text-slate-400 hover:text-slate-100 p-1">
              <X size={14} />
            </button>
          </div>

          {/* Drawer Content: Templates */}
          {activeDrawer === 'templates' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400 font-medium">Modo Sin Canaletas / Fusión:</span>
                <button
                  onClick={() => setPages(prev => prev.map((pg, idx) => idx === activePageIndex ? { ...pg, fusedPanelsMode: !pg.fusedPanelsMode } : pg))}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                    activePage.fusedPanelsMode ? 'bg-cyan-950 border-cyan-500 text-cyan-300' : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  {activePage.fusedPanelsMode ? 'ACTIVADO' : 'DESACTIVADO'}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {MANGA_TEMPLATES.map(temp => (
                  <button
                    key={temp.id}
                    onClick={() => { updateActivePageTemplate(temp.id, false); setActiveDrawer(null); }}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      activePage.selectedTemplateId === temp.id && !activePage.useCustomGrid
                        ? 'bg-violet-950/80 border-violet-500 text-white shadow-lg'
                        : 'bg-slate-950/50 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-base">{temp.icon}</span>
                      <span className="text-[9px] font-mono bg-slate-900 px-1.5 py-0.5 rounded text-slate-400">
                        {temp.panelsCount} viñetas
                      </span>
                    </div>
                    <h5 className="text-xs font-bold text-slate-100">{temp.name}</h5>
                    <p className="text-[10px] text-slate-400 mt-0.5">{temp.description}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Drawer Content: Bubbles */}
          {activeDrawer === 'bubbles' && (
            <div className="space-y-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase">Texto del Diálogo:</label>
                <textarea
                  rows={2}
                  value={newBubbleText}
                  onChange={(e) => setNewBubbleText(e.target.value)}
                  placeholder="¡Escribe el mensaje aquí!"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100 focus:outline-none focus:border-violet-500 mt-1 resize-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(['speech', 'scream', 'thought', 'box'] as MangaBubble['type'][]).map(t => (
                  <button
                    key={t}
                    onClick={() => setNewBubbleType(t)}
                    className={`p-2 rounded-lg text-[10px] font-bold capitalize border ${
                      newBubbleType === t ? 'bg-cyan-950 border-cyan-500 text-cyan-300' : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    {t === 'speech' ? 'Normal' : t === 'scream' ? 'Grito' : t === 'thought' ? 'Pensar' : 'Caja'}
                  </button>
                ))}
              </div>

              <button
                onClick={addBubble}
                className="w-full py-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold rounded-xl text-xs transition-all shadow-md flex items-center justify-center gap-1.5"
              >
                <Plus size={14} />
                <span>Insertar Diálogo en Lienzo</span>
              </button>
            </div>
          )}

          {/* Drawer Content: SFX */}
          {activeDrawer === 'sfx' && (
            <div className="space-y-2">
              <p className="text-[10px] text-slate-400">Haz clic en cualquier onomatopeya para proyectarla directamente sobre la viñeta activa:</p>
              <div className="grid grid-cols-1 gap-1.5">
                {MANGA_SFX_PRESETS.map((sfx, idx) => (
                  <button
                    key={idx}
                    onClick={() => { addPresetSFX(sfx); setActiveDrawer(null); }}
                    className="p-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl flex items-center justify-between text-left transition-all"
                  >
                    <span className="font-black font-mono text-sm text-amber-400">{sfx.text}</span>
                    <span className="text-[10px] text-slate-400">{sfx.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Drawer Content: Filmstrip */}
          {activeDrawer === 'filmstrip' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200">Páginas del Capítulo:</span>
                <button
                  onClick={addNewPage}
                  className="px-2.5 py-1 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-[10px] font-bold flex items-center gap-1"
                >
                  <Plus size={12} /> Página
                </button>
              </div>

              <div className="space-y-2">
                {pages.map((pg, idx) => (
                  <div
                    key={pg.id}
                    onClick={() => setActivePageIndex(idx)}
                    className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                      activePageIndex === idx ? 'bg-violet-950 border-violet-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex flex-col">
                      <span className="text-xs font-bold font-mono">Página {pg.pageNumber}</span>
                      <span className="text-[10px] text-slate-400">{pg.panels.length} Viñetas</span>
                    </div>
                    {pages.length > 1 && (
                      <button
                        onClick={(e) => { e.stopPropagation(); deletePage(idx); }}
                        className="text-rose-400 hover:text-rose-300 p-1"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      )}

      {/* ----------------------------------------------------
          4. FLOATING CONTEXTUAL RIGHT INSPECTOR PALETTE
         ---------------------------------------------------- */}
      {(activePanel || activeBubble) && (
        <div className="absolute top-24 right-6 z-40 bg-slate-900/95 border border-slate-700/80 rounded-2xl p-4 shadow-2xl backdrop-blur-xl w-72 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="text-xs font-black uppercase tracking-wider text-slate-100 flex items-center gap-1.5">
              <Sliders size={14} className="text-violet-400" />
              {activeBubble ? 'Ajustar Diálogo' : 'Ajustar Viñeta'}
            </span>
            <span className="text-[10px] font-mono font-bold text-cyan-400 bg-cyan-950 px-2 py-0.5 rounded">
              {activeBubble ? activeBubble.type : activePanel?.label}
            </span>
          </div>

          {activeBubble ? (
            <div className="space-y-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400">Texto:</label>
                <input
                  type="text"
                  value={activeBubble.text}
                  onChange={(e) => updateActiveBubble({ text: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-100 focus:outline-none focus:border-violet-500 mt-0.5"
                />
              </div>

              <div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Escala / Tamaño:</span>
                  <span className="text-violet-400 font-mono font-bold">{Math.round(activeBubble.scale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="3.0"
                  step="0.05"
                  value={activeBubble.scale}
                  onChange={(e) => updateActiveBubble({ scale: parseFloat(e.target.value) })}
                  className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-violet-500 mt-1"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={() => deleteBubble(activeBubble.id)}
                  className="w-full py-1.5 bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-500/40 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1"
                >
                  <Trash2 size={13} />
                  <span>Eliminar</span>
                </button>
              </div>
            </div>
          ) : activePanel && (
            <div className="space-y-3">
              {/* Image upload button */}
              <label className="flex items-center justify-center gap-1.5 p-2.5 bg-violet-950/60 hover:bg-violet-900/80 border border-violet-500/50 text-violet-200 rounded-xl text-xs font-bold cursor-pointer transition-all">
                <Upload size={14} />
                <span>{activePanel.imageSrc ? 'Cambiar Imagen' : 'Cargar Imagen'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => e.target.files?.[0] && handlePanelImageUpload(activePanel.id, e.target.files[0])}
                  className="hidden"
                />
              </label>

              {activePanel.imageSrc && (
                <>
                  <div>
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Zoom de Imagen (Corner Scale):</span>
                      <span className="text-violet-400 font-mono font-bold">{Math.round(activePanel.zoom * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.2"
                      max="4.0"
                      step="0.05"
                      value={activePanel.zoom}
                      onChange={(e) => updateActivePanel({ zoom: parseFloat(e.target.value) })}
                      className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-violet-500 mt-1"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-400">Filtro de Manga:</label>
                    <select
                      value={activePanel.filter}
                      onChange={(e) => updateActivePanel({ filter: e.target.value as any })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-200 focus:outline-none focus:border-violet-500 mt-0.5"
                    >
                      <option value="original">Original</option>
                      <option value="grayscale">Escala de Grises</option>
                      <option value="manga-ink">Tinta Manga (B/N Puro)</option>
                      <option value="retro-sepia">Sepia Retro</option>
                    </select>
                  </div>

                  <button
                    onClick={() => removePanelImage(activePanel.id)}
                    className="w-full py-1.5 bg-slate-950 hover:bg-slate-800 text-rose-400 rounded-xl text-xs font-bold transition-all border border-slate-800"
                  >
                    Quitar Imagen
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ----------------------------------------------------
          5. GIGANTIC GRAPHIC CANVAS WORKSPACE (INFINITE WORKBENCH)
         ---------------------------------------------------- */}
      <div 
        ref={canvasViewportRef}
        className={`w-full h-full relative overflow-hidden flex items-center justify-center bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] ${
          isMiddlePanning ? 'cursor-grabbing select-none' : activeTool === 'pan' ? 'cursor-grab' : 'cursor-default'
        }`}
      >
        {/* Infinite Transformed Canvas Workspace Sheet Container */}
        <div 
          style={{
            transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${studioZoom / 100})`,
            transformOrigin: 'center center'
          }}
          className="transition-transform duration-75 ease-out flex-shrink-0"
        >
          {/* Interactive Page Spread Canvas */}
          <div 
            ref={studioSheetRef}
            onMouseDown={handleSheetMouseDown}
            className={`relative bg-slate-950 shadow-[0_0_90px_rgba(0,0,0,0.85)] border ${
              activePage.mangaBorderColor === 'white' ? 'border-white' : 'border-slate-800'
            } rounded-none overflow-hidden aspect-[1/1.414] w-[620px] max-w-none flex-shrink-0`}
          >

          {/* Render Panels */}
          {activePage.panels.map((panel, idx) => {
            const pos = panelPositions[idx];
            if (!pos) return null;

            const isSelected = activePanelId === panel.id;

            return (
              <div
                key={panel.id}
                onClick={(e) => { e.stopPropagation(); setActivePanelId(panel.id); setActiveBubbleId(null); }}
                style={{
                  left: `${pos.x}%`,
                  top: `${pos.y}%`,
                  width: `${pos.w}%`,
                  height: `${pos.h}%`,
                  clipPath: pos.clipPath,
                  backgroundColor: panel.bgColor
                }}
                className={`absolute overflow-hidden transition-all group ${
                  isSelected ? 'ring-2 ring-violet-500 z-10' : 'hover:ring-1 hover:ring-slate-500 z-0'
                }`}
              >
                {/* Panel Image */}
                {panel.imageSrc ? (
                  <div className="w-full h-full relative flex items-center justify-center">
                    <img
                      src={panel.imageSrc}
                      alt={panel.label}
                      style={{
                        transform: `scale(${panel.zoom}) translate(${panel.panX}%, ${panel.panY}%) rotate(${panel.rotation}deg) scaleX(${panel.flipH ? -1 : 1}) scaleY(${panel.flipV ? -1 : 1})`,
                        filter: panel.filter === 'grayscale' ? 'grayscale(100%)' : panel.filter === 'manga-ink' ? 'contrast(200%) grayscale(100%)' : panel.filter === 'retro-sepia' ? 'sepia(100%)' : 'none'
                      }}
                      className="max-w-none pointer-events-none transition-transform duration-75"
                    />

                    {/* CORNER INTERACTIVE RESIZING HANDLES FOR PANEL IMAGE (ALL 4 CORNERS) */}
                    {isSelected && (
                      <div className="absolute inset-0 border-2 border-dashed border-violet-400/80 pointer-events-none z-20">
                        {/* Top-Left Corner Handle */}
                        <div
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setDragState({
                              type: 'scale-corner-panel',
                              targetId: panel.id,
                              startX: e.clientX,
                              startY: e.clientY,
                              initialZoom: panel.zoom
                            });
                          }}
                          className="absolute -top-2.5 -left-2.5 w-6 h-6 bg-violet-500 border-2 border-white rounded-full shadow-lg cursor-nwse-resize pointer-events-auto flex items-center justify-center hover:scale-125 transition-transform"
                          title="Arrastra esta esquina para redimensionar la imagen"
                        >
                          <Maximize2 size={10} className="text-white" />
                        </div>

                        {/* Top-Right Corner Handle */}
                        <div
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setDragState({
                              type: 'scale-corner-panel',
                              targetId: panel.id,
                              startX: e.clientX,
                              startY: e.clientY,
                              initialZoom: panel.zoom
                            });
                          }}
                          className="absolute -top-2.5 -right-2.5 w-6 h-6 bg-violet-500 border-2 border-white rounded-full shadow-lg cursor-nesw-resize pointer-events-auto flex items-center justify-center hover:scale-125 transition-transform"
                          title="Arrastra esta esquina para redimensionar la imagen"
                        >
                          <Maximize2 size={10} className="text-white" />
                        </div>

                        {/* Bottom-Left Corner Handle */}
                        <div
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setDragState({
                              type: 'scale-corner-panel',
                              targetId: panel.id,
                              startX: e.clientX,
                              startY: e.clientY,
                              initialZoom: panel.zoom
                            });
                          }}
                          className="absolute -bottom-2.5 -left-2.5 w-6 h-6 bg-violet-500 border-2 border-white rounded-full shadow-lg cursor-nesw-resize pointer-events-auto flex items-center justify-center hover:scale-125 transition-transform"
                          title="Arrastra esta esquina para redimensionar la imagen"
                        >
                          <Maximize2 size={10} className="text-white" />
                        </div>

                        {/* Bottom-Right Corner Handle */}
                        <div
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setDragState({
                              type: 'scale-corner-panel',
                              targetId: panel.id,
                              startX: e.clientX,
                              startY: e.clientY,
                              initialZoom: panel.zoom
                            });
                          }}
                          className="absolute -bottom-2.5 -right-2.5 w-6 h-6 bg-violet-500 border-2 border-white rounded-full shadow-lg cursor-nwse-resize pointer-events-auto flex items-center justify-center hover:scale-125 transition-transform"
                          title="Arrastra esta esquina para redimensionar la imagen"
                        >
                          <Maximize2 size={10} className="text-white" />
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900/90 text-slate-500 border border-slate-800 p-2 text-center">
                    <ImageIcon size={28} className="mb-1 text-slate-600" />
                    <span className="text-[11px] font-bold text-slate-400">{panel.label}</span>
                    <label className="mt-2 px-3 py-1 bg-violet-950 hover:bg-violet-900 border border-violet-500/40 text-violet-300 rounded-lg text-[10px] font-bold cursor-pointer transition-all">
                      Cargar Imagen
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => e.target.files?.[0] && handlePanelImageUpload(panel.id, e.target.files[0])}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
              </div>
            );
          })}

          {/* Render Speech Bubbles & SFX */}
          {activePage.bubbles.map((bubble) => {
            const isSelected = activeBubbleId === bubble.id;
            const isFused = !!bubble.fusedWithId;

            return (
              <div
                key={bubble.id}
                onClick={(e) => { e.stopPropagation(); setActiveBubbleId(bubble.id); }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setActiveBubbleId(bubble.id);
                  setDragState({
                    type: 'move-bubble',
                    targetId: bubble.id,
                    startX: e.clientX,
                    startY: e.clientY
                  });
                }}
                style={{
                  left: `${bubble.x}%`,
                  top: `${bubble.y}%`,
                  transform: `translate(-50%, -50%) scale(${bubble.scale}) rotate(${bubble.rotation}deg)`
                }}
                className={`absolute cursor-move z-30 transition-shadow ${
                  isSelected ? 'ring-2 ring-cyan-400 ring-offset-2 ring-offset-slate-900 rounded-xl' : ''
                }`}
              >
                {/* Fusion Proximity Glow */}
                {isFused && (
                  <div className="absolute -inset-3 bg-cyan-500/20 rounded-full blur-md animate-pulse pointer-events-none" />
                )}

                {/* Onomatopoeia vs Speech Balloon Graphic */}
                {bubble.type === 'onomatopoeia' ? (
                  <div className="relative font-black font-mono tracking-tight select-none whitespace-nowrap text-center">
                    <span 
                      style={{
                        fontSize: `${bubble.fontSize}px`,
                        color: bubble.color === 'red' ? '#ef4444' : bubble.color === 'blue' ? '#3b82f6' : bubble.color === 'purple' ? '#a855f7' : bubble.color === 'gold' ? '#eab308' : bubble.color === 'cyan' ? '#06b6d4' : '#000000',
                        WebkitTextStroke: '2px black'
                      }}
                      className="drop-shadow-[0_4px_12px_rgba(0,0,0,0.9)]"
                    >
                      {bubble.text}
                    </span>
                  </div>
                ) : (
                  <div className={`relative px-5 py-3 rounded-[40%] bg-white border-2 border-black text-black text-center font-bold shadow-2xl min-w-[90px] flex items-center justify-center ${
                    bubble.type === 'scream' ? 'scale-110 rounded-none [clip-path:polygon(0%_15%,_15%_0%,_85%_0%,_100%_15%,_100%_85%,_85%_100%,_15%_100%,_0%_85%)] border-rose-600' : ''
                  }`}>
                    <span style={{ fontSize: `${bubble.fontSize * 0.7}px` }} className="leading-tight">
                      {bubble.text}
                    </span>
                  </div>
                )}

                {/* CORNER INTERACTIVE RESIZING HANDLES FOR SPEECH BUBBLE & SFX (ALL 4 CORNERS) */}
                {isSelected && (
                  <div className="absolute -inset-2 border border-cyan-400 border-dashed rounded-lg pointer-events-none">
                    {/* Top-Left Corner Handle */}
                    <div
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setDragState({
                          type: 'scale-corner-bubble',
                          targetId: bubble.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          initialScale: bubble.scale
                        });
                      }}
                      className="absolute -top-2.5 -left-2.5 w-6 h-6 bg-cyan-400 border-2 border-white rounded-full shadow-lg cursor-nwse-resize pointer-events-auto flex items-center justify-center hover:scale-125 transition-transform"
                      title="Arrastra esta esquina para escalar el diálogo"
                    >
                      <Maximize2 size={10} className="text-slate-900 font-bold" />
                    </div>

                    {/* Top-Right Corner Handle */}
                    <div
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setDragState({
                          type: 'scale-corner-bubble',
                          targetId: bubble.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          initialScale: bubble.scale
                        });
                      }}
                      className="absolute -top-2.5 -right-2.5 w-6 h-6 bg-cyan-400 border-2 border-white rounded-full shadow-lg cursor-nesw-resize pointer-events-auto flex items-center justify-center hover:scale-125 transition-transform"
                      title="Arrastra esta esquina para escalar el diálogo"
                    >
                      <Maximize2 size={10} className="text-slate-900 font-bold" />
                    </div>

                    {/* Bottom-Left Corner Handle */}
                    <div
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setDragState({
                          type: 'scale-corner-bubble',
                          targetId: bubble.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          initialScale: bubble.scale
                        });
                      }}
                      className="absolute -bottom-2.5 -left-2.5 w-6 h-6 bg-cyan-400 border-2 border-white rounded-full shadow-lg cursor-nesw-resize pointer-events-auto flex items-center justify-center hover:scale-125 transition-transform"
                      title="Arrastra esta esquina para escalar el diálogo"
                    >
                      <Maximize2 size={10} className="text-slate-900 font-bold" />
                    </div>

                    {/* Bottom-Right Corner Handle */}
                    <div
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setDragState({
                          type: 'scale-corner-bubble',
                          targetId: bubble.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          initialScale: bubble.scale
                        });
                      }}
                      className="absolute -bottom-2.5 -right-2.5 w-6 h-6 bg-cyan-400 border-2 border-white rounded-full shadow-lg cursor-nwse-resize pointer-events-auto flex items-center justify-center hover:scale-125 transition-transform"
                      title="Arrastra esta esquina para escalar el diálogo"
                    >
                      <Maximize2 size={10} className="text-slate-900 font-bold" />
                    </div>
                  </div>
                )}

              </div>
            );
          })}

        </div>
      </div>
    </div>

      {/* Floating Action Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 text-slate-100 font-bold text-xs px-4 py-2.5 rounded-xl shadow-2xl border border-violet-500/40 animate-in slide-in-from-bottom-4 duration-200 flex items-center gap-2.5 backdrop-blur-xl">
          <Sparkles size={15} className="text-cyan-400 animate-pulse" />
          <span>{toastMessage}</span>
        </div>
      )}

    </div>
  );
}
