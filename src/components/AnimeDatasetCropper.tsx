import React, { useState, useRef, useCallback } from 'react';
import { UploadCloud, Image as ImageIcon, Trash2, Download, Maximize, Scissors, Archive, Loader, Settings2 } from 'lucide-react';
import JSZip from 'jszip';

interface DatasetImage {
  id: string;
  file: File;
  url: string;
}

export function AnimeDatasetCropper() {
  const [images, setImages] = useState<DatasetImage[]>([]);
  const [exportRes, setExportRes] = useState<512 | 768 | 1024>(512);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
  }, []);

  const processFiles = (files: FileList | File[]) => {
    const newImages: DatasetImage[] = [];
    Array.from(files).forEach(file => {
      if (file.type.startsWith('image/')) {
        newImages.push({
          id: `${file.name}-${Date.now()}-${Math.random()}`,
          file,
          url: URL.createObjectURL(file)
        });
      }
    });

    if (newImages.length > 0) {
      setImages(prev => [...prev, ...newImages]);
    }
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(e.target.files);
    }
  };

  const removeImage = (id: string) => {
    setImages(prev => {
      const filtered = prev.filter(img => img.id !== id);
      const imgToRemove = prev.find(img => img.id === id);
      if (imgToRemove) {
        URL.revokeObjectURL(imgToRemove.url);
      }
      return filtered;
    });
  };

  const clearAll = () => {
    images.forEach(img => URL.revokeObjectURL(img.url));
    setImages([]);
  };

  const generateZip = async () => {
    if (images.length === 0) return;
    
    setIsExporting(true);
    setExportProgress(0);
    
    try {
      const zip = new JSZip();
      const folder = zip.folder("anime_dataset_cropped");
      
      const canvas = document.createElement('canvas');
      canvas.width = exportRes;
      canvas.height = exportRes;
      const ctx = canvas.getContext('2d');

      if (!ctx || !folder) throw new Error("Could not initialize canvas or zip.");

      for (let i = 0; i < images.length; i++) {
        const imgObj = images[i];
        
        // Cargar la imagen en la memoria
        const img = new Image();
        img.src = imgObj.url;
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
        });

        // Calcular recorte central para "Cover"
        const scale = Math.max(exportRes / img.width, exportRes / img.height);
        const nw = img.width * scale;
        const nh = img.height * scale;
        const ox = (exportRes - nw) / 2;
        const oy = (exportRes - nh) / 2;

        ctx.fillStyle = '#ffffff'; // Fondo blanco puro por defecto si hay transparencia
        ctx.fillRect(0, 0, exportRes, exportRes);
        // Dibujado ultra nítido
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, ox, oy, nw, nh);

        // Convertir el canvas a un Blob JPG para guardar en ZIP
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
        
        if (blob) {
          const fileName = `img_${i.toString().padStart(4, '0')}.jpg`;
          folder.file(fileName, blob);
        }
        
        setExportProgress(Math.round(((i + 1) / images.length) * 100));
      }

      const content = await zip.generateAsync({ type: 'blob' }, (metadata) => {
          // You could use metadata.percent if you tracked zip generation progress separately
      });
      
      const url = URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Dataset_LoRA_x${images.length}_${exportRes}px.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
    } catch (error) {
      console.error("Error generando dataset:", error);
      alert("Hubo un error al generar el ZIP del dataset.");
    } finally {
      setIsExporting(false);
      setExportProgress(0);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabecera / Banner */}
      <div className="bg-slate-900/40 border border-slate-800 p-6 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-6 relative overflow-hidden shadow-lg">
        <div className="absolute top-0 left-0 w-2 h-full bg-violet-500"></div>
        <div className="max-w-2xl flex flex-col gap-2 relative z-10">
          <h2 className="text-lg md:text-xl font-bold text-slate-50 tracking-tight flex items-center gap-2">
            <Scissors size={20} className="text-violet-400" />
            Recortador Masivo para Dataset de Personajes
          </h2>
          <p className="text-xs md:text-sm text-slate-300 leading-relaxed">
            Preparar miles de imágenes para entrenar un modelo (LoRA/Checkpoint) es un proceso tedioso. 
            Sube tu colección de capturas y esta herramienta les aplicará un <strong>recorte central cuadrado automático (Center Crop Cover)</strong> forzado 
            a la resolución exacta requerida por la IA, exportándote un archivo ZIP listo para entrenar.
          </p>
        </div>
      </div>

      {/* Controles y Panel Principal */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        
        {/* Sidebar Configuradora */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-slate-950 border border-slate-850 p-5 rounded-2xl flex flex-col gap-5 sticky top-6">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-800/50">
              <Settings2 size={16} className="text-violet-400" />
              <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Ajustes de Exportación</h3>
            </div>
            
            <div className="space-y-3">
              <label className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold block">Resolución de Entrenamiento</label>
              <div className="flex flex-col gap-2">
                {[
                  { val: 512, label: '512x512px', desc: 'Rápido (SD 1.5)' },
                  { val: 768, label: '768x768px', desc: 'Balanceado' },
                  { val: 1024, label: '1024x1024px', desc: 'HD (SDXL/Pony)' }
                ].map(res => (
                  <button
                    key={res.val}
                    onClick={() => setExportRes(res.val as any)}
                    className={`flex justify-between items-center px-4 py-3 rounded-xl border text-xs font-medium transition-all ${
                      exportRes === res.val 
                        ? 'bg-violet-600/10 border-violet-500 text-violet-300 ring-1 ring-violet-500/50' 
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700 hover:bg-slate-800/50'
                    }`}
                  >
                    <span>{res.label}</span>
                    <span className="text-[10px] opacity-70">{res.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800/50">
              <button
                onClick={generateZip}
                disabled={images.length === 0 || isExporting}
                className={`w-full py-4 rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg ${
                  images.length === 0 || isExporting
                    ? 'bg-slate-800 text-slate-500 cursor-not-allowed border-none' 
                    : 'bg-violet-600 hover:bg-violet-500 text-white shadow-violet-900/20 shadow-xl border border-violet-500 hover:-translate-y-0.5'
                }`}
              >
                {isExporting ? (
                  <>
                    <Loader size={18} className="animate-spin" />
                    Procesando ({exportProgress}%)
                  </>
                ) : (
                  <>
                    <Archive size={18} />
                    Comprimir {images.length > 0 && `(${images.length})`}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Workspace Área */}
        <div className="lg:col-span-3 space-y-4">
          
          {/* Zona de Drop */}
          <div 
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed border-slate-800 hover:border-violet-500/50 bg-slate-900/20 hover:bg-slate-900/40 rounded-2xl p-8 flex flex-col items-center justify-center transition-all cursor-pointer group min-h-[160px]`}
          >
            <div className="bg-slate-950 p-4 rounded-full mb-3 border border-slate-800 group-hover:bg-violet-600/10 group-hover:border-violet-500/30 transition-all">
              <UploadCloud className="text-slate-500 group-hover:text-violet-400" size={24} />
            </div>
            <p className="text-sm text-slate-300 font-medium mb-1">Arrastra tus miles de imágenes aquí</p>
            <p className="text-xs text-slate-500">Haz clic o suelta colecciones enormes para añadirlas rápidamente.</p>
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleFileChange} 
              className="hidden" 
              multiple 
              accept="image/png, image/jpeg, image/webp" 
            />
          </div>

          {/* Grilla de Preview */}
          {images.length > 0 && (
            <div className="bg-slate-950 border border-slate-850 rounded-2xl p-4 md:p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <ImageIcon size={16} className="text-violet-400" />
                  <h3 className="text-sm font-bold text-slate-200">Previsualización del Recorte Cuadrado (Center Crop)</h3>
                  <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full ml-2">
                    {images.length} imágenes
                  </span>
                </div>
                <button 
                  onClick={clearAll}
                  className="text-[10px] text-red-400 hover:text-red-300 uppercase tracking-widest font-bold flex items-center gap-1 bg-red-400/10 hover:bg-red-400/20 px-3 py-1.5 rounded-md transition-all"
                >
                  <Trash2 size={12} />
                  Limpiar Todo
                </button>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3">
                {images.map(img => (
                  <div key={img.id} className="relative group aspect-square bg-slate-900 rounded-lg overflow-hidden border border-slate-800">
                    {/* Esta clase object-cover en un aspect-square simula visualmente el Center Crop que haremos en el Canvas */}
                    <img 
                      src={img.url} 
                      alt="Crop preview" 
                      className="w-full h-full object-cover"
                    />
                    
                    {/* Hover Overlay */}
                    <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center p-2 backdrop-blur-sm">
                      <button 
                        onClick={(e) => { e.stopPropagation(); removeImage(img.id); }}
                        className="bg-red-500/80 p-2 rounded-full text-white hover:bg-red-500 hover:scale-110 transition-all shadow-lg"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
      
    </div>
  );
}
