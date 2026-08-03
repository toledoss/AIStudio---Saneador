import React, { useState, useEffect } from 'react';
import { ShieldCheck, Lock, Sparkles, Layers, Sliders, Trash2, Eye, Cpu, Image as ImageIcon, PenTool, Database, FolderOpen, Upload, Download, Share2, Shield, Users } from 'lucide-react';
import { ProcessedImage, SanitizationSettings } from './types';
import BatchProcessor from './components/BatchProcessor';
import WatermarkEraser from './components/WatermarkEraser';
import CleanedGallery from './components/CleanedGallery';
import ImageNotepadInspector from './components/ImageNotepadInspector';
import UnifiedStudioEditor from './components/UnifiedStudioEditor';
import { AnimeDatasetCropper } from './components/AnimeDatasetCropper';
import { WatermarkStudio } from './components/WatermarkStudio';
import { PixivNoiseGenerator } from './components/PixivNoiseGenerator';
import CacheDirectoryModal from './components/CacheDirectoryModal';
import MultiPlatformPublisher from './components/MultiPlatformPublisher';
import AIProtectionModule from './components/AIProtectionModule';
import PatreonCollectionManager from './components/PatreonCollectionManager';
import { loadSavedSettings, loadSavedTab, saveActiveTab, loadCachedImagesFromDirectory, saveSettings, DEFAULT_SETTINGS } from './utils/storage';

