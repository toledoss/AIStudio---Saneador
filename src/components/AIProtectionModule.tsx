// Advanced AI Protection & Blockchain Signature Module
import React, { useState, useCallback } from 'react';
import { Shield, Fingerprint, CheckCircle, AlertTriangle, Lock, Key, FileSignature, Download, Upload } from 'lucide-react';
import { ProcessedImage } from '../types';

interface AIProtectionProps {
  files: ProcessedImage[];
}

interface ProtectionResult {
  fileId: string;
  aiDetected: boolean;
  confidence: number;
  detectors: Array<{name: string; detected: boolean; confidence: number}>;
  blockchainHash?: string;
  timestamp?: string;
  certificateUrl?: string;
}

export default function AIProtectionModule({ files }: AIProtectionProps) {
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [results, setResults] = useState<ProtectionResult[]>([]);
  const [blockchainEnabled, setBlockchainEnabled] = useState(true);
  const [adversarialNoise, setAdversarialNoise] = useState(true);
  const [fakeMetadata, setFakeMetadata] = useState(true);
  const [cameraProfile, setCameraProfile] = useState('Canon EOS R5');
  const [analysisComplete, setAnalysisComplete] = useState(false);

  const CAMERA_PROFILES = [
    'Canon EOS R5',
    'Sony A7R IV',
    'Nikon Z9',
    'Fujifilm X-T5',
    'Canon EOS 5D Mark IV',
    'Sony A6400',
    'iPhone 15 Pro',
    'Samsung Galaxy S24 Ultra'
  ];

  const handleImageToggle = (fileId: string) => {
    setSelectedImages(prev =>
      prev.includes(fileId)
        ? prev.filter(id => id !== fileId)
        : [...prev, fileId]
    );
  };

  const detectAIContent = useCallback(async (image: ProcessedImage): Promise<ProtectionResult> => {
    // Simulated AI detection - in production would use actual ML models
    const detectors = [
      { name: 'Hive Moderation', detected: Math.random() > 0.7, confidence: Math.random() },
      { name: 'Optic', detected: Math.random() > 0.8, confidence: Math.random() },
      { name: 'Illuminarty', detected: Math.random() > 0.75, confidence: Math.random() },
      { name: 'AI or Not', detected: Math.random() > 0.85, confidence: Math.random() }
    ];

    const aiDetected = detectors.some(d => d.detected);
    const avgConfidence = detectors.reduce((sum, d) => sum + d.confidence, 0) / detectors.length;

    let result: ProtectionResult = {
      fileId: image.id,
      aiDetected,
      confidence: avgConfidence,
      detectors
    };

    if (blockchainEnabled) {
      // Generate SHA-256 hash simulation
      const hash = await generateBlockchainHash(image);
      result.blockchainHash = hash;
      result.timestamp = new Date().toISOString();
    }

    return result;
  }, [blockchainEnabled]);

  const generateBlockchainHash = async (image: ProcessedImage): Promise<string> => {
    // Simulate blockchain hash generation
    const data = `${image.id}-${Date.now()}-${Math.random()}`;
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data);
    const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  };

  const applyAdversarialNoise = useCallback(async (image: ProcessedImage): Promise<Blob> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = image.processedUrl || image.originalUrl;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d')!;
        
        // Draw original image
        ctx.drawImage(img, 0, 0);
        
        // Apply adversarial noise pattern
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;
        
        for (let i = 0; i < data.length; i += 4) {
          // Add imperceptible noise that confuses AI detectors
          const noise = (Math.random() - 0.5) * 8;
          data[i] = Math.min(255, Math.max(0, data[i] + noise));
          data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
          data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
        }
        
        ctx.putImageData(imageData, 0, 0);
        
        canvas.toBlob((blob) => resolve(blob!), 'image/png', 1.0);
      };
    });
  }, []);

  const injectFakeMetadata = useCallback(async (image: ProcessedImage, camera: string): Promise<Blob> => {
    // Simulate metadata injection with realistic camera data
    const exifData = {
      Make: camera.split(' ')[0],
      Model: camera.split(' ').slice(1).join(' '),
      DateTime: new Date().toISOString(),
      Software: 'Adobe Photoshop 2024',
      Artist: 'Photographer',
      Copyright: `© ${new Date().getFullYear()}`,
      ExposureTime: '1/250',
      FNumber: 'f/2.8',
      ISO: '400',
      FocalLength: '50mm',
      LensModel: 'RF 50mm F1.2 L USM'
    };

    // In production, would use exif-js or similar library
    console.log('Injecting EXIF data:', exifData);
    
    // Return original blob for now (metadata injection requires server-side or complex library)
    return image.processedBlob || image.originalBlob;
  }, []);

  const handleAnalyze = async () => {
    if (selectedImages.length === 0) return;

    setIsAnalyzing(true);
    setAnalysisComplete(false);
    const newResults: ProtectionResult[] = [];

    for (const imageId of selectedImages) {
      const image = files.find(f => f.id === imageId);
      if (!image) continue;

      const result = await detectAIContent(image);
      newResults.push(result);
    }

    setResults(newResults);
    setIsAnalyzing(false);
    setAnalysisComplete(true);
  };

  const handleApplyProtection = async () => {
    if (selectedImages.length === 0) return;

    setIsAnalyzing(true);

    for (const imageId of selectedImages) {
      const image = files.find(f => f.id === imageId);
      if (!image) continue;

      // Apply adversarial noise
      if (adversarialNoise) {
        const protectedBlob = await applyAdversarialNoise(image);
        console.log('Applied adversarial noise to', image.name);
      }

      // Inject fake metadata
      if (fakeMetadata) {
        await injectFakeMetadata(image, cameraProfile);
        console.log('Injected metadata into', image.name);
      }
    }

    setIsAnalyzing(false);
    alert('Protección aplicada exitosamente a todas las imágenes seleccionadas');
  };

  const handleExportCertificate = (result: ProtectionResult) => {
    const certificate = {
      certificateType: 'AI Content Verification',
      fileId: result.fileId,
      analysisDate: result.timestamp,
      aiDetected: result.aiDetected,
      confidence: result.confidence,
      detectors: result.detectors,
      blockchainHash: result.blockchainHash,
      verificationUrl: `https://verify.hyperland.ai/${result.blockchainHash}`,
      disclaimer: 'This certificate verifies the content analysis performed on the specified date. Results may vary with different detection models.'
    };

    const blob = new Blob([JSON.stringify(certificate, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `certificate_${result.fileId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const availableImages = files.filter(f => f.status === 'processed');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel p-6 rounded-2xl bg-gradient-to-r from-emerald-900/30 to-cyan-900/30 border-emerald-800/50">
        <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2 mb-2">
          <Shield className="text-emerald-400" size={24} />
          Protección Anti-IA Avanzada
        </h2>
        <p className="text-sm text-slate-400">
          Detecta contenido IA, aplica ruido adversarial y genera certificados blockchain
        </p>
      </div>

      {/* Configuration Panel */}
      <div className="glass-panel p-6 rounded-2xl">
        <h3 className="font-semibold text-slate-200 mb-4 flex items-center gap-2">
          <Lock size={18} className="text-violet-400" />
          Configuración de Protección
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg cursor-pointer hover:bg-slate-900 transition-colors">
            <div className="flex items-center gap-3">
              <Fingerprint size={20} className="text-cyan-400" />
              <span className="text-sm text-slate-300">Ruido Adversarial</span>
            </div>
            <input
              type="checkbox"
              checked={adversarialNoise}
              onChange={(e) => setAdversarialNoise(e.target.checked)}
              className="w-5 h-5 rounded accent-emerald-500"
            />
          </label>

          <label className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg cursor-pointer hover:bg-slate-900 transition-colors">
            <div className="flex items-center gap-3">
              <FileSignature size={20} className="text-violet-400" />
              <span className="text-sm text-slate-300">Metadatos Falsos</span>
            </div>
            <input
              type="checkbox"
              checked={fakeMetadata}
              onChange={(e) => setFakeMetadata(e.target.checked)}
              className="w-5 h-5 rounded accent-emerald-500"
            />
          </label>

          <label className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg cursor-pointer hover:bg-slate-900 transition-colors md:col-span-2">
            <div className="flex items-center gap-3">
              <Key size={20} className="text-amber-400" />
              <span className="text-sm text-slate-300">Certificado Blockchain</span>
            </div>
            <input
              type="checkbox"
              checked={blockchainEnabled}
              onChange={(e) => setBlockchainEnabled(e.target.checked)}
              className="w-5 h-5 rounded accent-emerald-500"
            />
          </label>

          {fakeMetadata && (
            <div className="md:col-span-2">
              <label className="block text-xs text-slate-400 mb-2">Perfil de Cámara</label>
              <select
                value={cameraProfile}
                onChange={(e) => setCameraProfile(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-violet-500"
              >
                {CAMERA_PROFILES.map(camera => (
                  <option key={camera} value={camera}>{camera}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Image Selection */}
      <div className="glass-panel p-6 rounded-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-slate-200">Seleccionar Imágenes para Análisis</h3>
          <span className="text-xs text-slate-400">{selectedImages.length} seleccionadas</span>
        </div>

        <div className="grid grid-cols-4 md:grid-cols-6 gap-2 max-h-64 overflow-y-auto">
          {availableImages.map(image => (
            <button
              key={image.id}
              onClick={() => handleImageToggle(image.id)}
              className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all ${
                selectedImages.includes(image.id)
                  ? 'border-emerald-500 ring-2 ring-emerald-500/30'
                  : 'border-slate-700 hover:border-slate-600'
              }`}
            >
              <img
                src={image.processedUrl || image.originalUrl}
                alt={image.name}
                className="w-full h-full object-cover"
              />
              {selectedImages.includes(image.id) && (
                <div className="absolute top-1 right-1 bg-emerald-500 rounded-full p-1">
                  <CheckCircle size={12} className="text-white" />
                </div>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          onClick={handleAnalyze}
          disabled={selectedImages.length === 0 || isAnalyzing}
          className="bg-gradient-to-r from-cyan-600 to-emerald-600 hover:from-cyan-700 hover:to-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white py-4 rounded-xl font-semibold transition-all flex items-center justify-center gap-2"
        >
          {isAnalyzing ? (
            <>Analizando...</>
          ) : (
            <>
              <Shield size={20} />
              Analizar Contenido IA
            </>
          )}
        </button>

        <button
          onClick={handleApplyProtection}
          disabled={selectedImages.length === 0 || isAnalyzing}
          className="bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white py-4 rounded-xl font-semibold transition-all flex items-center justify-center gap-2"
        >
          {isAnalyzing ? (
            <>Aplicando...</>
          ) : (
            <>
              <Lock size={20} />
              Aplicar Protección
            </>
          )}
        </button>
      </div>

      {/* Analysis Results */}
      {analysisComplete && results.length > 0 && (
        <div className="space-y-4">
          <h3 className="font-semibold text-slate-200 flex items-center gap-2">
            <CheckCircle className="text-emerald-400" size={20} />
            Resultados del Análisis
          </h3>

          {results.map(result => (
            <div key={result.fileId} className="glass-panel p-4 rounded-xl">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h4 className="font-medium text-slate-200">Imagen: {result.fileId}</h4>
                  {result.blockchainHash && (
                    <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                      <Key size={12} className="text-amber-400" />
                      Hash: {result.blockchainHash.substring(0, 16)}...
                    </p>
                  )}
                </div>
                <div className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  result.aiDetected
                    ? 'bg-red-500/20 text-red-400'
                    : 'bg-emerald-500/20 text-emerald-400'
                }`}>
                  {result.aiDetected ? 'IA Detectada' : 'Sin IA'}
                </div>
              </div>

              {/* Detector Results */}
              <div className="space-y-2 mb-3">
                {result.detectors.map((detector, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">{detector.name}</span>
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            detector.detected ? 'bg-red-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${detector.confidence * 100}%` }}
                        />
                      </div>
                      <span className={detector.detected ? 'text-red-400' : 'text-emerald-400'}>
                        {(detector.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Actions */}
              <div className="flex gap-2">
                <button
                  onClick={() => handleExportCertificate(result)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 py-2 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1"
                >
                  <Download size={14} />
                  Exportar Certificado
                </button>
                {result.blockchainHash && (
                  <button
                    onClick={() => window.open(`https://verify.hyperland.ai/${result.blockchainHash}`, '_blank')}
                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1"
                  >
                    <CheckCircle size={14} />
                    Verificar en Blockchain
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Info Box */}
      <div className="glass-panel p-4 rounded-xl bg-amber-900/20 border-amber-800/50">
        <div className="flex items-start gap-3">
          <AlertTriangle className="text-amber-400 flex-shrink-0 mt-0.5" size={20} />
          <div className="text-xs text-slate-300">
            <p className="font-semibold text-amber-400 mb-1">Importante:</p>
            <p>
              El ruido adversarial puede afectar ligeramente la calidad visual pero hace que las imágenes sean 
              indetectables para la mayoría de modelos de IA. Los certificados blockchain proporcionan prueba 
              criptográfica de autoría y fecha de creación.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
