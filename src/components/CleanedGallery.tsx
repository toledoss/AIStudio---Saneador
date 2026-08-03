import React, { useState } from 'react';
import { 
  Download, 
  Trash2, 
  Check, 
  CheckSquare, 
  Square, 
  Eye, 
  Maximize2, 
  X, 
  Info, 
  FileArchive, 
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Calendar,
  Camera
} from 'lucide-react';
import { ProcessedImage } from '../types';
import JSZip from 'jszip';

interface CleanedGalleryProps {
  files: ProcessedImage[];
  onRemove: (id: string) => void;
}

export default function CleanedGallery({ files, onRemove }: CleanedGalleryProps) {
  // Filter only processed images
  const cleanedFiles = files.filter(f => f.status === 'processed' && f.processedUrl);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Toggle selection for a single image
  const toggleSelection = (id: string, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  // Select all or deselect all
  const toggleSelectAll = () => {
    if (selectedIds.length === cleanedFiles.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(cleanedFiles.map(f => f.id));
    }
  };

  // Download selected as ZIP or individually
  const downloadSelected = async () => {
    const toDownload = cleanedFiles.filter(f => selectedIds.includes(f.id));
    if (toDownload.length === 0) return;

    if (toDownload.length === 1) {
      // Direct anchor download
      const img = toDownload[0];
      const link = document.createElement('a');
      link.href = img.processedUrl!;
      link.download = `saneada_${img.name}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      // Package into ZIP
      const zip = new JSZip();
      toDownload.forEach(img => {
        const ext = img.originalBlob.type === 'image/png' ? 'png' : 'jpg';
        const baseName = img.name.substring(0, img.name.lastIndexOf('.')) || img.name;
        const outName = `${baseName}_saneada.${ext}`;
        zip.file(outName, img.processedBlob!);
      });

      try {
        const content = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(content);
        const link = document.createElement('a');
        link.href = url;
        link.download = `galeria_saneada_${Date.now()}.zip`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } catch (err) {
        console.error("No se pudo generar el ZIP", err);
      }
    }
  };

  // Remove selected items
  const removeSelected = () => {
    selectedIds.forEach(id => {
      onRemove(id);
    });
    setSelectedIds([]);
  };

  // Lightbox handlers
  const openLightbox = (index: number) => {
    setLightboxIndex(index);
  };

  const closeLightbox = () => {
    setLightboxIndex(null);
  };

  const nextLightbox = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (lightboxIndex === null) return;
    setLightboxIndex((lightboxIndex + 1) % cleanedFiles.length);
  };

  const prevLightbox = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (lightboxIndex === null) return;
    setLightboxIndex((lightboxIndex - 1 + cleanedFiles.length) % cleanedFiles.length);
  };

  if (cleanedFiles.length === 0) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center flex flex-col items-center justify-center max-w-lg mx-auto" id="gallery-empty-state">
        <div className="bg-slate-950 p-4 rounded-full text-slate-600 mb-4 border border-slate-850">
          <ImageIcon size={32} />
        </div>
        <h3 className="text-slate-200 font-semibold mb-1.5 text-sm uppercase tracking-wider">La Galería está vacía</h3>
        <p className="text-xs text-slate-400 leading-relaxed mb-6">
          Sube tus imágenes en la pestaña del "Saneador", aplica los filtros y, una vez que el estado de tus archivos sea "Saneada", aparecerán automáticamente aquí listos para su previsualización colectiva y descarga.
        </p>
      </div>
    );
  }

  const activeLightboxImage = lightboxIndex !== null ? cleanedFiles[lightboxIndex] : null;

  return (
    <div className="flex flex-col gap-6" id="cleaned-gallery-section">
      
      {/* Gallery Operations Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900 border border-slate-800 px-6 py-4 rounded-2xl shadow-md">
        <div className="flex items-center gap-3">
          <button
            id="gallery-select-all"
            onClick={toggleSelectAll}
            className="flex items-center gap-2 p-1.5 px-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300 hover:text-white hover:border-slate-700 transition"
          >
            {selectedIds.length === cleanedFiles.length ? (
              <>
                <CheckSquare size={14} className="text-violet-400" />
                Deseleccionar todo
              </>
            ) : (
              <>
                <Square size={14} />
                Seleccionar todo ({cleanedFiles.length})
              </>
            )}
          </button>

          {selectedIds.length > 0 && (
            <span className="text-[11px] font-mono text-violet-400 bg-violet-950/40 px-2.5 py-1 rounded-full border border-violet-900/30">
              {selectedIds.length} seleccionadas
            </span>
          )}
        </div>

        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 w-full sm:w-auto self-stretch sm:self-auto">
            <button
              id="gallery-download-selected"
              onClick={downloadSelected}
              className="flex-1 sm:flex-none py-1.5 px-4 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 bg-emerald-600 text-emerald-50 hover:bg-emerald-500 transition-all shadow-md"
            >
              <Download size={13} />
              Descargar {selectedIds.length === 1 ? 'Imagen' : `Seleccionadas (${selectedIds.length})`}
            </button>

            <button
              id="gallery-remove-selected"
              onClick={removeSelected}
              className="py-1.5 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 bg-slate-950 border border-slate-850 hover:bg-rose-950/40 hover:border-rose-900/40 text-rose-400 transition"
              title="Quitar de la galería"
            >
              <Trash2 size={13} />
            </button>
          </div>
        )}
      </div>

      {/* Grid Display of sanitised items */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5" id="gallery-grid">
        {cleanedFiles.map((item, idx) => {
          const isSelected = selectedIds.includes(item.id);
          const sizeSavedPerc = item.processedSize 
            ? Math.round(((item.originalSize - item.processedSize) / item.originalSize) * 100)
            : 0;

          return (
            <div 
              key={item.id}
              onClick={() => toggleSelection(item.id)}
              className={`group relative bg-slate-900 border rounded-2xl overflow-hidden cursor-pointer select-none transition-all duration-300 transform hover:-translate-y-1 hover:shadow-xl ${
                isSelected 
                  ? 'border-violet-500 shadow-violet-950/10 ring-2 ring-violet-500/20' 
                  : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              {/* Aspect Ratio Box / Cleaned preview */}
              <div className="relative aspect-square w-full bg-slate-950 overflow-hidden">
                <img 
                  src={item.processedUrl} 
                  alt="Saneamiento"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                
                {/* Visual grid utilities / Hover elements */}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-3.5 flex flex-col justify-between">
                  {/* Select Checkbox at top */}
                  <div className="flex justify-between items-start">
                    <button
                      type="button"
                      onClick={(e) => toggleSelection(item.id, e)}
                      className={`h-5 w-5 rounded-md flex items-center justify-center border transition-all ${
                        isSelected 
                          ? 'bg-violet-605 border-violet-500 text-white' 
                          : 'bg-slate-950/80 border-slate-700 text-slate-400'
                      }`}
                    >
                      {isSelected ? <Check size={12} /> : null}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openLightbox(idx);
                      }}
                      className="p-1.5 rounded-lg bg-slate-950/80 border border-slate-700 hover:bg-slate-900 text-slate-300 hover:text-white transition"
                      title="Ampliar Imagen"
                    >
                      <Maximize2 size={12} />
                    </button>
                  </div>

                  {/* Operational Tags */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[10px] font-mono text-slate-400 truncate font-semibold block bg-slate-950/70 px-2 py-1 rounded border border-slate-800 backdrop-blur-sm">
                      {item.name}
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[9px] font-bold text-emerald-400 bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-900/30 backdrop-blur-sm">
                        ✓ Saneada
                      </span>
                      {sizeSavedPerc > 0 && (
                        <span className="text-[9px] font-mono text-teal-400 bg-teal-950/40 px-1.5 py-0.5 rounded border border-teal-900/10">
                          -{sizeSavedPerc}% de peso
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Non-hover selection marker indicator */}
                {isSelected && (
                  <div className="absolute top-2.5 left-2.5 h-6 w-6 rounded-full bg-violet-600 text-white border border-violet-400 shadow flex items-center justify-center z-10 animate-in zoom-in">
                    <Check size={14} />
                  </div>
                )}
              </div>

              {/* Bottom Card summary details */}
              <div className="p-3.5 border-t border-slate-850 bg-slate-900/50">
                <span className="text-[11px] font-medium text-slate-300 block truncate" title={item.name}>
                  {item.name}
                </span>
                
                <div className="flex items-center justify-between gap-1.5 mt-2">
                  <span className="text-[10px] font-mono text-slate-500">
                    {item.processedSize ? `${(item.processedSize / 1024).toFixed(1)} KB` : '...'}
                  </span>

                  <div className="flex gap-1">
                    <a
                      id={`gallery-item-dl-${idx}`}
                      href={item.processedUrl}
                      download={`saneada_${item.name}`}
                      onClick={(e) => e.stopPropagation()}
                      className="p-1 rounded bg-slate-950 hover:bg-slate-800 text-slate-405 hover:text-emerald-400 border border-slate-800 transition"
                      title="Descargar esta imagen"
                    >
                      <Download size={11} />
                    </a>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove(item.id);
                      }}
                      className="p-1 rounded bg-slate-950 hover:bg-slate-800 hover:text-rose-400 border border-slate-800 transition"
                      title="Eliminar de la cuadrícula"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              </div>

            </div>
          );
        })}
      </div>

      {/* Lightbox / Immersive Full-Screen Previews */}
      {lightboxIndex !== null && activeLightboxImage && (
        <div 
          onClick={closeLightbox}
          className="fixed inset-0 z-50 bg-slate-950/98 backdrop-blur-lg flex items-center justify-center p-4 md:p-8 animate-in fade-in"
          id="lightbox-container"
        >
          {/* Close trigger button */}
          <button
            onClick={closeLightbox}
            className="absolute top-4 right-4 p-3 bg-slate-900 border border-slate-800 rounded-full hover:bg-slate-805 text-slate-300 hover:text-white transition z-50 shadow-xl"
            title="Cerrar modal"
          >
            <X size={20} />
          </button>

          {/* Quick navigation helpers */}
          {cleanedFiles.length > 1 && (
            <>
              <button
                onClick={prevLightbox}
                className="absolute left-4 p-3 bg-slate-900/60 border border-slate-800/60 rounded-full hover:bg-slate-800 text-slate-300 hover:text-white transition z-10 shadow-xl"
              >
                <ChevronLeft size={24} />
              </button>
              <button
                onClick={nextLightbox}
                className="absolute right-4 p-3 bg-slate-900/60 border border-slate-800/60 rounded-full hover:bg-slate-800 text-slate-300 hover:text-white transition z-10 shadow-xl"
              >
                <ChevronRight size={24} />
              </button>
            </>
          )}

          {/* Core visual workspace comparison grid */}
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl bg-slate-900 border border-slate-800 rounded-2xl flex flex-col md:flex-row overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-200"
          >
            {/* Visual Screen on Left */}
            <div className="flex-1 bg-slate-950 flex items-center justify-center p-4 border-b md:border-b-0 md:border-r border-slate-850 select-none">
              <img 
                src={activeLightboxImage.processedUrl} 
                alt="Detalle de Saneamiento"
                referrerPolicy="no-referrer"
                className="max-h-[60vh] max-w-full object-contain rounded shadow-lg" 
              />
            </div>

            {/* Analysis details on Right */}
            <div className="w-full md:w-[360px] p-6 flex flex-col justify-between gap-6 bg-slate-900/60 backdrop-blur-md">
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="text-emerald-400" size={18} />
                  <span className="text-xs uppercase font-extrabold tracking-widest text-emerald-400">Reporte de Saneamiento</span>
                </div>

                <div>
                  <h4 className="font-bold text-slate-100 text-sm leading-tight break-words max-w-full">
                    {activeLightboxImage.name}
                  </h4>
                  <p className="text-[10px] text-slate-500 font-mono mt-1">ID: {activeLightboxImage.id}</p>
                </div>

                {/* Compare metadata cards */}
                <div className="flex flex-col gap-2 bg-slate-950 p-4 rounded-xl border border-slate-850">
                  <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-850">
                    <span className="text-slate-400">Dimensión original:</span>
                    <span className="font-mono text-slate-205 font-medium">
                      {activeLightboxImage.width && activeLightboxImage.height 
                        ? `${activeLightboxImage.width}x${activeLightboxImage.height} px` 
                        : 'No registrado'}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs pt-1">
                    <span className="text-slate-400">Peso Original:</span>
                    <span className="font-mono text-rose-450 font-semibold line-through">
                      {(activeLightboxImage.originalSize / 1024).toFixed(1)} KB
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-400">Peso Saneado:</span>
                    <span className="font-mono text-emerald-400 font-bold">
                      {activeLightboxImage.processedSize 
                        ? `${(activeLightboxImage.processedSize / 1024).toFixed(1)} KB` 
                        : 'Esp.'}
                    </span>
                  </div>
                </div>

                {/* Spoofed indicators */}
                <div className="flex flex-col gap-1.5 text-xs">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Camera size={13} className="text-violet-400" />
                    Simulador Analógico Exif Activo
                  </span>
                  
                  {activeLightboxImage.metadataCleaned && activeLightboxImage.metadataCleaned.length > 0 ? (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {activeLightboxImage.metadataCleaned.map((tag, tIdx) => (
                        <span key={tIdx} className="text-[9px] bg-emerald-950/40 text-emerald-300 border border-emerald-900/30 px-2 py-0.5 rounded font-mono">
                          ✓ Excluido: {tag}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-500 leading-relaxed italic">
                      Todos los metadatos y firmas ocultas han sido eliminados por reconstrucción de canvas.
                    </p>
                  )}
                </div>
              </div>

              {/* Action operations */}
              <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-slate-850">
                <a
                  id="lightbox-download-action"
                  href={activeLightboxImage.processedUrl}
                  download={`saneada_${activeLightboxImage.name}`}
                  className="w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white transition-all shadow-md"
                >
                  <Download size={14} />
                  Descargar Imagen Saneada
                </a>

                <button
                  type="button"
                  onClick={() => {
                    toggleSelection(activeLightboxImage.id);
                  }}
                  className={`w-full py-2 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border transition ${
                    selectedIds.includes(activeLightboxImage.id)
                      ? 'bg-violet-650 border-violet-500 text-white'
                      : 'bg-slate-950 border-slate-850 hover:bg-slate-800 text-slate-300'
                  }`}
                >
                  <CheckSquare size={13} />
                  {selectedIds.includes(activeLightboxImage.id) ? 'Seleccionado en lote' : 'Seleccionar para lote'}
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
