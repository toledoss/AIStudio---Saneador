// Multi-Platform Publishing Module for Patreon, Pixiv, Twitter/X
import React, { useState, useCallback } from 'react';
import { Upload, Twitter, Image as ImageIcon, Lock, Download, Calendar, Clock, CheckCircle, AlertCircle } from 'lucide-react';
import { ProcessedImage } from '../types';

interface PlatformConfig {
  id: string;
  name: string;
  icon: any;
  color: string;
  maxImages: number;
  aspectRatios: string[];
  maxFileSize: number; // in MB
  supportedFormats: string[];
  requiresWatermark: boolean;
  recommendedTags: string[];
}

const PLATFORMS: PlatformConfig[] = [
  {
    id: 'patreon',
    name: 'Patreon',
    icon: Lock,
    color: 'bg-orange-500',
    maxImages: 20,
    aspectRatios: ['1:1', '4:3', '16:9', '9:16'],
    maxFileSize: 20,
    supportedFormats: ['jpeg', 'png', 'webp', 'gif'],
    requiresWatermark: true,
    recommendedTags: ['exclusive', 'nsfw', 'early-access']
  },
  {
    id: 'pixiv',
    name: 'Pixiv',
    icon: ImageIcon,
    color: 'bg-cyan-500',
    maxImages: 100,
    aspectRatios: ['2:3', '3:4', '1:1', '16:9'],
    maxFileSize: 15,
    supportedFormats: ['jpeg', 'png', 'webp', 'gif'],
    requiresWatermark: false,
    recommendedTags: ['illustration', 'anime', 'original', 'ai_art']
  },
  {
    id: 'twitter',
    name: 'Twitter/X',
    icon: Twitter,
    color: 'bg-slate-700',
    maxImages: 4,
    aspectRatios: ['16:9', '1:1', '9:16'],
    maxFileSize: 5,
    supportedFormats: ['jpeg', 'png', 'webp', 'gif'],
    requiresWatermark: false,
    recommendedTags: ['art', 'digitalart', 'illustration']
  }
];

interface MultiPlatformPublisherProps {
  files: ProcessedImage[];
}

