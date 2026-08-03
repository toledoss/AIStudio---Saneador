// Patreon Collection Manager Module
import React, { useState } from 'react';
import { FolderOpen, Lock, Download, Upload, Package, Users, DollarSign, Calendar, CheckCircle, Plus, Trash2 } from 'lucide-react';
import { ProcessedImage } from '../types';

interface Tier {
  id: string;
  name: string;
  price: number;
  color: string;
}

interface Collection {
  id: string;
  name: string;
  tierId: string;
  images: string[]; // image IDs
  createdAt: Date;
  description: string;
  isPublished: boolean;
}

interface PatreonManagerProps {
  files: ProcessedImage[];
}

const DEFAULT_TIERS: Tier[] = [
  { id: 'free', name: 'Free Tier', price: 0, color: 'bg-slate-500' },
  { id: 'silver', name: 'Silver Supporter', price: 5, color: 'bg-slate-400' },
  { id: 'gold', name: 'Gold Patron', price: 10, color: 'bg-yellow-500' },
  { id: 'platinum', name: 'Platinum Elite', price: 25, color: 'bg-cyan-400' },
  { id: 'diamond', name: 'Diamond Legend', price: 50, color: 'bg-violet-500' }
];

export default function PatreonCollectionManager({ files }: PatreonManagerProps) {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [activeTier, setActiveTier] = useState<string>('all');
  const [isCreatingCollection, setIsCreatingCollection] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [newCollectionTier, setNewCollectionTier] = useState('gold');
  const [newCollectionDescription, setNewCollectionDescription] = useState('');
  const [selectedImages, setSelectedImages] = useState<string[]>([]);

  const handleCreateCollection = () => {
    if (!newCollectionName.trim()) return;

    const newCollection: Collection = {
      id: `collection_${Date.now()}`,
      name: newCollectionName,
      tierId: newCollectionTier,
      images: [...selectedImages],
      createdAt: new Date(),
      description: newCollectionDescription,
      isPublished: false
    };

    setCollections([...collections, newCollection]);
    setNewCollectionName('');
    setNewCollectionDescription('');
    setSelectedImages([]);
    setIsCreatingCollection(false);
  };

  const handleDeleteCollection = (collectionId: string) => {
    setCollections(collections.filter(c => c.id !== collectionId));
  };

  const handleTogglePublish = (collectionId: string) => {
    setCollections(collections.map(c => 
      c.id === collectionId ? { ...c, isPublished: !c.isPublished } : c
    ));
  };

  const handleImageToggle = (imageId: string) => {
    setSelectedImages(prev =>
      prev.includes(imageId)
        ? prev.filter(id => id !== imageId)
        : [...prev, imageId]
    );
  };

  const handleExportCollection = async (collection: Collection) => {
    const zip = new JSZip();
    const folder = zip.folder(collection.name);

    for (const imageId of collection.images) {
      const image = files.find(f => f.id === imageId);
      if (!image || !image.processedBlob) continue;
      folder?.file(image.name, image.processedBlob);
    }

    // Add collection metadata
    const tier = DEFAULT_TIERS.find(t => t.id === collection.tierId);
    const metadata = {
      collectionName: collection.name,
      tier: tier?.name,
      price: tier?.price,
      description: collection.description,
      imageCount: collection.images.length,
      createdAt: collection.createdAt.toISOString()
    };
    folder?.file('collection_info.json', JSON.stringify(metadata, null, 2));

    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${collection.name.replace(/\s+/g, '_')}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAll = async () => {
    const zip = new JSZip();
    
    for (const collection of collections) {
      const collectionFolder = zip.folder(collection.name);
      
      for (const imageId of collection.images) {
        const image = files.find(f => f.id === imageId);
        if (!image || !image.processedBlob) continue;
        collectionFolder?.file(image.name, image.processedBlob);
      }
    }

    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'patreon_collections_complete.zip';
    a.click();
    URL.revokeObjectURL(url);
  };

  const getTierColor = (tierId: string) => {
    const tier = DEFAULT_TIERS.find(t => t.id === tierId);
    return tier?.color || 'bg-slate-500';
  };

  const getTierName = (tierId: string) => {
    const tier = DEFAULT_TIERS.find(t => t.id === tierId);
    return tier?.name || tierId;
  };

  const availableImages = files.filter(f => f.status === 'processed');
  const totalRevenue = collections.reduce((sum, c) => {
    const tier = DEFAULT_TIERS.find(t => t.id === c.tierId);
    return sum + (tier?.price || 0) * (c.isPublished ? 1 : 0);
  }, 0);

  return (
    <div className="space-y-6">
      {/* Header with Stats */}
      <div className="glass-panel p-6 rounded-2xl bg-gradient-to-r from-orange-900/30 to-amber-900/30 border-orange-800/50">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Lock className="text-orange-400" size={24} />
            Gestor de Colecciones Patreon
          </h2>
          <button
            onClick={handleExportAll}
            disabled={collections.length === 0}
            className="bg-orange-600 hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
          >
            <Download size={18} />
            Exportar Todo
          </button>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-slate-900/50 p-3 rounded-xl">
            <div className="flex items-center gap-2 mb-1">
              <Package size={16} className="text-orange-400" />
              <span className="text-xs text-slate-400">Colecciones</span>
            </div>
            <p className="text-2xl font-bold text-slate-200">{collections.length}</p>
          </div>

          <div className="bg-slate-900/50 p-3 rounded-xl">
            <div className="flex items-center gap-2 mb-1">
              <Users size={16} className="text-cyan-400" />
              <span className="text-xs text-slate-400">Niveles</span>
            </div>
            <p className="text-2xl font-bold text-slate-200">{DEFAULT_TIERS.length}</p>
          </div>

          <div className="bg-slate-900/50 p-3 rounded-xl">
            <div className="flex items-center gap-2 mb-1">
              <DollarSign size={16} className="text-emerald-400" />
              <span className="text-xs text-slate-400">Ingresos Potenciales</span>
            </div>
            <p className="text-2xl font-bold text-emerald-400">${totalRevenue}/mes</p>
          </div>

          <div className="bg-slate-900/50 p-3 rounded-xl">
            <div className="flex items-center gap-2 mb-1">
              <Calendar size={16} className="text-violet-400" />
              <span className="text-xs text-slate-400">Publicadas</span>
            </div>
            <p className="text-2xl font-bold text-slate-200">
              {collections.filter(c => c.isPublished).length}
            </p>
          </div>
        </div>
      </div>

      {/* Tier Filter */}
      <div className="glass-panel p-4 rounded-xl">
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          <button
            onClick={() => setActiveTier('all')}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
              activeTier === 'all'
                ? 'bg-violet-600 text-white'
                : 'bg-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            Todas
          </button>
          {DEFAULT_TIERS.map(tier => (
            <button
              key={tier.id}
              onClick={() => setActiveTier(tier.id)}
              className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTier === tier.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className={`w-2 h-2 rounded-full ${tier.color}`}></div>
              {tier.name} (${tier.price})
            </button>
          ))}
        </div>
      </div>

      {/* Create Collection Button */}
      {!isCreatingCollection ? (
        <button
          onClick={() => setIsCreatingCollection(true)}
          className="w-full glass-panel p-4 rounded-xl border-2 border-dashed border-slate-700 hover:border-violet-500 transition-all flex items-center justify-center gap-2 text-slate-400 hover:text-violet-400"
        >
          <Plus size={20} />
          Crear Nueva Colección
        </button>
      ) : (
        /* Create Collection Form */
        <div className="glass-panel p-6 rounded-2xl space-y-4">
          <h3 className="font-semibold text-slate-200 flex items-center gap-2">
            <Plus size={18} className="text-violet-400" />
            Nueva Colección
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Nombre</label>
              <input
                type="text"
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="Ej: Pack Exclusivo Marzo"
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Nivel de Patreon</label>
              <select
                value={newCollectionTier}
                onChange={(e) => setNewCollectionTier(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-violet-500"
              >
                {DEFAULT_TIERS.map(tier => (
                  <option key={tier.id} value={tier.id}>
                    {tier.name} - ${tier.price}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Descripción</label>
            <textarea
              value={newCollectionDescription}
              onChange={(e) => setNewCollectionDescription(e.target.value)}
              placeholder="Describe el contenido de esta colección..."
              rows={3}
              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-violet-500 resize-none"
            />
          </div>

          {/* Image Selection */}
          <div>
            <label className="block text-xs text-slate-400 mb-2">
              Seleccionar Imágenes ({selectedImages.length} seleccionadas)
            </label>
            <div className="grid grid-cols-4 md:grid-cols-8 gap-2 max-h-48 overflow-y-auto">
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
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <button
              onClick={handleCreateCollection}
              disabled={!newCollectionName.trim() || selectedImages.length === 0}
              className="flex-1 bg-gradient-to-r from-violet-600 to-orange-600 hover:from-violet-700 hover:to-orange-700 disabled:opacity-50 disabled:cursor-not-allowed text-white py-3 rounded-xl font-semibold transition-all"
            >
              Crear Colección
            </button>
            <button
              onClick={() => {
                setIsCreatingCollection(false);
                setSelectedImages([]);
              }}
              className="px-6 bg-slate-800 hover:bg-slate-700 text-slate-200 py-3 rounded-xl font-semibold transition-colors"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Collections List */}
      {collections.length > 0 && (
        <div className="space-y-4">
          <h3 className="font-semibold text-slate-200 flex items-center gap-2">
            <FolderOpen size={18} className="text-orange-400" />
            Colecciones Creadas
          </h3>

          {collections
            .filter(c => activeTier === 'all' || c.tierId === activeTier)
            .map(collection => (
              <div key={collection.id} className="glass-panel p-4 rounded-xl">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className={`${getTierColor(collection.tierId)} w-3 h-3 rounded-full`}></div>
                    <div>
                      <h4 className="font-semibold text-slate-200">{collection.name}</h4>
                      <p className="text-xs text-slate-400">
                        {collection.images.length} imágenes • {getTierName(collection.tierId)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${
                      collection.isPublished
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-slate-700 text-slate-400'
                    }`}>
                      {collection.isPublished ? 'Publicada' : 'Borrador'}
                    </span>
                  </div>
                </div>

                {collection.description && (
                  <p className="text-sm text-slate-400 mb-3">{collection.description}</p>
                )}

                {/* Preview Images */}
                <div className="flex gap-2 mb-3 overflow-x-auto pb-2">
                  {collection.images.slice(0, 5).map(imageId => {
                    const image = files.find(f => f.id === imageId);
                    if (!image) return null;
                    return (
                      <img
                        key={imageId}
                        src={image.processedUrl || image.originalUrl}
                        alt={image.name}
                        className="w-16 h-16 rounded-lg object-cover flex-shrink-0"
                      />
                    );
                  })}
                  {collection.images.length > 5 && (
                    <div className="w-16 h-16 rounded-lg bg-slate-800 flex items-center justify-center flex-shrink-0 text-xs text-slate-400">
                      +{collection.images.length - 5}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  <button
                    onClick={() => handleTogglePublish(collection.id)}
                    className={`flex-1 py-2 rounded-lg text-xs font-medium transition-colors ${
                      collection.isPublished
                        ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    {collection.isPublished ? 'Despublicar' : 'Publicar'}
                  </button>
                  <button
                    onClick={() => handleExportCollection(collection)}
                    className="flex-1 bg-orange-600 hover:bg-orange-700 text-white py-2 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1"
                  >
                    <Download size={14} />
                    Descargar ZIP
                  </button>
                  <button
                    onClick={() => handleDeleteCollection(collection.id)}
                    className="px-3 bg-red-600/20 hover:bg-red-600/30 text-red-400 py-2 rounded-lg text-xs font-medium transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Tips */}
      <div className="glass-panel p-4 rounded-xl bg-blue-900/20 border-blue-800/50">
        <div className="flex items-start gap-3">
          <Users className="text-blue-400 flex-shrink-0 mt-0.5" size={20} />
          <div className="text-xs text-slate-300">
            <p className="font-semibold text-blue-400 mb-1">Consejo para Creadores:</p>
            <p>
              Organiza tu contenido por niveles de suscripción para maximizar ingresos. 
              Los packs exclusivos para niveles superiores generan mayor retención de patrocinadores.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// JSZip mock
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
      return new Blob(['mock zip content'], { type: 'application/zip' });
    }
  };
})();