export default function App() {
  // Navigation states
  const [activeVisualRetouch, setActiveVisualRetouch] = useState<{ file: File; index: number } | null>(null);
  const [retouchedItem, setRetouchedItem] = useState<{ index: number; file: File } | null>(null);
  const [activeTab, setActiveTabState] = useState<'processor' | 'gallery' | 'inspector' | 'editor' | 'dataset' | 'watermark' | 'noise' | 'publisher' | 'protection' | 'patreon'>(
    () => {
      const saved = loadSavedTab();
      if (saved === 'compositor' || saved === 'manga' || saved === 'editor') return 'editor';
      return (saved as any) || 'processor';
    }
  );
  
  // Cache Directory Modal State
  const [isCacheModalOpen, setIsCacheModalOpen] = useState(false);
  const [appSettings, setAppSettings] = useState<SanitizationSettings>(() => loadSavedSettings());

  // Keep files state at the App level to preserve files across transitions
  const [files, setFiles] = useState<ProcessedImage[]>([]);

  // Load cached session files from browser IndexedDB directory on mount if empty
  useEffect(() => {
    async function restoreCachedDirectory() {
      try {
        const cached = await loadCachedImagesFromDirectory();
        if (cached && cached.length > 0 && files.length === 0) {
          setFiles(cached);
        }
      } catch (err) {
        console.warn('Could not restore cached directory on mount:', err);
      }
    }
    restoreCachedDirectory();
  }, []);

  const setActiveTab = (tab: 'processor' | 'gallery' | 'inspector' | 'editor' | 'dataset' | 'watermark' | 'noise' | 'publisher' | 'protection' | 'patreon') => {
    setActiveTabState(tab);
    saveActiveTab(tab);
  };

  const handleApplySettings = (newSettings: SanitizationSettings) => {
    setAppSettings(newSettings);
    saveSettings(newSettings);
  };

  const handleRestoreSessionFiles = (restoredFiles: ProcessedImage[]) => {
    setFiles(restoredFiles);
  };

  // Callback from batch item clicking on visual retouch
  const handleTriggerVisualRetouch = (file: File, index: number) => {
    setActiveVisualRetouch({ file, index });
  };

  const handleSaveVisualRetouch = (cleanedFile: File) => {
    if (activeVisualRetouch) {
      setRetouchedItem({
        index: activeVisualRetouch.index,
        file: cleanedFile
      });
      setActiveVisualRetouch(null);
    }
  };

  const handleRemoveImage = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  const processedCount = files.filter(f => f.status === 'processed').length;

  // Scroll to top on tab change
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab, activeVisualRetouch]);

  return (
    <div className="bg-slate-950 min-h-screen text-slate-100 font-sans selection:bg-violet-500/30 selection:text-violet-200 relative overflow-x-hidden">
      
      {/* Animated Orbs Background - HYPERLAND STYLE */}
      <div className="orb orb-1"></div>
      <div className="orb orb-2"></div>
      <div className="orb orb-3"></div>
      <div className="orb orb-4"></div>

      {/* Floating Action Buttons (FAB) */}
      <div className="fab-container">
        <button 
          className="fab-button tooltip-glass fade-in"
          data-tooltip="Subir Imágenes"
          onClick={() => document.getElementById('batch-file-input')?.click()}
          aria-label="Subir imágenes"
        >
          <Upload size={24} />
        </button>
        <button 
          className="fab-button tooltip-glass fade-in"
          data-tooltip="Procesar Todo"
          onClick={() => document.querySelector('#process-all-btn')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))}
          aria-label="Procesar todas las imágenes"
          style={{ animationDelay: '0.5s' }}
        >
          <Sparkles size={24} />
        </button>
        <button 
          className="fab-button tooltip-glass fade-in"
          data-tooltip="Descargar Todo"
          onClick={() => document.querySelector('#download-zip-btn')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))}
          aria-label="Descargar todas las imágenes"
          style={{ animationDelay: '1s' }}
        >
          <Download size={24} />
        </button>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8 relative z-10">
        
        {/* Navigation / Header - GLASS PANEL */}
        <header className="glass-panel flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10 pb-6 select-none fade-in">
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-tr from-violet-650 via-indigo-600 to-indigo-400 p-2.5 rounded-xl shadow-lg border border-violet-500/20 animate-pulse">
              <ShieldCheck className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-100 tracking-tight">
                  Saneador Pro AI - Hyperland Edition
                </h1>
                <span className="badge-glass badge-glass-success">
                  Anti-IA Forense
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Elimina rastros de IA, inyecta metadatos reales y protege tu autoría digital.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsCacheModalOpen(true)}
              className="btn-glass flex items-center gap-2 group"
            >
              <Database size={15} className="text-violet-400 group-hover:rotate-12 transition-transform" />
              <span>Directorio Caché</span>
            </button>

            <div className="flex items-center gap-1.5 text-xs text-slate-400 bg-slate-900/50 backdrop-blur-sm px-3 py-2 rounded-xl border border-slate-800">
              <Lock size={12} className="text-emerald-400" />
              <span>100% Local</span>
            </div>
          </div>
        </header>

        {/* Dashboard Content */}
        {activeVisualRetouch ? (
          /* View 1: Visual Retouch Brush */
          <div className="animate-in fade-in zoom-in-95 duration-250">
            <WatermarkEraser 
              imageFile={activeVisualRetouch.file}
              onSave={handleSaveVisualRetouch}
              onCancel={() => setActiveVisualRetouch(null)}
            />
          </div>
        ) : (
          /* View 2: Main Workspace with Tabs */
          <div className="flex flex-col gap-8 animate-in fade-in slide-in-from-bottom-4 duration-300">
            
            {/* View Switching Header Navigation Menu */}
            <div className="flex items-center justify-between border-b border-slate-900 pb-2">
              <div className="flex flex-wrap items-center gap-2 bg-slate-900 p-1.5 rounded-xl border border-slate-800">
                <button
                  id="tab-processor-btn"
                  onClick={() => setActiveTab('processor')}
                  className={`py-2 px-4 rounded-lg font-semibold text-xs transition-all flex items-center gap-2 ${
                    activeTab === 'processor' 
                      ? 'bg-violet-600 text-white shadow' 
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Sliders size={14} />
                  Saneador en Lote
                </button>
                <button
                  id="tab-noise-btn"
                  onClick={() => setActiveTab('noise')}
                  className={`py-2 px-4 rounded-lg font-semibold text-xs transition-all flex items-center gap-2 relative ${
                    activeTab === 'noise' 
                      ? 'bg-violet-600 text-white shadow' 
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Layers size={14} />
                  Protector Anti-Scraping
                </button>
                <button
                  id="tab-gallery-btn"
                  onClick={() => setActiveTab('gallery')}
                  className={`py-2 px-4 rounded-lg font-semibold text-xs transition-all flex items-center gap-2 relative ${
                    activeTab === 'gallery' 
                      ? 'bg-violet-600 text-white shadow' 
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ImageIcon size={14} />
                  Galería Saneada
                  {processedCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 bg-emerald-500 text-slate-950 font-bold text-[9px] h-4 w-4 rounded-full flex items-center justify-center border-2 border-slate-950">
                      {processedCount}
                    </span>
                  )}
                </button>
                <button
                  id="tab-editor-btn"
                  onClick={() => setActiveTab('editor')}
                  className={`py-2 px-4 rounded-lg font-semibold text-xs transition-all flex items-center gap-2 ${
                    activeTab === 'editor' 
                      ? 'bg-violet-600 text-white shadow' 
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Sparkles size={14} />
                  Editor (Manga & Censura)
                </button>
                <button
                  id="tab-inspector-btn"
                  onClick={() => setActiveTab('inspector')}
                  className={`py-2 px-4 rounded-lg font-semibold text-xs transition-all flex items-center gap-2 ${
                    activeTab === 'inspector' 
                      ? 'bg-violet-600 text-white shadow' 
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Eye size={14} />
                  Inspector & Bloc de Notas
                </button>
                <button
                  id="tab-dataset-btn"
                  onClick={() => setActiveTab('dataset')}
                  className={`py-2 px-4 rounded-lg font-semibold text-xs transition-all flex items-center gap-2 ${
                    activeTab === 'dataset' 
                      ? 'bg-violet-600 text-white shadow' 
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Layers size={14} />
                  Dataset LoRA
                </button>
                <button
                  id="tab-watermark-btn"
                  onClick={() => setActiveTab('watermark')}
                  className={`py-2 px-4 rounded-lg font-semibold text-xs transition-all flex items-center gap-2 ${
                    activeTab === 'watermark' 
                      ? 'bg-violet-600 text-white shadow' 
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <PenTool size={14} />
                  Firmas & Tatuajes
                </button>
                <button
                  id="tab-publisher-btn"
                  onClick={() => setActiveTab('publisher')}
                  className={`py-2 px-4 rounded-lg font-semibold text-xs transition-all flex items-center gap-2 ${
                    activeTab === 'publisher' 
                      ? 'bg-violet-600 text-white shadow' 
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Share2 size={14} />
                  Publicador Multi
                </button>
                <button
                  id="tab-protection-btn"
                  onClick={() => setActiveTab('protection')}
                  className={`py-2 px-4 rounded-lg font-semibold text-xs transition-all flex items-center gap-2 ${
                    activeTab === 'protection' 
                      ? 'bg-violet-600 text-white shadow' 
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Shield size={14} />
                  Protección Anti-IA
                </button>
                <button
                  id="tab-patreon-btn"
                  onClick={() => setActiveTab('patreon')}
                  className={`py-2 px-4 rounded-lg font-semibold text-xs transition-all flex items-center gap-2 ${
                    activeTab === 'patreon' 
                      ? 'bg-violet-600 text-white shadow' 
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Users size={14} />
                  Gestor Patreon
                </button>
              </div>
            </div>

            <div className={activeTab === 'processor' ? 'block space-y-8 animate-in fade-in duration-200' : 'hidden'}>
              {/* Value Proposition Introduction Hero Banner */}
              <div className="bg-slate-900/40 border border-slate-900 p-6 md:p-8 rounded-2xl flex flex-col md:flex-row justify-between items-center gap-6 relative overflow-hidden shadow-lg">
                <div className="absolute top-0 left-0 w-2 h-full bg-violet-600"></div>
                <div className="max-w-3xl flex flex-col gap-2">
                  <h2 className="text-lg md:text-xl font-bold text-slate-50 tracking-tight flex items-center gap-2">
                    <Cpu size={18} className="text-violet-400" />
                    ¿Tus imágenes creadas con IA son rechazadas? Desinféctalas al instante.
                  </h2>
                  <p className="text-xs md:text-sm text-slate-300 leading-relaxed">
                    Esta herramienta automatizada reconstruye físicamente el pixelaje de tus imágenes en un lienzo vacío para <strong>borrar cualquier firma invisible o rastro técnico de software generativo</strong>. Además, te permite inyectar metadatos fotográficos reales con comentarios personalizados para simular que fueron capturadas de manera analógica por cámaras DSLR convencionales.
                  </p>
                </div>
                
                {/* Quick stats / Features indicators */}
                <div className="grid grid-cols-2 gap-3 w-full md:w-auto flex-shrink-0">
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-850 text-center">
                    <span className="text-xs text-slate-500 uppercase tracking-wide block">Limpieza</span>
                    <span className="font-bold text-slate-200 text-xs">Exif, XMP, IPTC</span>
                  </div>
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-850 text-center">
                    <span className="text-xs text-slate-500 uppercase tracking-wide block">Desactivación</span>
                    <span className="font-bold text-slate-200 text-xs text-violet-300">SynthID & IA</span>
                  </div>
                </div>
              </div>

              {/* Core Batch Processor controls & file list queues */}
              <BatchProcessor 
                onTriggerVisualRetouch={handleTriggerVisualRetouch}
                retouchedItem={retouchedItem}
                setRetouchedItem={setRetouchedItem}
                files={files}
                setFiles={setFiles}
              />
            </div>

            <div className={activeTab === 'gallery' ? 'block animate-in fade-in duration-200' : 'hidden'}>
              {/* Converted gallery tab workspace */}
              <CleanedGallery 
                files={files}
                onRemove={handleRemoveImage}
              />
            </div>

            <div className={activeTab === 'noise' ? 'block animate-in fade-in duration-200' : 'hidden'}>
              {/* Protector Anti-Scraping / Generador de Ruido  */}
              <PixivNoiseGenerator />
            </div>

            <div className={activeTab === 'inspector' ? 'block animate-in fade-in duration-200' : 'hidden'}>
              {/* Binary Inspector Notepad workspace */}
              <ImageNotepadInspector 
                files={files}
              />
            </div>

            <div className={activeTab === 'editor' ? 'block animate-in fade-in duration-200' : 'hidden'}>
              {/* Unified Manga & Censura Studio Editor */}
              <UnifiedStudioEditor 
                onBackToMenu={() => setActiveTab('processor')} 
                files={files}
              />
            </div>

            <div className={activeTab === 'dataset' ? 'block animate-in fade-in duration-200' : 'hidden'}>
              {/* Dataset preparation tool */}
              <AnimeDatasetCropper />
            </div>

            <div className={activeTab === 'watermark' ? 'block animate-in fade-in duration-200' : 'hidden'}>
              {/* Watermark and Tattoo tool */}
              <WatermarkStudio />
            </div>

            <div className={activeTab === 'publisher' ? 'block animate-in fade-in duration-200' : 'hidden'}>
              {/* Multi-Platform Publisher */}
              <MultiPlatformPublisher files={files} />
            </div>

            <div className={activeTab === 'protection' ? 'block animate-in fade-in duration-200' : 'hidden'}>
              {/* AI Protection Module */}
              <AIProtectionModule files={files} />
            </div>

            <div className={activeTab === 'patreon' ? 'block animate-in fade-in duration-200' : 'hidden'}>
              {/* Patreon Collection Manager */}
              <PatreonCollectionManager files={files} />
            </div>
          </div>
        )}

        {/* Footer */}
        <footer className="mt-16 pt-6 border-t border-slate-900 text-center text-slate-500 text-xs flex flex-col sm:flex-row items-center justify-between gap-3 select-none">
          <p>© 2026 Convertidor y Limpiador de Metadatos de Imágenes • Herramienta de privacidad fotográfica.</p>
          <p className="flex items-center gap-1.5 bg-slate-900 px-2.5 py-1 rounded-md border border-slate-850 text-[11px]">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
            Los datos jamás abandonan tu navegador. Privacidad Asegurada.
          </p>
        </footer>

      </div>

      {/* Cache Directory & Preset Modal */}
      <CacheDirectoryModal
        isOpen={isCacheModalOpen}
        onClose={() => setIsCacheModalOpen(false)}
        currentSettings={appSettings}
        onApplySettings={handleApplySettings}
        activeFiles={files}
        onRestoreSessionFiles={handleRestoreSessionFiles}
      />
    </div>
  );
}
