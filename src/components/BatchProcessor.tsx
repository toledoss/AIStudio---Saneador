import React, { useState, useRef, useEffect } from 'react';
import { 
  Upload, 
  Trash2, 
  Sparkles, 
  Download, 
  ShieldCheck, 
  ShieldAlert, 
  Eye, 
  Check, 
  AlertCircle, 
  RefreshCw, 
  Settings2, 
  Camera, 
  AlignLeft, 
  Image as ImageIcon, 
  FileArchive,
  Info,
  Paintbrush,
  Bell,
  BellRing,
  Volume2,
  VolumeX,
  CheckCircle2,
  X
} from 'lucide-react';
import JSZip from 'jszip';
import { SanitizationSettings, ProcessedImage } from '../types';
import { sanitizeImageAndRebuild, inspectImageMetadata, injectCensorTextMetadata } from '../utils/metadata';
import { loadSavedSettings, saveSettings, cacheAllImagesInDirectory } from '../utils/storage';
import { 
  playCompletionChime, 
  sendDesktopNotification, 
  requestNotificationPermission, 
  getNotificationPermission 
} from '../utils/notifications';
import MetadataInspector from './MetadataInspector';

interface BatchProcessorProps {
  onTriggerVisualRetouch: (file: File, index: number) => void;
  // Callback when a retouched file is saved
  retouchedItem: { index: number; file: File } | null;
  setRetouchedItem: (item: null) => void;
  files: ProcessedImage[];
  setFiles: React.Dispatch<React.SetStateAction<ProcessedImage[]>>;
}

