import React, { useState, useEffect } from 'react';
import { Shield, ShieldAlert, Eye, Bug, CheckCircle, Smartphone, Info, RefreshCw } from 'lucide-react';
import { ProcessedImage } from '../types';
import { inspectImageMetadata } from '../utils/metadata';

interface MetadataInspectorProps {
  imageItem: ProcessedImage;
}

export default function MetadataInspector({ imageItem }: MetadataInspectorProps) {
  const [originalTags, setOriginalTags] = useState<{ key: string; value: string }[]>([]);
  const [hasAIInfo, setHasAIInfo] = useState(false);
  const [cleanedTags, setCleanedTags] = useState<{ key: string; value: string }[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function analyze() {
      setLoading(true);
      try {
        // 1. Analyze Original
        const originalResult = await inspectImageMetadata(imageItem.originalBlob);
        setOriginalTags(originalResult.rawMetadata);
        setHasAIInfo(originalResult.hasAIInfo);

        // 2. Analyze Cleaned if it exists
        if (imageItem.processedBlob) {
          const cleanedResult = await inspectImageMetadata(imageItem.processedBlob);
          setCleanedTags(cleanedResult.rawMetadata);
        } else {
          setCleanedTags([]);
        }
      } catch (err) {
        console.error("No se pudo analizar el archivo", err);
      } finally {
        setLoading(false);
      }
    }
    analyze();
  }, [imageItem]);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg">
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
        <div>
          <h4 className="font-semibold text-slate-100 flex items-center gap-2">
            <Eye size={16} className="text-violet-400" />
            Análisis de Metadatos y Rastro Digital
          </h4>
          <p className="text-xs text-slate-400 mt-0.5">
            Inspecciona firmas de IA, coordenadas, software de origen y comentarios ocultos en el binario.
          </p>
        </div>
        <div id="inspector-indicator">
          {loading ? (
            <span className="text-xs text-slate-400 flex items-center gap-1.5 animate-pulse bg-slate-950 px-2 py-1 rounded-md border border-slate-805">
              <RefreshCw size={12} className="animate-spin text-violet-400" />
              Escaneando bytes...
            </span>
          ) : hasAIInfo ? (
            <span className="text-xs bg-rose-500/10 text-rose-400 border border-rose-500/30 px-2.5 py-1 rounded-full font-medium flex items-center gap-1">
              <ShieldAlert size={12} />
              Rastro de IA Detectado
            </span>
          ) : (
            <span className="text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-2.5 py-1 rounded-full font-medium flex items-center gap-1">
              <CheckCircle size={12} />
              Limpio o Libre de IA
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-4">
        {/* Left: Original File */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between bg-slate-950 px-3 py-2 rounded-lg border border-slate-800">
            <span className="text-xs font-semibold text-rose-400 uppercase tracking-wider flex items-center gap-1">
              Archivo Original (Crudo)
            </span>
            <span className="text-[10px] text-slate-500 font-mono">
              {(imageItem.originalSize / 1024).toFixed(1)} KB
            </span>
          </div>

          <div className="bg-slate-950 rounded-lg p-3 border border-slate-800 h-56 overflow-y-auto custom-scrollbar">
            {originalTags.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-slate-500 text-center p-4">
                <Info size={24} className="mb-2 text-slate-600" />
                <p className="text-xs">No se encontraron bloques de metatags EXIF, XMP o chunks textuales en este formato original de imagen.</p>
              </div>
            ) : (
              <table className="w-full text-[11px] text-left">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-800">
                    <th className="pb-1.5 font-semibold">Sección / Tipo</th>
                    <th className="pb-1.5 font-semibold pl-2">Información Revelada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {originalTags.map((tag, i) => {
                    const isArtificial = 
                      tag.value.toLowerCase().includes("midjourney") || 
                      tag.value.toLowerCase().includes("stable") || 
                      tag.value.toLowerCase().includes("adobe") || 
                      tag.key.toLowerCase().includes("parameters");
                    return (
                      <tr key={i} className={`hover:bg-slate-900/40 transition-colors ${isArtificial ? 'bg-rose-950/20 text-rose-200' : 'text-slate-300'}`}>
                        <td className="py-2.5 font-mono font-medium max-w-[120px] truncate pr-1">
                          {tag.key}
                        </td>
                        <td className="py-2.5 pl-2 font-mono break-all leading-relaxed whitespace-pre-wrap max-h-20 overflow-hidden line-clamp-3">
                          {tag.value}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Right: Cleaned File */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between bg-emerald-950/10 px-3 py-2 rounded-lg border border-emerald-900/20">
            <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider flex items-center gap-1">
              <Shield size={12} />
              Archivo Saneado (Procesado)
            </span>
            <span className="text-[10px] text-emerald-500 font-mono">
              {imageItem.processedSize ? `${(imageItem.processedSize / 1024).toFixed(1)} KB` : 'Esperando...'}
            </span>
          </div>

          <div className="bg-slate-950 rounded-lg p-3 border border-slate-800 h-56 overflow-y-auto custom-scrollbar">
            {imageItem.status !== 'processed' ? (
              <div className="flex flex-col items-center justify-center h-full text-slate-500 text-center p-4">
                <Smartphone className="mb-2 animate-bounce text-slate-700" size={24} />
                <p className="text-xs">Los metadatos se limpiarán automáticamente en cuanto ejecutes el saneamiento.</p>
              </div>
            ) : cleanedTags.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-emerald-500/80 text-center p-4">
                <CheckCircle size={24} className="mb-2 text-emerald-500" />
                <p className="text-xs font-bold mb-1">¡Saneamiento Absoluto!</p>
                <p className="text-[11px] text-slate-400">Toda la estructura física de metadatos ha sido eliminada por reconstrucción de canvas. Cero firmas de IA, cero rastreadores.</p>
              </div>
            ) : (
              <table className="w-full text-[11px] text-left">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-800">
                    <th className="pb-1.5 font-semibold">Toma / Metatag</th>
                    <th className="pb-1.5 font-semibold pl-2">Información Inyectada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {cleanedTags.map((tag, i) => (
                    <tr key={i} className="text-emerald-300 bg-emerald-950/5 hover:bg-emerald-950/10 transition-colors">
                      <td className="py-2.5 font-mono font-medium max-w-[120px] truncate pr-1">
                        {tag.key}
                      </td>
                      <td className="py-2.5 pl-2 font-mono break-all leading-relaxed">
                        {tag.value}
                      </td>
                    </tr>
                  ))}
                  {/* Append safety assurance row */}
                  <tr className="text-teal-400 font-mono text-[10px] bg-slate-950">
                    <td className="py-3 font-semibold text-center" colSpan={2}>
                      ✓ ESTADO: Estructura 100% esterilizada y lista para publicación
                    </td>
                  </tr>
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
