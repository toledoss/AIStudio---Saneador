import { useState, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Upload, Shield, Layers, Lock, Camera, Image as ImageIcon, CheckCircle, Twitter, Instagram, Sparkles, Globe, Wand2, Sliders, Trash2, Zap } from 'lucide-react'

interface ProcessedImage {
  id: string
  file: File
  preview: string
  status: 'pending' | 'processing' | 'completed' | 'error'
  progress: number
}


const PRESETS = [
  { id: 'patreon-hq', name: 'Patreon HQ', description: 'Maxima calidad', icon: Sparkles, platforms: ['Patreon'] },
  { id: 'pixiv-optimal', name: 'Pixiv Optimal', description: 'Optimizado Pixiv', icon: ImageIcon, platforms: ['Pixiv'] },
  { id: 'twitter-fast', name: 'Twitter/X', description: 'Rapido', icon: Twitter, platforms: ['Twitter'] },
  { id: 'instagram-square', name: 'Instagram', description: 'Cuadrado', icon: Instagram, platforms: ['Instagram'] },
  { id: 'clean-total', name: 'Limpieza Total', description: 'Completa', icon: Shield, platforms: ['Todos'] },
]

function App() {
  const [activeTab, setActiveTab] = useState<'sanitizer' | 'batch' | 'protection' | 'platforms'>('sanitizer')
  const [images, setImages] = useState<ProcessedImage[]>([])
  const [isProcessing, setIsProcessing] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileUpload = (files: FileList | null) => {
    if (!files) return
    const newImages = Array.from(files).map(file => ({
      id: Math.random().toString(36).substr(2, 9),
      file,
      preview: URL.createObjectURL(file),
      status: 'pending' as const,
      progress: 0
    }))
    setImages(prev => [...prev, ...newImages])
  }

  const processAllImages = async () => {
    setIsProcessing(true)
    setTimeout(() => {
      setImages(prev => prev.map(img => ({ ...img, status: 'completed' as const, progress: 100 })))
      setIsProcessing(false)
    }, 2000)
  }

  const removeImage = (id: string) => setImages(prev => prev.filter(img => img.id !== id))

  return (
    <div className="min-h-screen relative overflow-hidden">
      <div className="particle-bg">
        {[...Array(50)].map((_, i) => (
          <motion.div key={i} className="absolute w-1 h-1 bg-cyan-400/30 rounded-full"
            initial={{ x: Math.random() * window.innerWidth, y: Math.random() * window.innerHeight }}
            animate={{ y: [null, Math.random() * -100], opacity: [0.3, 0.8, 0.3] }}
            transition={{ duration: 5 + Math.random() * 10, repeat: Infinity, ease: "linear" }} />
        ))}
      </div>

      <header className="nav-hyperland sticky top-0 z-50 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-[98vw] mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-3">
              <div className="floating-btn !w-12 !h-12 !animate-none">
                <Shield className="text-cyan-400" size={24} />
              </div>
              <div>
                <h1 className="text-2xl font-bold gradient-text neon-glow">Saneador Pro AI</h1>
                <p className="text-xs text-cyan-400/70">Hyperland Edition v2.0</p>
              </div>
            </motion.div>
            <nav className="flex items-center gap-2">
              {[{ id: 'sanitizer', label: 'Saneador', icon: Wand2 }, { id: 'batch', label: 'Lotes', icon: Layers },
                { id: 'protection', label: 'Proteccion', icon: Lock }, { id: 'platforms', label: 'Plataformas', icon: Globe }]
                .map((tab) => (
                  <motion.button key={tab.id} onClick={() => setActiveTab(tab.id as any)}
                    className={`nav-item flex items-center gap-2 ${activeTab === tab.id ? 'active' : ''}`}
                    whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                    <tab.icon size={18} />
                    <span className="hidden md:inline">{tab.label}</span>
                  </motion.button>
                ))}
            </nav>
          </div>
        </div>
      </header>

      <main className="max-w-[98vw] mx-auto px-6 py-8 relative z-10">
        <AnimatePresence mode="wait">
          {activeTab === 'sanitizer' && (
            <motion.div key="sanitizer" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-6">
              <section className="glass-panel p-6">
                <h2 className="text-xl font-bold mb-4 flex items-center gap-2"><Sliders className="text-cyan-400" /> Configuracion Rapida</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                  {PRESETS.map((preset) => (
                    <motion.button key={preset.id} className="holo-card p-4 text-left" whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                      <preset.icon className="text-cyan-400 mb-2" size={28} />
                      <h3 className="font-semibold text-sm">{preset.name}</h3>
                      <p className="text-xs text-white/60 mt-1">{preset.description}</p>
                    </motion.button>
                  ))}
                </div>
              </section>
              <section className="glass-panel p-6">
                <div onClick={() => fileInputRef.current?.click()} className="border-2 border-dashed border-cyan-400/30 rounded-2xl p-12 text-center cursor-pointer hover:border-cyan-400/60 transition-all group">
                  <input ref={fileInputRef} type="file" multiple accept="image/*" onChange={(e) => handleFileUpload(e.target.files)} className="hidden" />
                  <motion.div className="floating-btn mx-auto mb-4 group-hover:scale-110" animate={{ rotate: [0, 360] }} transition={{ duration: 20, repeat: Infinity, ease: "linear" }}>
                    <Upload className="text-cyan-400" size={32} />
                  </motion.div>
                  <h3 className="text-xl font-bold mb-2 gradient-text">Arrastra tus imagenes aqui</h3>
                  <p className="text-white/60 mb-4">o haz clic para seleccionar archivos</p>
                </div>
              </section>
              {images.length > 0 && (
                <section className="glass-panel p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-bold flex items-center gap-2"><ImageIcon className="text-cyan-400" /> Imagenes ({images.length})</h2>
                    <button onClick={processAllImages} disabled={isProcessing} className="btn-hyperland flex items-center gap-2 disabled:opacity-50">
                      {isProcessing ? <Sparkles size={20} /> : <Zap size={20} />}
                      {isProcessing ? 'Procesando...' : 'Procesar Todo'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 max-h-[600px] overflow-y-auto pr-2">
                    {images.map((image) => (
                      <motion.div key={image.id} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="holo-card overflow-hidden group">
                        <div className="relative aspect-square">
                          <img src={image.preview} alt="Preview" className="w-full h-full object-cover" />
                          {image.status === 'completed' && (<div className="absolute top-2 right-2 badge-pulse"><CheckCircle className="text-green-400" size={24} /></div>)}
                          <button onClick={() => removeImage(image.id)} className="absolute top-2 left-2 opacity-0 group-hover:opacity-100 transition-opacity floating-btn !w-8 !h-8 !bg-red-400/20 !border-red-400/50">
                            <Trash2 size={14} className="text-red-400" />
                          </button>
                        </div>
                        <div className="p-3">
                          <p className="text-xs text-white/80 truncate">{image.file.name}</p>
                          <p className="text-[10px] text-white/50">{(image.file.size / 1024).toFixed(1)} KB</p>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </section>
              )}
            </motion.div>
          )}
          {activeTab === 'batch' && (
            <motion.div key="batch" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-6">
              <section className="glass-panel p-6">
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2 gradient-text"><Layers className="text-cyan-400" /> Procesamiento por Lotes</h2>
                <p className="text-white/70 mb-6">Procesa hasta 50 imagenes simultaneamente</p>
                <div onClick={() => fileInputRef.current?.click()} className="border-2 border-dashed border-fuchsia-400/30 rounded-2xl p-16 text-center cursor-pointer hover:border-fuchsia-400/60 transition-all">
                  <input ref={fileInputRef} type="file" multiple accept="image/*" onChange={(e) => handleFileUpload(e.target.files)} className="hidden" />
                  <Upload className="text-fuchsia-400 mx-auto mb-4" size={48} />
                  <h3 className="text-xl font-bold mb-2">Selecciona multiples imagenes</h3>
                  <p className="text-white/60">Maximo 50 archivos por lote</p>
                </div>
              </section>
            </motion.div>
          )}
          {activeTab === 'protection' && (
            <motion.div key="protection" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-6">
              <section className="glass-panel p-6">
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2 gradient-text"><Shield className="text-cyan-400" /> Fortaleza Digital</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="holo-card p-6">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="floating-btn !w-12 !h-12 !animate-none"><Lock className="text-cyan-400" size={24} /></div>
                      <div><h3 className="font-bold text-lg">GhostMode</h3><p className="text-xs text-white/60">Anti-Deteccion IA</p></div>
                    </div>
                    <p className="text-sm text-white/70 mb-4">Inyecta ruido adversarial imperceptible que confunde detectores de IA.</p>
                  </div>
                  <div className="holo-card p-6">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="floating-btn !w-12 !h-12 !animate-none"><Camera className="text-fuchsia-400" size={24} /></div>
                      <div><h3 className="font-bold text-lg">Metadatos DSLR</h3><p className="text-xs text-white/60">EXIF Profesional</p></div>
                    </div>
                    <p className="text-sm text-white/70 mb-4">Genera metadatos EXIF realistas de camaras profesionales.</p>
                  </div>
                </div>
              </section>
            </motion.div>
          )}
          {activeTab === 'platforms' && (
            <motion.div key="platforms" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-6">
              <section className="glass-panel p-6">
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2 gradient-text"><Globe className="text-cyan-400" /> Ecosistema Multi-Plataforma</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="holo-card p-6">
                    <div className="flex items-center gap-3 mb-4"><Twitter className="text-cyan-400" size={32} /><h3 className="font-bold text-lg">Twitter/X</h3></div>
                    <ul className="text-sm text-white/70 space-y-2 mb-4"><li>• Max: 1600x900px</li><li>• Formato: JPG/PNG</li><li>• Tamano: &lt; 5MB</li></ul>
                  </div>
                  <div className="holo-card p-6">
                    <div className="flex items-center gap-3 mb-4"><ImageIcon className="text-fuchsia-400" size={32} /><h3 className="font-bold text-lg">Pixiv</h3></div>
                    <ul className="text-sm text-white/70 space-y-2 mb-4"><li>• Max: 2480x3508px</li><li>• Formato: JPG/PNG</li><li>• Tamano: &lt; 20MB</li></ul>
                  </div>
                  <div className="holo-card p-6">
                    <div className="flex items-center gap-3 mb-4"><Sparkles className="text-cyan-400" size={32} /><h3 className="font-bold text-lg">Patreon</h3></div>
                    <ul className="text-sm text-white/70 space-y-2 mb-4"><li>• Sin limite</li><li>• Cualquier formato</li><li>• ZIPs permitidos</li></ul>
                  </div>
                </div>
              </section>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
      <footer className="border-t border-white/10 mt-12 py-6">
        <div className="max-w-[98vw] mx-auto px-6 text-center text-sm text-white/50">
          <p>Saneador Pro AI - Hyperland Edition v2.0</p>
          <p className="mt-1">Creado para artistas de Patreon, Pixiv y Twitter</p>
        </div>
      </footer>
    </div>
  )
}

export default App