export default function BatchProcessor({ 
  onTriggerVisualRetouch, 
  retouchedItem, 
  setRetouchedItem,
  files,
  setFiles
}: BatchProcessorProps) {
  
  const [settings, setSettings] = useState<SanitizationSettings>(() => loadSavedSettings());

  // Auto-persist settings to localStorage
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Auto-cache session files in IndexedDB directory
  useEffect(() => {
    if (files.length > 0) {
      cacheAllImagesInDirectory(files);
    }
  }, [files]);

  const [globalProcessing, setGlobalProcessing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [selectedInspectItem, setSelectedInspectItem] = useState<ProcessedImage | null>(null);
  const [zipDownloading, setZipDownloading] = useState(false);

  // Notification States
  const [enableAudioNotify, setEnableAudioNotify] = useState<boolean>(true);
  const [enableDesktopNotify, setEnableDesktopNotify] = useState<boolean>(false);
  const [notifPermission, setNotifPermission] = useState<string>(() => getNotificationPermission());
  const [showNotifPopover, setShowNotifPopover] = useState<boolean>(false);
  const [completionToast, setCompletionToast] = useState<{
    show: boolean;
    count: number;
    successCount: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Toggle desktop notification permission
  const handleToggleDesktopNotification = async () => {
    if (notifPermission === 'unsupported') {
      alert('Tu navegador no soporta notificaciones de escritorio.');
      return;
    }
    if (notifPermission === 'granted') {
      setEnableDesktopNotify(!enableDesktopNotify);
    } else {
      const perm = await requestNotificationPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        setEnableDesktopNotify(true);
        sendDesktopNotification('🔔 Notificaciones Activadas', {
          body: 'InkGuard Studio te avisará cuando tus imágenes terminen de sanearse.'
        });
      } else {
        setEnableDesktopNotify(false);
      }
    }
  };

  // Handle file import
  const handleFilesAdded = async (newFileList: FileList | null) => {
    if (!newFileList) return;
    
    const fileArray = Array.from(newFileList);
    const validImages = fileArray.filter(f => f.type.startsWith('image/'));

    const parsedImages: ProcessedImage[] = [];

    for (const file of validImages) {
      const id = Math.random().toString(36).substring(7);
      const originalUrl = URL.createObjectURL(file);
      
      // Perform initial quick metadata scan to check for AI
      let hasAIInfo = false;
      let metadataCleanedList: string[] = [];
      try {
        const checkResult = await inspectImageMetadata(file);
        hasAIInfo = checkResult.hasAIInfo;
        metadataCleanedList = checkResult.metadataCleanedList;
      } catch (e) {
        console.error("No se pudo escanear brevemente", e);
      }

      parsedImages.push({
        id,
        name: file.name,
        originalSize: file.size,
        originalUrl,
        originalBlob: file,
        status: 'pending',
        metadataCleaned: metadataCleanedList.length > 0 ? metadataCleanedList : ["Marcas de agua e identificadores"],
        customMessageInjected: false
      });
    }

    setFiles(prev => [...prev, ...parsedImages]);
  };

  // Direct replacement of file if saved via Visual Retouching Brush
  React.useEffect(() => {
    if (retouchedItem) {
      const { index, file } = retouchedItem;
      setFiles(prev => {
        const copy = [...prev];
        if (copy[index]) {
          // Clean old URL reference
          if (copy[index].processedUrl) URL.revokeObjectURL(copy[index].processedUrl!);
          
          copy[index] = {
            ...copy[index],
            name: file.name,
            originalSize: file.size,
            originalBlob: file,
            originalUrl: URL.createObjectURL(file),
            status: 'pending' // Send back to pending to apply global metadata cleansers!
          };
        }
        return copy;
      });
      setRetouchedItem(null); // consume
    }
  }, [retouchedItem]);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFilesAdded(e.dataTransfer.files);
    }
  };

  const handleManualUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFilesAdded(e.target.files);
    }
  };

  // Process a single image
  const sanitizeSingleImage = async (index: number) => {
    const item = files[index];
    if (!item) return;

    setFiles(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], status: 'processing', error: undefined };
      return copy;
    });

    try {
      const currentSettings = {
        ...settings,
        visualWatermarkPosition: item.watermarkPositionOverride || settings.visualWatermarkPosition
      };

      const result = await sanitizeImageAndRebuild(
        item.originalBlob as File,
        currentSettings,
        (width, height) => {
          setFiles(prev => {
            const copy = [...prev];
            if (copy[index]) {
              copy[index].width = width;
              copy[index].height = height;
            }
            return copy;
          });
        }
      );

      const processedUrl = URL.createObjectURL(result.blob);

      setFiles(prev => {
        const copy = [...prev];
        if (copy[index]) {
          copy[index] = {
            ...copy[index],
            status: 'processed',
            processedSize: result.blob.size,
            processedUrl,
            processedBlob: result.blob,
            customMessageInjected: !!settings.customMessage || settings.spoofDevice !== 'none',
            metadataCleaned: result.wipedKeys
          };
        }
        return copy;
      });
    } catch (err: any) {
      setFiles(prev => {
        const copy = [...prev];
        if (copy[index]) {
          copy[index] = {
            ...copy[index],
            status: 'failed',
            error: err.message || "Error al codificar imagen"
          };
        }
        return copy;
      });
    }
  };

  // Process all pending files
  const sanitizeAll = async () => {
    setGlobalProcessing(true);
    let processedCount = 0;
    const initialPending = files.filter(f => f.status !== 'processed').length;

    for (let i = 0; i < files.length; i++) {
      if (files[i].status !== 'processed') {
        await sanitizeSingleImage(i);
        processedCount++;
      }
    }
    setGlobalProcessing(false);

    // Trigger Notification when done
    if (initialPending > 0) {
      if (enableAudioNotify) {
        playCompletionChime();
      }
      if (enableDesktopNotify && notifPermission === 'granted') {
        sendDesktopNotification('✨ Saneamiento Completado', {
          body: `Se han procesado ${initialPending} ${initialPending === 1 ? 'imagen' : 'imágenes'} con éxito.`
        });
      }

      setCompletionToast({
        show: true,
        count: initialPending,
        successCount: processedCount
      });
    }
  };

  // Download ZIP matching output
  const downloadAllAsZip = async () => {
    const processedItems = files.filter(f => f.status === 'processed' && f.processedBlob);
    if (processedItems.length === 0) return;

    setZipDownloading(true);
    try {
      const zip = new JSZip();
      
      processedItems.forEach((img, i) => {
        // Determine file extension from the actual processed blob mime type
        const blobType = img.processedBlob?.type || img.originalBlob.type;
        let ext = 'jpg';
        if (blobType === 'image/png') ext = 'png';
        else if (blobType === 'image/webp') ext = 'webp';
        else if (blobType === 'image/jpeg') ext = 'jpg';
        else ext = img.name.split('.').pop() || 'jpg';

        // Stripped filename
        const baseName = img.name.substring(0, img.name.lastIndexOf('.')) || img.name;
        const outName = `${baseName}.${ext}`;
        zip.file(outName, img.processedBlob!);
      });

      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const link = document.createElement('a');
      link.href = url;
      link.download = `sanitized_images_${Date.now()}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Error al comprimir archivo zip", err);
      alert("Hubo un fallo técnico al empaquetar tus imágenes en un ZIP.");
    } finally {
      setZipDownloading(false);
    }
  };

  // Clean a single row
  const removeRowFromQueue = (index: number) => {
    const item = files[index];
    if (item.originalUrl) URL.revokeObjectURL(item.originalUrl);
    if (item.processedUrl) URL.revokeObjectURL(item.processedUrl);
    
    setFiles(prev => prev.filter((_, i) => i !== index));
    if (selectedInspectItem?.id === item.id) {
      setSelectedInspectItem(null);
    }
  };

  const resetItemStatus = (index: number) => {
    setFiles(prev => {
      const copy = [...prev];
      const item = copy[index];
      if (item.processedUrl) URL.revokeObjectURL(item.processedUrl);
      copy[index] = {
        ...item,
        status: 'pending',
        processedBlob: undefined,
        processedUrl: undefined,
        metadata: undefined,
        error: undefined
      };
      return copy;
    });
  };

  // Download a Pixiv optimized version (lower resolution to drive users to Patreon)
  const downloadPixivVersion = async (item: ProcessedImage) => {
    if (!item.processedUrl) return;

    try {
      const img = new Image();
      img.src = item.processedUrl;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      // Target maximum dimension for Pixiv preview (e.g., max 1900px)
      const MAX_PIXIV_DIM = 1900;
      let width = img.width;
      let height = img.height;

      if (width > MAX_PIXIV_DIM || height > MAX_PIXIV_DIM) {
        if (width > height) {
          height = Math.round((height * MAX_PIXIV_DIM) / width);
          width = MAX_PIXIV_DIM;
        } else {
          width = Math.round((width * MAX_PIXIV_DIM) / height);
          height = MAX_PIXIV_DIM;
        }
      } else {
        // If it's already small, we scale it to 65% of original size so it's still lower resolution
        width = Math.round(width * 0.65);
        height = Math.round(height * 0.65);
      }

      // Ensure dimensions are at least 1px
      width = Math.max(1, width);
      height = Math.max(1, height);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not get 2D context');

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      // Export as jpeg with optimized quality (0.82) to save huge amounts of space (especially for original PNGs)
      // while keeping visual quality virtually indistinguishable from 100%. This also helps keep the premium version exclusive.
      const format = 'image/jpeg';
      const quality = 0.82;

      canvas.toBlob(async (blob) => {
        if (!blob) return;
        
        // Inject metadata (comments/tEXt chunk) into the low-res Pixiv blob
        const metadataMessage = settings.customMessage || 'Patreon: patreon.com/gooddinesai\nX/Twitter: https://x.com/GooddinesAI\nPixiv: https://www.pixiv.net/en/users/92558104';
        const metadataInjectedBlob = await injectCensorTextMetadata(blob, metadataMessage);
        
        const url = URL.createObjectURL(metadataInjectedBlob);
        const a = document.createElement('a');
        a.href = url;
        
        const originalName = item.name.substring(0, item.name.lastIndexOf('.')) || item.name;
        const ext = 'jpg';
        a.download = `${originalName}_pixiv_lowres.${ext}`;
        
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }, format, quality);

    } catch (e) {
      console.error('Error al generar la versión de Pixiv', e);
      // Fallback: download directly
      const a = document.createElement('a');
      a.href = item.processedUrl;
      const originalName = item.name.substring(0, item.name.lastIndexOf('.')) || item.name;
      const ext = item.name.split('.').pop() || 'jpg';
      a.download = `${originalName}_pixiv_direct.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  // Clean all files
  const clearAllQueue = () => {
    files.forEach(f => {
      URL.revokeObjectURL(f.originalUrl);
      if (f.processedUrl) URL.revokeObjectURL(f.processedUrl);
    });
    setFiles([]);
    setSelectedInspectItem(null);
  };

  // Preset handler for Artistic Pre-processing
  const applyArtisticPreset = (preset: 'none' | 'anime-vivid' | 'warm-vintage' | 'cool-clean' | 'cinematic-shadows') => {
    let temp = 0;
    let tint = 0;
    let contrast = 0;
    let saturation = 0;
    let brightness = 0;

    switch (preset) {
      case 'anime-vivid':
        temp = 6;
        tint = 2;
        contrast = 12;
        saturation = 25;
        brightness = 4;
        break;
      case 'warm-vintage':
        temp = 18;
        tint = 6;
        contrast = -5;
        saturation = 12;
        brightness = -2;
        break;
      case 'cool-clean':
        temp = -12;
        tint = -4;
        contrast = 10;
        saturation = 4;
        brightness = 2;
        break;
      case 'cinematic-shadows':
        temp = -8;
        tint = 3;
        contrast = 20;
        saturation = 10;
        brightness = -4;
        break;
      case 'none':
      default:
        temp = 0;
        tint = 0;
        contrast = 0;
        saturation = 0;
        brightness = 0;
        break;
    }

    setSettings(prev => ({
      ...prev,
      artisticPreprocess: preset !== 'none',
      artisticPreset: preset,
      artisticTemperature: temp,
      artisticTint: tint,
      artisticContrast: contrast,
      artisticSaturation: saturation,
      artisticBrightness: brightness
    }));
  };

  return (
    <div className="flex flex-col gap-6" id="batch-processor-workspace">
      
      {/* Settings Grid Panel */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 h-24 w-24 bg-violet-600/10 rounded-full blur-2xl pointer-events-none"></div>
        <div className="flex items-center gap-2 mb-4">
          <Settings2 className="text-violet-400" size={18} />
          <h3 className="font-semibold text-slate-100 text-sm tracking-wider uppercase">Configuración de Saneamiento y Filtros</h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Columna 1: Controles Técnicos y Simulación de Dispositivo */}
          <div className="lg:col-span-2 flex flex-col gap-4">
            
            {/* Metadata wipe setting */}
            <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800/80 hover:border-violet-800/30 transition-colors">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input 
                  id="checkbox-strip-metadata"
                  type="checkbox" 
                  checked={settings.stripMetadata}
                  onChange={(e) => setSettings({...settings, stripMetadata: e.target.checked})}
                  className="w-4 h-4 text-violet-600 bg-slate-800 border-slate-700 rounded focus:ring-violet-500 rounded-md"
                />
                <span className="font-semibold text-xs text-slate-200 uppercase tracking-wide">Esterilizar Metadatos (EXIF/XMP)</span>
              </label>
              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                Purga al 100% tags de marcas de cámaras, fechas, coordenadas de GPS y registros XML de editores.
              </p>
            </div>

            {/* Watermark scramble setting */}
            <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800/80 hover:border-violet-800/30 transition-colors">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input 
                  id="checkbox-obfuscate-watermark"
                  type="checkbox" 
                  checked={settings.obfuscateAIWatermark}
                  onChange={(e) => setSettings({...settings, obfuscateAIWatermark: e.target.checked})}
                  className="w-4 h-4 text-violet-600 bg-slate-800 border-slate-700 rounded focus:ring-violet-500 rounded-md"
                />
                <span className="font-semibold text-xs text-slate-200 uppercase tracking-wide">Desactivar Marcas de Agua Ocultas</span>
              </label>
              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                Remuestrea (escala 99.8%) e inyecta micro-ruido sub-píxel para desarmar marcas forenses invisibles de IA (como SynthID).
              </p>
            </div>

            {/* Software Spoofer setting */}
            <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800/80 hover:border-violet-800/30 transition-colors">
              <label className="font-semibold text-xs text-slate-200 uppercase tracking-wide flex items-center gap-1.5 mb-2">
                <Paintbrush size={13} className="text-violet-400" />
                Simular Software de Edición / Creación
              </label>
              <select
                id="select-spoof-device"
                value={settings.spoofDevice}
                onChange={(e) => setSettings({...settings, spoofDevice: e.target.value})}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-violet-500"
              >
                <option value="none">Sin simulación (Esterilizado)</option>
                <option value="krita">Krita (Programa Libre de Pintura)</option>
                <option value="photoshop">Adobe Photoshop</option>
                <option value="clipstudio">Clip Studio Paint</option>
                <option value="gimp">GIMP (Editor Libre)</option>
                <option value="custom">Otro programa personalizado...</option>
              </select>

              {settings.spoofDevice === 'custom' && (
                <div className="mt-2.5 animate-in fade-in slide-in-from-top-1 duration-200">
                  <label className="text-[10px] text-violet-400 font-semibold uppercase tracking-wider block mb-1">Nombre del Software / Programa</label>
                  <input
                    id="input-custom-device"
                    type="text"
                    value={settings.customDevice || ''}
                    onChange={(e) => setSettings({...settings, customDevice: e.target.value})}
                    placeholder="Ej. Paint Tool SAI v2.0"
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-violet-500"
                  />
                </div>
              )}

              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                Reemplaza firmas y logs ocultos de generadores de IA con los metadatos legítimos del programa de ilustración que selecciones.
              </p>
            </div>

          </div>

          {/* Columna 2: Mensaje Sustituto, TextArea Ampliado y Redes Sociales */}
          <div className="lg:col-span-3 bg-slate-950/60 p-4 rounded-xl border border-slate-800/80 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="font-semibold text-xs text-slate-200 uppercase tracking-wide flex items-center gap-1">
                  <AlignLeft size={13} className="text-violet-400" />
                  Sustituto de Mensaje / Tag de Autoría
                </label>
                <span className="text-[10px] text-slate-500 font-mono">
                  {settings.customMessage.length} caracteres
                </span>
              </div>
              
              <textarea
                id="textarea-custom-message"
                value={settings.customMessage}
                onChange={(e) => setSettings({...settings, customMessage: e.target.value})}
                placeholder="Ej. Fotografía analógica original, todos los derechos reservados. No contiene rastros de IA."
                rows={4}
                className="w-full bg-slate-900 border border-slate-805 border-slate-800 rounded-lg p-2.5 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-violet-500 resize-none font-mono leading-relaxed"
              />
              <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                Sobrescribirá todo comentario o tag oculto con el texto ingresado. Útil para inyectar derechos y tus enlaces oficiales.
              </p>
            </div>

            {/* Bloque de Redes Sociales Rápidas - GooddinesAI */}
            <div className="border-t border-slate-850/80 pt-3">
              <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block mb-2">
                📌 Enlaces Rápidos de Autoría (GooddinesAI)
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  id="btn-add-all-socials"
                  type="button"
                  onClick={() => {
                    const socialsText = `Pixiv: 92558104\nPatreon: gooddinesai\nX/Twitter: GooddinesAI`;
                    setSettings(prev => ({
                      ...prev,
                      customMessage: prev.customMessage 
                        ? `${prev.customMessage}\n\n${socialsText}`
                        : socialsText
                    }));
                  }}
                  className="bg-violet-600/30 hover:bg-violet-600 border border-violet-500/40 hover:border-violet-500 text-violet-200 hover:text-white px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors flex items-center gap-1"
                >
                  <Sparkles size={11} />
                  + Insertar Todas Mis Redes
                </button>
                <button
                  id="btn-add-pixiv"
                  type="button"
                  onClick={() => {
                    const text = `Pixiv: 92558104`;
                    setSettings(prev => ({
                      ...prev,
                      customMessage: prev.customMessage ? `${prev.customMessage}\n${text}` : text
                    }));
                  }}
                  className="bg-slate-900 hover:bg-slate-805 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-slate-100 px-2.5 py-1 rounded-md text-[11px] transition-colors"
                >
                  + Pixiv
                </button>
                <button
                  id="btn-add-patreon"
                  type="button"
                  onClick={() => {
                    const text = `Patreon: gooddinesai`;
                    setSettings(prev => ({
                      ...prev,
                      customMessage: prev.customMessage ? `${prev.customMessage}\n${text}` : text
                    }));
                  }}
                  className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-slate-100 px-2.5 py-1 rounded-md text-[11px] transition-colors"
                >
                  + Patreon
                </button>
                <button
                  id="btn-add-twitter"
                  type="button"
                  onClick={() => {
                    const text = `X/Twitter: GooddinesAI`;
                    setSettings(prev => ({
                      ...prev,
                      customMessage: prev.customMessage ? `${prev.customMessage}\n${text}` : text
                    }));
                  }}
                  className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-slate-100 px-2.5 py-1 rounded-md text-[11px] transition-colors"
                >
                  + X/Twitter
                </button>
                <button
                  id="btn-clear-message"
                  type="button"
                  onClick={() => {
                    setSettings(prev => ({ ...prev, customMessage: '' }));
                  }}
                  className="bg-red-950/40 hover:bg-red-900/60 border border-red-905/30 border-red-900/30 text-red-400 hover:text-red-200 px-2.5 py-1 rounded-md text-[11px] transition-colors ml-auto flex items-center gap-1"
                >
                  <Trash2 size={11} />
                  Limpiar
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-800/80 my-5"></div>

        <div className="flex items-center gap-2 mb-4">
          <Settings2 className="text-violet-400" size={16} />
          <h4 className="font-semibold text-slate-300 text-xs tracking-wider uppercase">Fidelidad de Imagen y Calidad de Compresión</h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Preserve original resolution setting */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800/80 hover:border-violet-800/30 transition-colors flex flex-col justify-between">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input 
                id="checkbox-preserve-resolution"
                type="checkbox" 
                checked={settings.preserveResolution}
                onChange={(e) => setSettings({...settings, preserveResolution: e.target.checked})}
                className="w-4 h-4 text-violet-600 bg-slate-800 border-slate-700 rounded focus:ring-violet-500 rounded-md"
              />
              <span className="font-semibold text-xs text-slate-200 uppercase tracking-wide">Resolución Idéntica (1:1)</span>
            </label>
            <p className="text-[10px] text-slate-400 mt-2 leading-relaxed">
              {settings.preserveResolution 
                ? "Activo. Se descarga la imagen con sus dimensiones exactas originales de píxeles sin sufrir ningún re-dimensionamiento." 
                : "Inactivo. Redimensionará ligeramente al 99.8% para desarmar firmas de matriz/coherencia de IA (recomendado si subes a repositorios rígidos)."}
            </p>
          </div>

          {/* Max resolution setting */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800/80 hover:border-violet-800/30 transition-colors flex flex-col justify-between">
            <div>
              <label className="font-semibold text-xs text-slate-200 uppercase tracking-wide block mb-1">
                Límite de Resolución
              </label>
              <select
                id="select-max-resolution"
                value={settings.maxResolution || 0}
                onChange={(e) => setSettings({...settings, maxResolution: parseInt(e.target.value)})}
                className="w-full bg-slate-900 border border-slate-850 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-violet-500 font-semibold"
              >
                <option value={0}>Original (Sin límite)</option>
                <option value={4096}>4096px (UHD/4K)</option>
                <option value={2048}>2048px (QHD/2K)</option>
                <option value={1080}>1080px (FHD)</option>
                <option value={512}>512px (Web/Icono)</option>
                <option value={256}>256px (Miniatura)</option>
              </select>
            </div>
            <p className="text-[10px] text-slate-400 mt-2 leading-relaxed">
              Fuerza una reducción de escala en la dimensión más larga. Útil para miniaturas o archivos extremadamente ligeros.
            </p>
          </div>

          {/* Export format setting */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800/80 hover:border-violet-800/30 transition-colors flex flex-col justify-between">
            <div>
              <label className="font-semibold text-xs text-slate-200 uppercase tracking-wide block mb-1">
                Formato de Exportación
              </label>
              <select
                id="select-export-format"
                value={settings.exportFormat}
                onChange={(e) => setSettings({...settings, exportFormat: e.target.value as any})}
                className="w-full bg-slate-900 border border-slate-850 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-violet-500 font-semibold"
              >
                <option value="original">📁 Conservar original</option>
                <option value="webp">⚡ WebP (Recomendado - 50% ligero)</option>
                <option value="png">🖼️ PNG Standard (Fidelidad pura)</option>
                <option value="jpeg">📷 JPEG Standard (Alta compatibilidad)</option>
              </select>
            </div>
            <p className="text-[10px] text-slate-400 mt-2 leading-relaxed">
              WebP reduce el peso un 50% con calidad idéntica. Conservar original mantiene la extensión de entrada de la imagen.
            </p>
          </div>

          {/* Lossless file size optimization toggle */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800/80 hover:border-violet-800/30 transition-colors flex flex-col justify-between">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input 
                id="checkbox-optimize-filecase"
                type="checkbox" 
                checked={settings.optimizeFileSize}
                onChange={(e) => setSettings({...settings, optimizeFileSize: e.target.checked})}
                className="w-4 h-4 text-violet-600 bg-slate-800 border-slate-700 rounded focus:ring-violet-500 rounded-md"
              />
              <span className="font-semibold text-xs text-slate-200 uppercase tracking-wide">Optimizar Peso (Sin pérdida)</span>
            </label>
            <p className="text-[10px] text-slate-400 mt-2 leading-relaxed">
              {settings.optimizeFileSize
                ? "Activo. Aplica compresión inteligente y cuantización sub-visual reduciendo drásticamente el peso (hasta un 80% más ligero)."
                : "Inactivo. Mantiene los factores de compresión por defecto sin afinación inteligente de peso."}
            </p>
          </div>

          {/* Compress block settings */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800/80 hover:border-violet-800/30 transition-colors flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-xs text-slate-200 uppercase tracking-wide">Calidad de Salida</span>
                <span className="text-[10px] bg-violet-600/30 text-violet-300 font-mono px-1.5 py-0.5 rounded border border-violet-800/40">
                  {settings.optimizeFileSize 
                    ? 'Automático' 
                    : `${Math.round(settings.exportQuality * 100)}%`}
                </span>
              </div>
              <input 
                id="slider-export-quality"
                type="range"
                min="0.80"
                max="1.00"
                step="0.02"
                disabled={settings.optimizeFileSize}
                value={settings.exportQuality || 1.0}
                onChange={(e) => setSettings({...settings, exportQuality: parseFloat(e.target.value)})}
                className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-violet-500 mt-2 disabled:opacity-40"
              />
            </div>
            <p className="text-[10px] text-slate-400 mt-2 leading-relaxed">
              {settings.optimizeFileSize 
                ? "Calidad gestionada automáticamente para obtener el menor peso absoluto libre de pérdidas perceptibles."
                : "Control manual o de prueba. Elige el balance entre calidad de codificación y tamaño de archivo final."}
            </p>
          </div>
        </div>

        {/* Sección: Opciones de Renderizado Adicionales */}
        <div className="mt-6 border-t border-slate-800/80 pt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="flex items-center gap-3 cursor-pointer p-4 bg-slate-900/40 rounded-xl border border-slate-800 hover:border-fuchsia-800/30 transition-all">
            <div className="relative flex items-center justify-center">
              <input 
                type="checkbox" 
                checked={settings.autoEnhance}
                onChange={(e) => setSettings({...settings, autoEnhance: e.target.checked})}
                className="peer sr-only" 
              />
              <div className="w-10 h-5 bg-slate-800 rounded-full peer peer-checked:bg-fuchsia-600 transition-colors"></div>
              <div className="absolute left-1 top-1 w-3 h-3 bg-slate-400 rounded-full peer-checked:translate-x-5 peer-checked:bg-white transition-transform"></div>
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-fuchsia-100">✨ Mejora Automática Global</span>
              <span className="text-[10px] text-slate-400 leading-tight mt-0.5">Incrementa la definición y contraste de todas las imágenes procesadas.</span>
            </div>
          </label>

          <label className="flex items-center gap-3 cursor-pointer p-4 bg-slate-900/40 rounded-xl border border-slate-800 hover:border-violet-800/30 transition-all">
            <div className="relative flex items-center justify-center">
              <input 
                type="checkbox" 
                checked={settings.aestheticNoise}
                onChange={(e) => setSettings({...settings, aestheticNoise: e.target.checked})}
                className="peer sr-only" 
              />
              <div className="w-10 h-5 bg-slate-800 rounded-full peer peer-checked:bg-violet-600 transition-colors"></div>
              <div className="absolute left-1 top-1 w-3 h-3 bg-slate-400 rounded-full peer-checked:translate-x-5 peer-checked:bg-white transition-transform"></div>
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-violet-100">🎨 Inyectar Ruido Estético Sutil</span>
              <span className="text-[10px] text-slate-400 leading-tight mt-0.5">Añade ruido estético moderado para un grano artístico texturizado de apariencia analógica.</span>
            </div>
          </label>
        </div>

        {/* Sección: Pre-procesado Artístico */}
        <div className="mt-6 border-t border-slate-800/80 pt-6">
          <div className="bg-slate-950/40 border border-slate-800/60 rounded-xl p-5 hover:border-violet-800/30 transition-all">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
              <div className="flex items-start gap-3">
                <div className="bg-violet-900/20 text-violet-400 p-2 rounded-lg border border-violet-500/10 mt-0.5">
                  <Paintbrush size={16} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-100 uppercase tracking-wider flex items-center gap-2">
                    Pre-procesado Artístico (Balance de Blancos y Color)
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                    Ajusta la temperatura de color, tinte, contraste y saturación antes del saneado final para darle un acabado espectacular a las ilustraciones.
                  </p>
                </div>
              </div>
              
              {/* Toggle switch */}
              <label className="relative inline-flex items-center cursor-pointer select-none">
                <input 
                  id="checkbox-artistic-preprocess"
                  type="checkbox" 
                  checked={settings.artisticPreprocess || false}
                  onChange={(e) => setSettings({
                    ...settings, 
                    artisticPreprocess: e.target.checked,
                    artisticPreset: e.target.checked ? 'custom' : 'none'
                  })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 peer-checked:after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-violet-600"></div>
                <span className="ml-3 text-xs font-semibold uppercase tracking-wide text-slate-200">
                  {settings.artisticPreprocess ? "Activado" : "Desactivado"}
                </span>
              </label>
            </div>

            {settings.artisticPreprocess && (
              <div className="space-y-4 animate-in fade-in zoom-in-95 duration-200 mt-2">
                {/* Estilos rápidos (Presets) */}
                <div className="bg-slate-900/40 p-3 rounded-lg border border-slate-800/80">
                  <span className="text-[10px] text-violet-400 font-semibold uppercase tracking-wider block mb-2">
                    Estilos Artísticos Rápidos (Presets)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => applyArtisticPreset('anime-vivid')}
                      className={`px-3 py-1.5 rounded text-[11px] font-medium transition-all ${
                        settings.artisticPreset === 'anime-vivid'
                          ? 'bg-fuchsia-600/30 text-fuchsia-300 border border-fuchsia-500/50 shadow-md shadow-fuchsia-950/20'
                          : 'bg-slate-950/60 text-slate-400 hover:text-slate-200 border border-slate-800'
                      }`}
                    >
                      🌈 Anime Vivid
                    </button>
                    <button
                      type="button"
                      onClick={() => applyArtisticPreset('warm-vintage')}
                      className={`px-3 py-1.5 rounded text-[11px] font-medium transition-all ${
                        settings.artisticPreset === 'warm-vintage'
                          ? 'bg-amber-600/30 text-amber-300 border border-amber-500/50 shadow-md shadow-amber-950/20'
                          : 'bg-slate-950/60 text-slate-400 hover:text-slate-200 border border-slate-800'
                      }`}
                    >
                      🪵 Warm Vintage
                    </button>
                    <button
                      type="button"
                      onClick={() => applyArtisticPreset('cool-clean')}
                      className={`px-3 py-1.5 rounded text-[11px] font-medium transition-all ${
                        settings.artisticPreset === 'cool-clean'
                          ? 'bg-sky-600/30 text-sky-300 border border-sky-500/50 shadow-md shadow-sky-950/20'
                          : 'bg-slate-950/60 text-slate-400 hover:text-slate-200 border border-slate-800'
                      }`}
                    >
                      ❄️ Cool Clean
                    </button>
                    <button
                      type="button"
                      onClick={() => applyArtisticPreset('cinematic-shadows')}
                      className={`px-3 py-1.5 rounded text-[11px] font-medium transition-all ${
                        settings.artisticPreset === 'cinematic-shadows'
                          ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/50 shadow-md shadow-indigo-950/20'
                          : 'bg-slate-950/60 text-slate-400 hover:text-slate-200 border border-slate-800'
                      }`}
                    >
                      🎬 Cinematic Shadows
                    </button>
                    <button
                      type="button"
                      onClick={() => applyArtisticPreset('none')}
                      className="px-3 py-1.5 rounded text-[11px] font-medium bg-red-950/30 hover:bg-red-950/50 text-red-400 border border-red-900/30 transition-all ml-auto"
                    >
                      🔄 Resetear Ajustes
                    </button>
                  </div>
                </div>

                {/* Sliders para control fino */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Balance de Blancos: Temperatura */}
                  <div className="bg-slate-900/20 p-3 rounded-lg border border-slate-800/40">
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-[11px] text-slate-300 font-semibold uppercase tracking-wide flex items-center gap-1">
                        🌡️ Temperatura de Color
                      </label>
                      <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                        (settings.artisticTemperature || 0) > 0 
                          ? 'bg-amber-950/40 text-amber-300 border border-amber-900/20' 
                          : (settings.artisticTemperature || 0) < 0 
                            ? 'bg-sky-950/40 text-sky-300 border border-sky-900/20'
                            : 'bg-slate-850 text-slate-400'
                      }`}>
                        {(settings.artisticTemperature || 0) > 0 ? `+${settings.artisticTemperature}` : settings.artisticTemperature}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-50"
                      max="50"
                      value={settings.artisticTemperature || 0}
                      onChange={(e) => setSettings({
                        ...settings,
                        artisticTemperature: parseInt(e.target.value),
                        artisticPreset: 'custom'
                      })}
                      className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-violet-500 mt-2"
                    />
                    <div className="flex justify-between text-[9px] text-slate-500 mt-1 px-1">
                      <span>❄️ Azul (Frío)</span>
                      <span>Neutral</span>
                      <span>🔥 Cálido</span>
                    </div>
                  </div>

                  {/* Balance de Blancos: Tinte */}
                  <div className="bg-slate-900/20 p-3 rounded-lg border border-slate-800/40">
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-[11px] text-slate-300 font-semibold uppercase tracking-wide flex items-center gap-1">
                        🔮 Tinte (Verde / Magenta)
                      </label>
                      <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                        (settings.artisticTint || 0) > 0 
                          ? 'bg-fuchsia-950/40 text-fuchsia-300 border border-fuchsia-900/20' 
                          : (settings.artisticTint || 0) < 0 
                            ? 'bg-emerald-950/40 text-emerald-300 border border-emerald-900/20'
                            : 'bg-slate-850 text-slate-400'
                      }`}>
                        {(settings.artisticTint || 0) > 0 ? `+${settings.artisticTint}` : settings.artisticTint}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-50"
                      max="50"
                      value={settings.artisticTint || 0}
                      onChange={(e) => setSettings({
                        ...settings,
                        artisticTint: parseInt(e.target.value),
                        artisticPreset: 'custom'
                      })}
                      className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-violet-500 mt-2"
                    />
                    <div className="flex justify-between text-[9px] text-slate-500 mt-1 px-1">
                      <span>🍃 Verde</span>
                      <span>Neutral</span>
                      <span>🌸 Magenta</span>
                    </div>
                  </div>

                  {/* Contraste */}
                  <div className="bg-slate-900/20 p-3 rounded-lg border border-slate-800/40">
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-[11px] text-slate-300 font-semibold uppercase tracking-wide">
                        🌓 Contraste
                      </label>
                      <span className="text-[10px] font-mono bg-slate-850 text-slate-300 px-1.5 py-0.5 rounded">
                        {(settings.artisticContrast || 0) > 0 ? `+${settings.artisticContrast}` : settings.artisticContrast}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-50"
                      max="50"
                      value={settings.artisticContrast || 0}
                      onChange={(e) => setSettings({
                        ...settings,
                        artisticContrast: parseInt(e.target.value),
                        artisticPreset: 'custom'
                      })}
                      className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-violet-500 mt-2"
                    />
                    <div className="flex justify-between text-[9px] text-slate-500 mt-1 px-1">
                      <span>Suave</span>
                      <span>Original</span>
                      <span>Fuerte</span>
                    </div>
                  </div>

                  {/* Saturación */}
                  <div className="bg-slate-900/20 p-3 rounded-lg border border-slate-800/40">
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-[11px] text-slate-300 font-semibold uppercase tracking-wide">
                        🎨 Saturación de Color
                      </label>
                      <span className="text-[10px] font-mono bg-slate-850 text-slate-300 px-1.5 py-0.5 rounded">
                        {(settings.artisticSaturation || 0) > 0 ? `+${settings.artisticSaturation}` : settings.artisticSaturation}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-50"
                      max="50"
                      value={settings.artisticSaturation || 0}
                      onChange={(e) => setSettings({
                        ...settings,
                        artisticSaturation: parseInt(e.target.value),
                        artisticPreset: 'custom'
                      })}
                      className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-violet-500 mt-2"
                    />
                    <div className="flex justify-between text-[9px] text-slate-500 mt-1 px-1">
                      <span>B&N</span>
                      <span>Original</span>
                      <span>Intenso</span>
                    </div>
                  </div>

                  {/* Brillo / Exposición */}
                  <div className="bg-slate-900/20 p-3 rounded-lg border border-slate-800/40 md:col-span-2">
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-[11px] text-slate-300 font-semibold uppercase tracking-wide">
                        ☀️ Brillo / Exposición
                      </label>
                      <span className="text-[10px] font-mono bg-slate-850 text-slate-300 px-1.5 py-0.5 rounded">
                        {(settings.artisticBrightness || 0) > 0 ? `+${settings.artisticBrightness}` : settings.artisticBrightness}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-50"
                      max="50"
                      value={settings.artisticBrightness || 0}
                      onChange={(e) => setSettings({
                        ...settings,
                        artisticBrightness: parseInt(e.target.value),
                        artisticPreset: 'custom'
                      })}
                      className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-violet-500 mt-2"
                    />
                    <div className="flex justify-between text-[9px] text-slate-500 mt-1 px-1">
                      <span>Oscuro</span>
                      <span>Original</span>
                      <span>Brillante</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sección: Marca de Agua Visual en la Imagen (Arriba a la Izquierda) */}
        <div className="mt-6 border-t border-slate-800/80 pt-6">
          <div className="bg-slate-950/40 border border-slate-800/60 rounded-xl p-5 hover:border-violet-800/30 transition-all">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
              <div className="flex items-start gap-3">
                <div className="bg-violet-900/20 text-violet-400 p-2 rounded-lg border border-violet-500/10 mt-0.5">
                  <Sparkles size={16} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-100 uppercase tracking-wider flex items-center gap-2">
                    Estampar Marca de Agua de Texto Visible (Estilo Megami Magazine)
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                    Añade un texto o tus redes sociales automáticamente en la esquina seleccionada de todas tus imágenes, o deja que el sistema detecte la esquina menos intrusiva con análisis inteligente de fondo.
                  </p>
                </div>
              </div>
              
              {/* Toggle switch */}
              <label className="relative inline-flex items-center cursor-pointer select-none">
                <input 
                  id="checkbox-add-visual-watermark"
                  type="checkbox" 
                  checked={settings.addVisualWatermark}
                  onChange={(e) => setSettings({...settings, addVisualWatermark: e.target.checked})}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 peer-checked:after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-violet-600"></div>
                <span className="ml-3 text-xs font-semibold uppercase tracking-wide text-slate-200">
                  {settings.addVisualWatermark ? "Activado" : "Desactivado"}
                </span>
              </label>
            </div>

            {settings.addVisualWatermark && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-in fade-in zoom-in-95 duration-205 mt-2">
                {/* Cuadro de texto para la marca de agua */}
                <div className="lg:col-span-8 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-violet-400 font-semibold uppercase tracking-wider">
                      Texto de la Marca de Agua (Admite saltos de línea)
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {settings.visualWatermarkText?.length || 0} caracteres
                    </span>
                  </div>
                  <textarea
                    id="textarea-visual-watermark"
                    value={settings.visualWatermarkText}
                    onChange={(e) => setSettings({...settings, visualWatermarkText: e.target.value})}
                    placeholder="Introduce el texto que deseas estampar...&#13;Ej. Artist: GooddinesAI&#13;Patreon: patreon.com/gooddinesai"
                    rows={3}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg p-3 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-violet-500 resize-none font-mono leading-relaxed"
                  />
                  <div className="flex flex-wrap gap-2 mt-1">
                    <button
                      id="btn-visual-add-all_x"
                      type="button"
                      onClick={() => {
                        const socialsText = `Patreon: patreon.com/gooddinesai\nX/Twitter: https://x.com/GooddinesAI\nPixiv: https://www.pixiv.net/en/users/92558104`;
                        setSettings(prev => ({
                          ...prev,
                          visualWatermarkText: prev.visualWatermarkText 
                            ? `${prev.visualWatermarkText}\n${socialsText}`
                            : socialsText
                        }));
                      }}
                      className="bg-violet-600/20 hover:bg-violet-600/40 border border-violet-500/30 text-violet-350 hover:text-white px-2.5 py-1 rounded text-[10px] font-medium transition-colors"
                    >
                      + Insertar Mis Redes
                    </button>
                    <button
                      id="btn-visual-add-pixiv_x"
                      type="button"
                      onClick={() => {
                        const text = `Pixiv: https://www.pixiv.net/en/users/92558104`;
                        setSettings(prev => ({
                          ...prev,
                          visualWatermarkText: prev.visualWatermarkText ? `${prev.visualWatermarkText}\n${text}` : text
                        }));
                      }}
                      className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white px-2 py-1 rounded text-[10px] transition-colors"
                    >
                      + Pixiv
                    </button>
                    <button
                      id="btn-visual-add-patreon_x"
                      type="button"
                      onClick={() => {
                        const text = `Patreon: patreon.com/gooddinesai`;
                        setSettings(prev => ({
                          ...prev,
                          visualWatermarkText: prev.visualWatermarkText ? `${prev.visualWatermarkText}\n${text}` : text
                        }));
                      }}
                      className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white px-2 py-1 rounded text-[10px] transition-colors"
                    >
                      + Patreon
                    </button>
                    <button
                      id="btn-visual-add-xtwitter_x"
                      type="button"
                      onClick={() => {
                        const text = `X/Twitter: https://x.com/GooddinesAI`;
                        setSettings(prev => ({
                          ...prev,
                          visualWatermarkText: prev.visualWatermarkText ? `${prev.visualWatermarkText}\n${text}` : text
                        }));
                      }}
                      className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white px-2 py-1 rounded text-[10px] transition-colors"
                    >
                      + X/Twitter
                    </button>
                    <button
                      id="btn-visual-clear_x"
                      type="button"
                      onClick={() => {
                        setSettings(prev => ({ ...prev, visualWatermarkText: '' }));
                      }}
                      className="bg-red-950/40 hover:bg-red-900/40 border border-red-900/30 text-red-400 hover:text-red-300 px-2.5 py-1 rounded text-[10px] transition-colors ml-auto flex items-center gap-1"
                    >
                      <Trash2 size={10} />
                      Limpiar
                    </button>
                  </div>
                </div>

                {/* Control de opacidad y previsualización de estilo */}
                <div className="lg:col-span-4 flex flex-col justify-between bg-slate-950/80 border border-slate-850 p-4 rounded-lg">
                  <div>
                    <div className="mb-3">
                      <label className="text-[10px] text-violet-400 font-bold uppercase tracking-wider block mb-1">
                        Posición del Texto
                      </label>
                      <div className="relative">
                        <select
                          id="select-watermark-position"
                          value={settings.visualWatermarkPosition}
                          onChange={(e) => setSettings({...settings, visualWatermarkPosition: e.target.value as any})}
                          className="appearance-none w-full bg-slate-900 border border-slate-700/50 hover:border-violet-500/50 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-violet-500 focus:border-violet-500 font-medium transition-all shadow-sm"
                        >
                          <option value="auto">✨ Automático (Detectar esquina más limpia)</option>
                          <option value="top-left">Arriba a la Izquierda (Estilo Megami)</option>
                          <option value="top-right">Arriba a la Derecha</option>
                          <option value="bottom-left">Abajo a la Izquierda</option>
                          <option value="bottom-right">Abajo a la Derecha</option>
                        </select>
                        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                          <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"/></svg>
                        </div>
                      </div>
                    </div>

                    <div className="mb-3">
                      <label className="text-[10px] text-violet-400 font-bold uppercase tracking-wider block mb-1">
                        Estilo Visual
                      </label>
                      <div className="relative">
                        <select
                          id="select-watermark-style"
                          value={settings.visualWatermarkStyle || 'digital-clean'}
                          onChange={(e) => setSettings({...settings, visualWatermarkStyle: e.target.value as any})}
                          className="appearance-none w-full bg-slate-900 border border-slate-700/50 hover:border-violet-500/50 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-violet-500 focus:border-violet-500 font-medium transition-all shadow-sm"
                        >
                          <option value="digital-clean">Digital Limpio (Megami)</option>
                          <option value="social-pill">Etiqueta Social (Logos + Cápsula)</option>
                          <option value="social-clean">Logos Sociales (Solo Trazo)</option>
                        </select>
                        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                          <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"/></svg>
                        </div>
                      </div>
                    </div>

                    <label className="text-[10px] text-violet-400 font-semibold uppercase tracking-wider block mb-1">
                      Opacidad del Texto ({Math.round(settings.visualWatermarkOpacity * 100)}%)
                    </label>
                    <input
                      id="input-visual-opacity-slider"
                      type="range"
                      min="0.1"
                      max="1.0"
                      step="0.05"
                      value={settings.visualWatermarkOpacity}
                      onChange={(e) => setSettings({...settings, visualWatermarkOpacity: parseFloat(e.target.value)})}
                      className="w-full accent-violet-600 bg-slate-800 h-1 rounded-lg appearance-none cursor-pointer mt-1"
                    />
                    <div className="flex justify-between text-[9px] text-slate-500 font-mono mt-1">
                      <span>Sutil (10%)</span>
                      <span>Sólido (100%)</span>
                    </div>
                  </div>

                  <div className="border-t border-slate-900 pt-3 mt-3">
                    <span className="text-[9px] text-slate-500 font-semibold uppercase tracking-wider block mb-1.5">
                      Vista previa ({settings.visualWatermarkPosition === 'auto' ? 'Automático' : settings.visualWatermarkPosition === 'top-left' ? 'Superior Izq.' : settings.visualWatermarkPosition === 'top-right' ? 'Superior Der.' : settings.visualWatermarkPosition === 'bottom-left' ? 'Inferior Izq.' : 'Inferior Der.'})
                    </span>
                    <div className="bg-slate-900 p-2.5 rounded border border-slate-850 font-mono text-[9px] leading-normal relative overflow-hidden h-24 select-none">
                      {/* Grid background simulation */}
                      <div className="absolute inset-0 bg-[linear-gradient(45deg,#0a0f18_25%,transparent_25%),linear-gradient(-45deg,#0a0f18_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#0a0f18_75%),linear-gradient(-45deg,transparent_75%,#0a0f18_75%)] bg-[size:8px_8px] bg-slate-950 opacity-40"></div>
                      
                      {/* Simulating Megami Magazine Text Overlay drawing */}
                      <div 
                        className={`absolute font-bold z-10 max-w-[90%] ${
                          settings.visualWatermarkPosition === 'top-right' 
                            ? 'top-2 right-2 text-right' 
                            : settings.visualWatermarkPosition === 'bottom-left'
                            ? 'bottom-2 left-2 text-left'
                            : settings.visualWatermarkPosition === 'bottom-right'
                            ? 'bottom-2 right-2 text-right'
                            : 'top-2 left-2 text-left' /* top-left & auto default to top-left preview */
                        }`} 
                        style={{ opacity: settings.visualWatermarkOpacity }}
                      >
                        {settings.visualWatermarkText ? (
                          settings.visualWatermarkText.split('\n').slice(0, 4).map((l, i) => {
                            let isPill = settings.visualWatermarkStyle === 'social-pill';
                            let isClean = settings.visualWatermarkStyle === 'social-clean';
                            let drawSocials = isPill || isClean;
                            
                            let iconType: 'x' | 'patreon' | 'pixiv' | null = null;
                            let displayText = l.trim();
                            if (drawSocials) {
                              const lowerLine = l.toLowerCase();
                              if (lowerLine.includes('twitter') || lowerLine.includes('x.com')) iconType = 'x';
                              else if (lowerLine.includes('patreon')) iconType = 'patreon';
                              else if (lowerLine.includes('pixiv')) iconType = 'pixiv';
                              
                              if (iconType === 'x') {
                                displayText = displayText.replace(/.*(x\.com\/|twitter\.com\/|x\/twitter:\s*|twitter:\s*|x:\s*)/i, '').replace(/\/$/, '').trim();
                              } else if (iconType === 'patreon') {
                                displayText = displayText.replace(/.*(patreon\.com\/|patreon:\s*)/i, '').replace(/\/$/, '').trim();
                              } else if (iconType === 'pixiv') {
                                displayText = displayText.replace(/.*(pixiv\.net\/(?:en\/)?(?:users\/)?|pixiv:\s*)/i, '').replace(/\/$/, '').trim();
                              }
                            }
                            
                            return (
                              <div key={i} className={`flex items-center ${
                                settings.visualWatermarkPosition.includes('right') ? 'justify-end flex-row-reverse' : ''
                              } gap-1.5 ${isPill ? 'mb-2' : 'mb-0.5'} truncate select-none text-[8.5px] ${
                                isPill && iconType ? 'bg-black/65 px-1.5 py-0.5 rounded-full shadow-md' : 'text-white drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.9)]'
                              } ${isClean ? 'drop-shadow-[0_2px_2px_rgba(0,0,0,1)]' : ''}`}>
                                {iconType === 'x' && (
                                  <svg viewBox="0 0 24 24" fill="white" className="w-[8px] h-[8px]">
                                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.008 4.076H5.078z" />
                                  </svg>
                                )}
                                {iconType === 'patreon' && (
                                  <svg viewBox="0 0 24 24" fill="white" className="w-[8px] h-[8px]">
                                    <path d="M15.38 0A8.62 8.62 0 1 0 24 8.62 8.61 8.61 0 0 0 15.38 0zM0 24h5.45V0H0v24z" />
                                  </svg>
                                )}
                                {iconType === 'pixiv' && (
                                  <span className="font-bold text-[8px] tracking-tight text-white mb-[0.5px]">pixiv</span>
                                )}
                                <span className={isPill && iconType ? 'text-white' : 'text-white'}>{displayText || l}</span>
                              </div>
                            );
                          })
                        ) : (
                          <span className="text-slate-600 italic">Sin texto de marca de agua</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Drag & Drop Upload Zone */}
      <div 
        id="dropzone"
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center text-center cursor-pointer select-none transition-all ${
          dragActive 
            ? 'border-violet-500 bg-violet-600/5' 
            : 'border-slate-850 bg-slate-900/40 hover:bg-slate-900/60 hover:border-slate-700'
        }`}
      >
        <div className="bg-slate-900 p-4 rounded-full border border-slate-800 mb-3 text-violet-400 shadow-md">
          <Upload className={`w-6 h-6 ${dragActive ? 'animate-bounce' : ''}`} />
        </div>
        <input 
          id="file-input-manual"
          ref={fileInputRef}
          type="file" 
          multiple 
          accept="image/*" 
          onChange={handleManualUpload}
          className="hidden" 
        />
        <h3 className="font-semibold text-slate-100 text-sm">Arrastra tus archivos de imagen aquí</h3>
        <p className="text-xs text-slate-400 mt-1 max-w-md">
          Soporta formatos PNG, JPEG y WebP. Puedes subir múltiples imágenes simultáneamente para procesarlas en lote.
        </p>
      </div>

      {/* Queue Area */}
      {files.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl" id="queue-box">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/60">
            <h3 className="font-semibold text-slate-100 text-sm flex items-center gap-2">
              <ImageIcon size={16} className="text-slate-400" />
              Cola de Proceso ({files.length} {files.length === 1 ? 'imagen' : 'imágenes'})
            </h3>
            
            <div className="flex items-center gap-2.5">
              {/* Notification Popover Button */}
              <div className="relative">
                <button
                  id="notif-popover-btn"
                  onClick={() => setShowNotifPopover(!showNotifPopover)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-all flex items-center gap-1.5 ${
                    enableAudioNotify || enableDesktopNotify
                      ? 'bg-violet-950/40 border-violet-500/30 text-violet-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                  title="Configurar Notificaciones de finalización"
                >
                  {enableAudioNotify || enableDesktopNotify ? <BellRing size={13} className="text-violet-400 animate-pulse" /> : <Bell size={13} />}
                  <span>Notificaciones</span>
                </button>

                {showNotifPopover && (
                  <div className="absolute right-0 mt-2 w-72 bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-2xl z-30 space-y-3 animate-in fade-in duration-150">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                        <Bell size={13} className="text-violet-400" />
                        Avisos de Saneamiento
                      </h4>
                      <button onClick={() => setShowNotifPopover(false)} className="text-slate-400 hover:text-white">
                        <X size={14} />
                      </button>
                    </div>

                    {/* Audio Chime Toggle */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs text-slate-300">
                        {enableAudioNotify ? <Volume2 size={14} className="text-emerald-400" /> : <VolumeX size={14} className="text-slate-500" />}
                        <span>Sonido de Alarma (Chime)</span>
                      </div>
                      <button
                        onClick={() => setEnableAudioNotify(!enableAudioNotify)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
                          enableAudioNotify ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/30' : 'bg-slate-800 text-slate-500'
                        }`}
                      >
                        {enableAudioNotify ? 'Activado' : 'Desactivado'}
                      </button>
                    </div>

                    {/* Desktop Notification Toggle */}
                    <div className="flex items-center justify-between">
                      <div className="flex flex-col text-xs text-slate-300">
                        <span>Aviso de Escritorio</span>
                        <span className="text-[9px] text-slate-500">
                          {notifPermission === 'granted' ? 'Permiso concedido' : notifPermission === 'denied' ? 'Permiso bloqueado en navegador' : 'Requiere permiso'}
                        </span>
                      </div>
                      <button
                        onClick={handleToggleDesktopNotification}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
                          enableDesktopNotify && notifPermission === 'granted'
                            ? 'bg-violet-600/30 text-violet-300 border border-violet-500/30'
                            : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                        }`}
                      >
                        {enableDesktopNotify && notifPermission === 'granted' ? 'Activado' : 'Activar'}
                      </button>
                    </div>

                    {/* Test Sound Button */}
                    <button
                      onClick={() => playCompletionChime()}
                      className="w-full py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Volume2 size={12} />
                      Probar Tono de Sonido
                    </button>
                  </div>
                )}
              </div>

              <button
                id="clear-queue-btn"
                onClick={clearAllQueue}
                className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-950 text-slate-400 text-xs hover:text-rose-400 hover:border-rose-950/40 transition-colors flex items-center gap-1.5"
                title="Limpiar toda la lista"
              >
                <Trash2 size={13} />
                Limpiar todo
              </button>

              <button
                id="sanitize-all-btn"
                onClick={sanitizeAll}
                disabled={globalProcessing || files.every(f => f.status === 'processed')}
                className="px-4 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:bg-slate-800 disabled:text-slate-500 font-semibold text-xs text-white transition-all shadow-md active:translate-y-0.5 flex items-center gap-1.5"
              >
                {globalProcessing ? <RefreshCw size={13} className="animate-spin text-white" /> : <Sparkles size={13} />}
                Sanear Lote Completo
              </button>
              
              {files.some(f => f.status === 'processed') && (
                <button
                  id="download-zip-btn"
                  onClick={downloadAllAsZip}
                  disabled={zipDownloading}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 font-semibold text-xs text-emerald-50 transition-all shadow-md active:translate-y-0.5 flex items-center gap-1.5"
                >
                  {zipDownloading ? <RefreshCw size={13} className="animate-spin text-white" /> : <FileArchive size={13} />}
                  Descargar todo (.ZIP)
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-800 max-h-[420px] overflow-y-auto pr-0.5 custom-scrollbar">
            {files.map((item, index) => {
              const isProcessing = item.status === 'processing';
              const isProcessed = item.status === 'processed';
              const isFailed = item.status === 'failed';
              const isPending = item.status === 'pending';
              
              const hasAlert = item.metadataCleaned && item.metadataCleaned.length > 0;

              return (
                <div key={item.id} className={`p-4 hover:bg-slate-950/20 transition-all ${isProcessing ? 'bg-violet-950/5' : ''}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    
                    {/* File Thumbnail & details */}
                    <div className="flex items-center gap-3">
                      <div className="relative h-14 w-14 rounded-lg overflow-hidden border border-slate-800 bg-slate-950 flex-shrink-0 group">
                        <img 
                          src={item.originalUrl} 
                          alt="preview" 
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover" 
                        />
                        <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <ImageIcon size={14} className="text-white" />
                        </div>
                      </div>

                      <div className="min-w-0">
                        <h4 className="font-semibold text-xs text-slate-100 truncate max-w-[200px] md:max-w-md" title={item.name}>
                          {item.name}
                        </h4>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] text-slate-500 font-mono">
                            {(item.originalSize / 1024).toFixed(1)} KB
                          </span>
                          
                          {item.width && item.height && (
                            <span className="text-[10px] text-slate-500 font-mono">
                              • {item.width}x{item.height} px
                            </span>
                          )}

                          {isProcessed && item.processedSize && (
                            <span className="text-[10px] text-emerald-500 font-mono flex items-center gap-0.5 font-bold">
                              • Saneado: {(item.processedSize / 1024).toFixed(1)} KB
                            </span>
                          )}
                        </div>
                        
                        {/* Wiped tags indicator */}
                        {hasAlert && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {item.metadataCleaned.map((tag, tIdx) => (
                              <span 
                                key={tIdx} 
                                className={`text-[9px] px-1.5 py-0.5 rounded ${
                                  isProcessed 
                                    ? 'bg-emerald-900/20 text-emerald-400 border border-emerald-950' 
                                    : 'bg-rose-950/20 text-rose-300 border border-rose-950'
                                }`}
                              >
                                {isProcessed ? `Limpio: ${tag}` : `Detectado: ${tag}`}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Operational controls */}
                    <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2 self-start sm:self-auto">
                      <div className="flex items-center gap-2">
                        {/* Interactive metadata checking trigger */}
                        {settings.addVisualWatermark && isPending && (
                          <select
                            value={item.watermarkPositionOverride || settings.visualWatermarkPosition}
                            onChange={(e) => {
                              const newPos = e.target.value as any;
                              setFiles(prev => {
                                const copy = [...prev];
                                copy[index] = { ...copy[index], watermarkPositionOverride: newPos };
                                return copy;
                              });
                            }}
                            className="bg-slate-900 border border-slate-700 rounded px-1.5 py-1.5 text-[10px] text-violet-300 focus:outline-none focus:border-violet-500 max-w-[120px]"
                            title="Posición de marca de agua individual"
                          >
                            <option value="auto">Posición: Auto</option>
                            <option value="top-left">Pos: Sup. Izquierda</option>
                            <option value="top-right">Pos: Sup. Derecha</option>
                            <option value="bottom-left">Pos: Inf. Izquierda</option>
                            <option value="bottom-right">Pos: Inf. Derecha</option>
                          </select>
                        )}
                        <button
                          id={`inspect-btn-${index}`}
                        onClick={() => setSelectedInspectItem(selectedInspectItem?.id === item.id ? null : item)}
                        className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 transition-all ${
                          selectedInspectItem?.id === item.id
                            ? 'bg-violet-600 border-violet-500 text-white'
                            : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                        title="Inspeccionar estructura binaria de metadatos"
                      >
                        <Eye size={13} />
                        Detalles
                      </button>

                      {/* Manual Retoucher trigger */}
                      <button
                        id={`retouch-btn-${index}`}
                        onClick={() => onTriggerVisualRetouch(item.originalBlob as File, index)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-800 bg-slate-950 text-slate-400 text-xs hover:text-violet-400 hover:border-violet-950/60 transition-colors flex items-center gap-1"
                        title="Borrar marcas de agua visuales con pincel de inpainting"
                      >
                        <Sparkles size={11} className="text-violet-400" />
                        Pincel de Retoque
                      </button>
                      </div>

                      {/* Status indicator */}
                      <div className="min-w-[90px] text-right">
                        {isPending && (
                          <span className="text-[10px] bg-slate-800 text-slate-400 border border-slate-700 px-2 py-0.5 rounded-full inline-block">
                            Pendiente
                          </span>
                        )}
                        {isProcessing && (
                          <span className="text-[10px] bg-violet-605 text-violet-400 border border-violet-950 px-2 py-0.5 rounded-full inline-block animate-pulse">
                            Sanando...
                          </span>
                        )}
                        {isFailed && (
                          <span className="text-[10px] bg-rose-500/10 text-rose-400 border border-rose-950 px-2 py-0.5 rounded-full inline-block" title={item.error}>
                            Falló
                          </span>
                        )}
                        {isProcessed && (
                          <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-900/30 px-2 py-0.5 rounded-full inline-block font-medium">
                            ✓ Saneada
                          </span>
                        )}
                      </div>

                      {/* Download Link */}
                      {isProcessed && item.processedUrl && (() => {
                        const blobType = item.processedBlob?.type || item.originalBlob.type;
                        let ext = 'jpg';
                        if (blobType === 'image/png') ext = 'png';
                        else if (blobType === 'image/webp') ext = 'webp';
                        else if (blobType === 'image/jpeg') ext = 'jpg';
                        else ext = item.name.split('.').pop() || 'jpg';

                        return (
                          <div className="flex items-center gap-2">
                            <button
                              id={`reset-item-${index}`}
                              onClick={() => resetItemStatus(index)}
                              className="p-1.5 rounded-lg border border-violet-900/50 bg-violet-950/20 text-violet-400 hover:bg-violet-900/40 hover:text-violet-200 transition-colors"
                              title="Restablecer a la cola para volver a sanar"
                            >
                              <RefreshCw size={13} />
                            </button>
                            <button
                              id={`download-pixiv-item-${index}`}
                              onClick={() => downloadPixivVersion(item)}
                              className="px-2 py-1.5 rounded-lg border border-blue-900/40 bg-blue-950/30 text-blue-400 hover:bg-blue-900/30 hover:text-blue-200 transition-all flex items-center justify-center gap-1"
                              title="Descargar versión de baja resolución optimizada para Pixiv (Mantiene el original exclusivo en Patreon)"
                            >
                              <ImageIcon size={12} />
                              <span className="text-[10px] font-bold text-blue-300">Pixiv</span>
                            </button>
                            <a
                              id={`download-item-${index}`}
                              href={item.processedUrl}
                              download={`${item.name.substring(0, item.name.lastIndexOf('.')) || item.name}.${ext}`}
                              className="p-1.5 rounded-lg bg-emerald-950/30 text-emerald-400 hover:bg-emerald-900/30 hover:text-emerald-200 transition-colors flex items-center gap-1"
                              title="Descargar imagen saneada individualmente (Alta Resolución original)"
                            >
                              <Download size={13} />
                              <span className="text-[10px] font-bold text-emerald-300">HD</span>
                            </a>
                          </div>
                        );
                      })()}

                      {/* Trash action */}
                      <button
                        id={`remove-item-${index}`}
                        onClick={() => removeRowFromQueue(index)}
                        disabled={globalProcessing}
                        className="p-1.5 rounded-lg border border-slate-800 text-slate-500 hover:text-rose-400 hover:bg-slate-950 transition-colors disabled:opacity-30"
                        title="Eliminar de la cola"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                  </div>

                  {/* Metadata inspector expansion */}
                  {selectedInspectItem?.id === item.id && (
                    <div className="mt-4 pt-4 border-t border-slate-800/60 animate-in fade-in slide-in-from-top-3 duration-200">
                      <MetadataInspector imageItem={item} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Instructional / explanatory cards of what the app automatically performs */}
      <div className="bg-slate-900/30 border border-slate-800 p-5 rounded-2xl flex flex-col md:flex-row gap-5 items-start mt-4">
        <div className="bg-violet-605/10 p-3 rounded-xl text-violet-400 border border-violet-900/10 flex-shrink-0">
          <ShieldCheck size={24} />
        </div>
        <div>
          <h4 className="font-semibold text-slate-105 text-sm">¿Cómo protege esta herramienta mi confidencialidad digital?</h4>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
            Cuando diseñas un archivo mediante Inteligencia Artificial (por ejemplo, Midjourney, DALL-E, Adobe Firefly, Bing, Canva), estas plataformas inyectan metadatos específicos de rastreo, códigos XML (XMP Content Credentials) e incluso marcas de agua microscópicas de espectro de fase invisible (como SynthID). Si subes esta imagen directamente a redes o modelos de lenguaje, la detectarán inmediatamente como IA.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3 pt-3 border-t border-slate-800/60">
            <div>
              <span className="font-bold text-violet-400 text-xs block">1. Saneamiento del Lienzo</span>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                Reconstruye el pixelaje renderizándolo primero en un lienzo HTML5 limpio, descartando en su totalidad la estructura técnica anterior de metadatos.
              </p>
            </div>
            <div>
              <span className="font-bold text-violet-400 text-xs block">2. Inyección Analógica</span>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                Reescribe cabeceras COM y bloques de texto en el binario exportado con metatags de cámaras DSLR y tus mensajes de autoría de simulación.
              </p>
            </div>
            <div>
              <span className="font-bold text-violet-400 text-xs block">3. Inmuno-Resampling</span>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                Altera micro-coordinadas en el color (fase de ruido) para que resulte inviable calcular la autocorrelación de las firmas forenses de IA.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Completion Toast Notification */}
      {completionToast?.show && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900/95 border border-emerald-500/40 rounded-2xl p-4 shadow-2xl backdrop-blur-md max-w-sm w-full animate-in slide-in-from-bottom-5 duration-300 flex items-start gap-3">
          <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-xl border border-emerald-500/30 flex-shrink-0">
            <CheckCircle2 size={20} />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              ¡Saneamiento Completado!
              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded font-mono">
                100% Listo
              </span>
            </h4>
            <p className="text-[11px] text-slate-300 mt-1">
              Se han procesado {completionToast.count} {completionToast.count === 1 ? 'imagen' : 'imágenes'} sin metadatos ni marcas invisibles.
            </p>
            <div className="flex items-center gap-2 mt-3">
              <button
                onClick={() => {
                  downloadAllAsZip();
                  setCompletionToast(null);
                }}
                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold transition-all shadow-sm flex items-center gap-1"
              >
                <Download size={12} />
                Descargar ZIP
              </button>
              <button
                onClick={() => setCompletionToast(null)}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px] font-semibold transition-colors"
              >
                Cerrar
              </button>
            </div>
          </div>
          <button
            onClick={() => setCompletionToast(null)}
            className="text-slate-500 hover:text-slate-300 p-0.5"
          >
            <X size={14} />
          </button>
        </div>
      )}

    </div>
  );
}