export default function MultiPlatformPublisher({ files }: MultiPlatformPublisherProps) {
  const [selectedPlatform, setSelectedPlatform] = useState<string>('patreon');
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [postTitle, setPostTitle] = useState('');
  const [postDescription, setPostDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [publishQueue, setPublishQueue] = useState<Array<{platform: string; status: string}>>([]);

  const currentPlatform = PLATFORMS.find(p => p.id === selectedPlatform)!;

  const handleImageToggle = (imageId: string) => {
    setSelectedImages(prev => 
      prev.includes(imageId) 
        ? prev.filter(id => id !== imageId)
        : [...prev, imageId].slice(0, currentPlatform.maxImages)
    );
  };

  const handleAddTag = () => {
    if (tagInput.trim() && !tags.includes(tagInput.trim())) {
      setTags([...tags, tagInput.trim()]);
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter(tag => tag !== tagToRemove));
  };

  const handleQuickAddRecommendedTags = () => {
    const newTags = currentPlatform.recommendedTags.filter(tag => !tags.includes(tag));
    setTags([...tags, ...newTags]);
  };

  const optimizeForPlatform = useCallback((image: ProcessedImage, platform: PlatformConfig): Promise<Blob> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = image.processedUrl || image.originalUrl;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        // Resize based on platform limits
        const maxSize = platform.id === 'twitter' ? 4096 : platform.id === 'pixiv' ? 8192 : 8192;
        if (width > maxSize || height > maxSize) {
          const ratio = Math.min(maxSize / width, maxSize / height);
          width = Math.floor(width * ratio);
          height = Math.floor(height * ratio);
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => resolve(blob!),
          `image/${platform.supportedFormats[0]}`,
          0.92
        );
      };
    });
  }, []);

  const handlePublish = async () => {
    if (selectedImages.length === 0) return;
    
    setIsProcessing(true);
    const queue = selectedImages.map(id => ({
      platform: selectedPlatform,
      status: 'pending'
    }));
    setPublishQueue(queue);

    // Simulate publishing process
    for (let i = 0; i < selectedImages.length; i++) {
      const imageId = selectedImages[i];
      const image = files.find(f => f.id === imageId);
      if (!image) continue;

      setPublishQueue(prev => prev.map((item, idx) => 
        idx === i ? { ...item, status: 'processing' } : item
      ));

      try {
        await optimizeForPlatform(image, currentPlatform);
        // Here would be the actual API call to the platform
        await new Promise(resolve => setTimeout(resolve, 1000)); // Simulated delay
        
        setPublishQueue(prev => prev.map((item, idx) => 
          idx === i ? { ...item, status: 'success' } : item
        ));
      } catch (error) {
        setPublishQueue(prev => prev.map((item, idx) => 
          idx === i ? { ...item, status: 'failed' } : item
        ));
      }
    }

    setIsProcessing(false);
  };

  const handleExportPackage = async () => {
    if (selectedImages.length === 0) return;

    const zip = new JSZip();
    const folder = zip.folder(`${selectedPlatform}_package_${Date.now()}`);
    
    for (const imageId of selectedImages) {
      const image = files.find(f => f.id === imageId);
      if (!image || !image.processedBlob) continue;
      
      const optimizedBlob = await optimizeForPlatform(image, currentPlatform);
      folder?.file(`${image.name}`, optimizedBlob);
    }

    // Add metadata file
    const metadata = {
      platform: selectedPlatform,
      title: postTitle,
      description: postDescription,
      tags,
      scheduledTime,
      exportedAt: new Date().toISOString()
    };
    folder?.file('metadata.json', JSON.stringify(metadata, null, 2));

    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedPlatform}_package.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const availableImages = files.filter(f => f.status === 'processed');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel p-6 rounded-2xl">
        <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2 mb-2">
          <Upload className="text-violet-400" size={24} />
          Publicador Multi-Plataforma
        </h2>
        <p className="text-sm text-slate-400">
          Optimiza y publica tu contenido en Patreon, Pixiv y Twitter con un solo clic
        </p>
      </div>

      {/* Platform Selection */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {PLATFORMS.map(platform => {
          const Icon = platform.icon;
          return (
            <button
              key={platform.id}
              onClick={() => setSelectedPlatform(platform.id)}
              className={`glass-panel p-4 rounded-xl border-2 transition-all ${
                selectedPlatform === platform.id
                  ? 'border-violet-500 bg-violet-500/10'
                  : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`${platform.color} p-2 rounded-lg`}>
                  <Icon size={20} className="text-white" />
                </div>
                <div className="text-left">
                  <h3 className="font-semibold text-slate-200">{platform.name}</h3>
                  <p className="text-xs text-slate-400">
                    Máx {platform.maxImages} imágenes • {platform.maxFileSize}MB
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Image Selection */}
        <div className="glass-panel p-6 rounded-2xl">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-200">Seleccionar Imágenes</h3>
            <span className="text-xs text-slate-400">
              {selectedImages.length} / {currentPlatform.maxImages}
            </span>
          </div>
          
          <div className="grid grid-cols-3 gap-2 max-h-96 overflow-y-auto">
            {availableImages.map(image => (
              <button
                key={image.id}
                onClick={() => handleImageToggle(image.id)}
                className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all ${
                  selectedImages.includes(image.id)
                    ? 'border-violet-500 ring-2 ring-violet-500/30'
                    : 'border-slate-700 hover:border-slate-600'
                }`}
              >
                <img
                  src={image.processedUrl || image.originalUrl}
                  alt={image.name}
                  className="w-full h-full object-cover"
                />
                {selectedImages.includes(image.id) && (
                  <div className="absolute top-1 right-1 bg-violet-500 rounded-full p-1">
                    <CheckCircle size={12} className="text-white" />
                  </div>
                )}
              </button>
            ))}
          </div>

          {availableImages.length === 0 && (
            <div className="text-center py-8 text-slate-500">
              <AlertCircle size={32} className="mx-auto mb-2" />
              <p>No hay imágenes procesadas disponibles</p>
            </div>
          )}
        </div>

        {/* Post Configuration */}
        <div className="space-y-4">
          {/* Title & Description */}
          <div className="glass-panel p-6 rounded-2xl">
            <h3 className="font-semibold text-slate-200 mb-4">Detalles del Post</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Título</label>
                <input
                  type="text"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="Título atractivo..."
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Descripción</label>
                <textarea
                  value={postDescription}
                  onChange={(e) => setPostDescription(e.target.value)}
                  placeholder="Describe tu contenido..."
                  rows={4}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-violet-500 resize-none"
                />
              </div>
            </div>
          </div>

          {/* Tags */}
          <div className="glass-panel p-6 rounded-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-slate-200">Tags</h3>
              <button
                onClick={handleQuickAddRecommendedTags}
                className="text-xs text-violet-400 hover:text-violet-300"
              >
                + Recomendados
              </button>
            </div>

            <div className="flex flex-wrap gap-2 mb-3">
              {tags.map(tag => (
                <span
                  key={tag}
                  className="bg-violet-500/20 text-violet-300 px-2 py-1 rounded-md text-xs flex items-center gap-1"
                >
                  #{tag}
                  <button
                    onClick={() => handleRemoveTag(tag)}
                    className="hover:text-violet-100"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleAddTag()}
                placeholder="Agregar tag..."
                className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-violet-500"
              />
              <button
                onClick={handleAddTag}
                className="bg-violet-600 hover:bg-violet-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                Agregar
              </button>
            </div>
          </div>

          {/* Scheduling */}
          <div className="glass-panel p-6 rounded-2xl">
            <h3 className="font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <Calendar size={18} className="text-violet-400" />
              Programar Publicación
            </h3>
            
            <div className="flex items-center gap-3">
              <input
                type="datetime-local"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-violet-500"
              />
              {scheduledTime && (
                <Clock size={18} className="text-emerald-400" />
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-3">
            <button
              onClick={handlePublish}
              disabled={selectedImages.length === 0 || isProcessing}
              className="w-full bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white py-3 rounded-xl font-semibold transition-all flex items-center justify-center gap-2"
            >
              {isProcessing ? (
                <>Publicando...</>
              ) : (
                <>
                  <Upload size={18} />
                  Publicar en {currentPlatform.name}
                </>
              )}
            </button>

            <button
              onClick={handleExportPackage}
              disabled={selectedImages.length === 0}
              className="w-full bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-slate-200 py-3 rounded-xl font-semibold transition-all flex items-center justify-center gap-2"
            >
              <Download size={18} />
              Exportar Paquete ZIP
            </button>
          </div>

          {/* Publish Queue Status */}
          {publishQueue.length > 0 && (
            <div className="glass-panel p-4 rounded-xl">
              <h4 className="text-sm font-semibold text-slate-300 mb-2">Estado de Publicación</h4>
              <div className="space-y-2">
                {publishQueue.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Imagen {idx + 1}</span>
                    <span className={`px-2 py-1 rounded ${
                      item.status === 'success' ? 'bg-emerald-500/20 text-emerald-400' :
                      item.status === 'processing' ? 'bg-yellow-500/20 text-yellow-400' :
                      item.status === 'failed' ? 'bg-red-500/20 text-red-400' :
                      'bg-slate-700 text-slate-400'
                    }`}>
                      {item.status === 'success' ? '✓ Completado' :
                       item.status === 'processing' ? '⏳ Procesando' :
                       item.status === 'failed' ? '✗ Fallido' :
                       '⏸ Pendiente'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Platform Guidelines */}
      <div className="glass-panel p-6 rounded-2xl">
        <h3 className="font-semibold text-slate-200 mb-4">
          Guías para {currentPlatform.name}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div className="bg-slate-900/50 p-3 rounded-lg">
            <p className="text-slate-400 mb-1">Formatos Soportados</p>
            <p className="text-slate-200">{currentPlatform.supportedFormats.join(', ').toUpperCase()}</p>
          </div>
          <div className="bg-slate-900/50 p-3 rounded-lg">
            <p className="text-slate-400 mb-1">Relaciones de Aspecto</p>
            <p className="text-slate-200">{currentPlatform.aspectRatios.join(', ')}</p>
          </div>
          <div className="bg-slate-900/50 p-3 rounded-lg">
            <p className="text-slate-400 mb-1">Marca de Agua</p>
            <p className={currentPlatform.requiresWatermark ? 'text-emerald-400' : 'text-slate-400'}>
              {currentPlatform.requiresWatermark ? 'Recomendada' : 'Opcional'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// JSZip mock - in real implementation, import from 'jszip'
const JSZip = (function() {
  return class JSZip {
    private folders: Map<string, any>;
    
    constructor() {
      this.folders = new Map();
    }
    
    folder(name: string) {
      const folder = { files: new Map() };
      this.folders.set(name, folder);
      return folder;
    }
    
    async generateAsync(options: { type: string }) {
      // Mock implementation
      return new Blob(['mock zip content'], { type: 'application/zip' });
    }
  };
})();
