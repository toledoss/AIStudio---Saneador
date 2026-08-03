import React, { useState, useEffect } from 'react';
import { 
  Database, 
  Trash2, 
  RotateCcw, 
  Download, 
  Upload, 
  Save, 
  Check, 
  HardDrive, 
  X, 
  Sliders, 
  Sparkles, 
  Layers, 
  FileJson,
  FolderOpen
} from 'lucide-react';
import { SanitizationSettings, ProcessedImage } from '../types';
import { 
  loadPresetProfiles, 
  savePresetProfile, 
  deletePresetProfile, 
  PresetProfile, 
  getStorageEstimateMB, 
  clearCacheDirectory, 
  loadCachedImagesFromDirectory,
  removeImageFromCacheDirectory,
  saveSettings
} from '../utils/storage';

interface CacheDirectoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSettings: SanitizationSettings;
  onApplySettings: (settings: SanitizationSettings) => void;
  activeFiles: ProcessedImage[];
  onRestoreSessionFiles: (files: ProcessedImage[]) => void;
}

export default function CacheDirectoryModal({
  isOpen,
  onClose,
  currentSettings,
  onApplySettings,
  activeFiles,
  onRestoreSessionFiles
}: CacheDirectoryModalProps) {
  const [activeTab, setActiveTab] = useState<'presets' | 'directory' | 'export'>('directory');
  
  // Storage stats
  const [storageInfo, setStorageInfo] = useState<{ usageMB: number; quotaMB: number }>({ usageMB: 0, quotaMB: 0 });
  
  // Presets state
  const [presets, setPresets] = useState<PresetProfile[]>([]);
  const [newPresetName, setNewPresetName] = useState('');
  const [copiedNotification, setCopiedNotification] = useState(false);

  // Cached files in IndexedDB
  const [cachedFiles, setCachedFiles] = useState<ProcessedImage[]>([]);
  const [isLoadingCached, setIsLoadingCached] = useState(false);

  useEffect(() => {
    if (isOpen) {
      refreshData();
    }
  }, [isOpen]);

  const refreshData = async () => {
    const stats = await getStorageEstimateMB();
    setStorageInfo(stats);
    setPresets(loadPresetProfiles());

    setIsLoadingCached(true);
    try {
      const files = await loadCachedImagesFromDirectory();
      setCachedFiles(files);
    } catch (err) {
      console.error('Error loading cached files:', err);
    } finally {
      setIsLoadingCached(false);
    }
  };

  if (!isOpen) return null;

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPresetName.trim()) return;
    const updated = savePresetProfile(newPresetName, currentSettings);
    setPresets(updated);
    setNewPresetName('');
  };

  const handleDeletePreset = (id: string) => {
    const updated = deletePresetProfile(id);
    setPresets(updated);
  };

  const handleLoadPreset = (preset: PresetProfile) => {
    onApplySettings(preset.settings);
    saveSettings(preset.settings);
    setCopiedNotification(true);
    setTimeout(() => setCopiedNotification(false), 2000);
  };

  const handleClearAllCache = async () => {
    if (window.confirm('¿Estás seguro de que deseas vaciar el directorio de archivos en caché del navegador?')) {
      await clearCacheDirectory();
      await refreshData();
    }
  };

  const handleRemoveSingleCached = async (id: string) => {
    await removeImageFromCacheDirectory(id);
    await refreshData();
  };

  const handleRestoreCachedToWorkspace = () => {
    if (cachedFiles.length === 0) return;
    onRestoreSessionFiles(cachedFiles);
    onClose();
  };

  // Export Settings JSON File
  const handleExportConfigJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(currentSettings, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `inkguard_config_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // Import Settings JSON File
  const handleImportConfigJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const imported = JSON.parse(event.target?.result as string);
        if (typeof imported === 'object' && imported !== null) {
          onApplySettings(imported);
          saveSettings(imported);
          alert('¡Configuración importada exitosamente!');
        }
      } catch (err) {
        alert('El archivo JSON no tiene un formato válido de configuración.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-violet-600/20 border border-violet-500/30 text-violet-400">
              <Database size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                Directorio & Caché del Navegador
                <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full font-mono">
                  IndexedDB Local
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Tus archivos, sesiones y presets se guardan localmente en el almacenamiento privado de tu navegador.
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Storage Bar Indicator */}
        <div className="px-6 py-3 bg-slate-950/60 border-b border-slate-800/80 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <HardDrive size={14} className="text-violet-400" />
            <span>Almacenamiento ocupado: <strong className="text-violet-300 font-mono">{storageInfo.usageMB} MB</strong></span>
            {storageInfo.quotaMB > 0 && (
              <span className="text-slate-500 text-[11px]">/ ~{storageInfo.quotaMB} MB disponibles</span>
            )}
          </div>
          <button
            onClick={handleClearAllCache}
            disabled={cachedFiles.length === 0}
            className="text-slate-400 hover:text-rose-400 text-[11px] font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Trash2 size={12} />
            Vaciar Caché
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 bg-slate-900/40 px-6 pt-2 gap-2 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('directory')}
            className={`pb-2 px-3 border-b-2 transition-all flex items-center gap-2 ${
              activeTab === 'directory'
                ? 'border-violet-500 text-violet-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FolderOpen size={14} />
            Archivos en Caché ({cachedFiles.length})
          </button>
          <button
            onClick={() => setActiveTab('presets')}
            className={`pb-2 px-3 border-b-2 transition-all flex items-center gap-2 ${
              activeTab === 'presets'
                ? 'border-violet-500 text-violet-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sliders size={14} />
            Presets Guardados ({presets.length})
          </button>
          <button
            onClick={() => setActiveTab('export')}
            className={`pb-2 px-3 border-b-2 transition-all flex items-center gap-2 ${
              activeTab === 'export'
                ? 'border-violet-500 text-violet-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileJson size={14} />
            Importar / Exportar JSON
          </button>
        </div>

        {/* Body Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          
          {/* TAB 1: CACHED FILES DIRECTORY */}
          {activeTab === 'directory' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                    Directorio de Imágenes en Caché (IndexedDB)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Imágenes procesadas y blobs preservados en memoria local sin caducidad.
                  </p>
                </div>

                {cachedFiles.length > 0 && (
                  <button
                    onClick={handleRestoreCachedToWorkspace}
                    className="px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-xs font-bold transition-all shadow-md flex items-center gap-1.5"
                  >
                    <RotateCcw size={13} />
                    Cargar al Espacio de Trabajo
                  </button>
                )}
              </div>

              {isLoadingCached ? (
                <div className="py-12 text-center text-slate-500 text-xs flex flex-col items-center gap-2">
                  <div className="w-6 h-6 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
                  Cargando directorio local de IndexedDB...
                </div>
              ) : cachedFiles.length === 0 ? (
                <div className="p-8 border border-dashed border-slate-800 rounded-xl text-center bg-slate-950/40 text-slate-400 text-xs">
                  <Layers size={24} className="mx-auto mb-2 text-slate-600" />
                  <p className="font-semibold text-slate-300">No hay archivos guardados en caché actualmente.</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Cada vez que subes y procesas imágenes en el Saneador o en el Protector Anti-Scraping, se guardarán aquí automáticamente.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[320px] overflow-y-auto pr-1">
                  {cachedFiles.map(file => (
                    <div 
                      key={file.id} 
                      className="bg-slate-950/60 border border-slate-800 p-2.5 rounded-xl flex items-center gap-3 group hover:border-slate-700 transition-all"
                    >
                      <div className="w-12 h-12 bg-slate-900 rounded-lg overflow-hidden border border-slate-800 flex-shrink-0 flex items-center justify-center">
                        {file.processedUrl || file.originalUrl ? (
                          <img 
                            src={file.processedUrl || file.originalUrl} 
                            alt={file.name} 
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Layers size={18} className="text-slate-600" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-slate-200 truncate">{file.name}</p>
                        <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5 font-mono">
                          <span>{(file.originalSize / 1024).toFixed(0)} KB</span>
                          {file.processedSize && (
                            <span className="text-emerald-400">➔ {(file.processedSize / 1024).toFixed(0)} KB</span>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => handleRemoveSingleCached(file.id)}
                        className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors opacity-80 group-hover:opacity-100"
                        title="Eliminar de la caché"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: PRESET PROFILES */}
          {activeTab === 'presets' && (
            <div className="space-y-4">
              {/* Add New Preset Form */}
              <form onSubmit={handleSavePreset} className="bg-slate-950/60 border border-slate-800 p-3 rounded-xl flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Nombre de la nueva configuración (ej. Patreon Ultra HD)"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 flex-1 focus:outline-none focus:border-violet-500"
                />
                <button
                  type="submit"
                  disabled={!newPresetName.trim()}
                  className="px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-40 flex items-center gap-1.5"
                >
                  <Save size={13} />
                  Guardar
                </button>
              </form>

              {copiedNotification && (
                <div className="p-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg text-xs flex items-center gap-2">
                  <Check size={14} />
                  <span>Preset aplicado exitosamente a tus ajustes activos.</span>
                </div>
              )}

              {/* Presets List */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  Presets Guardados ({presets.length})
                </h3>

                {presets.length === 0 ? (
                  <div className="p-6 border border-dashed border-slate-800 rounded-xl text-center text-slate-500 text-xs">
                    No tienes presets personalizados guardados aún. Escribe un nombre arriba para guardar tus ajustes actuales.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                    {presets.map((preset) => (
                      <div 
                        key={preset.id} 
                        className="bg-slate-950/60 border border-slate-800 p-3 rounded-xl flex items-center justify-between hover:border-slate-700 transition-all"
                      >
                        <div>
                          <p className="text-xs font-bold text-slate-200">{preset.name}</p>
                          <div className="flex items-center gap-3 text-[10px] text-slate-400 mt-0.5">
                            <span>Formato: <strong className="text-violet-300 font-mono uppercase">{preset.settings.exportFormat}</strong></span>
                            <span>Calidad: <strong className="text-violet-300 font-mono">{Math.round(preset.settings.exportQuality * 100)}%</strong></span>
                            <span>Programa: <strong className="text-violet-300 font-mono">{preset.settings.spoofDevice}</strong></span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleLoadPreset(preset)}
                            className="px-3 py-1 bg-violet-600/30 text-violet-300 border border-violet-500/30 hover:bg-violet-600 hover:text-white rounded-lg text-xs font-bold transition-all"
                          >
                            Cargar
                          </button>
                          <button
                            onClick={() => handleDeletePreset(preset.id)}
                            className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors"
                            title="Borrar preset"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: IMPORT / EXPORT JSON */}
          {activeTab === 'export' && (
            <div className="space-y-4 text-xs">
              <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl space-y-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-violet-600/20 text-violet-400 rounded-lg border border-violet-500/30">
                    <Download size={18} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-200">Exportar Ajustes como JSON</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Descarga un archivo con tus firmas, mensajes de autoría y parámetros para respaldarlo o usarlo en otro navegador.
                    </p>
                    <button
                      onClick={handleExportConfigJSON}
                      className="mt-2.5 px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg font-bold flex items-center gap-1.5 transition-all shadow-sm"
                    >
                      <Download size={13} />
                      Descargar Configuración (.json)
                    </button>
                  </div>
                </div>
              </div>

              <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl space-y-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-indigo-600/20 text-indigo-400 rounded-lg border border-indigo-500/30">
                    <Upload size={18} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-200">Importar Ajustes desde JSON</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Carga un archivo de configuración `.json` descargado previamente para restaurar tus marcas y preferencias al instante.
                    </p>
                    <label className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg font-bold cursor-pointer transition-all border border-slate-700">
                      <Upload size={13} />
                      <span>Seleccionar Archivo JSON</span>
                      <input 
                        type="file" 
                        accept=".json,application/json" 
                        onChange={handleImportConfigJSON} 
                        className="hidden" 
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-950 border-t border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-bold transition-all"
          >
            Cerrar Directorio
          </button>
        </div>

      </div>
    </div>
  );
}
