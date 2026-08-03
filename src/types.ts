export interface SanitizationSettings {
  stripMetadata: boolean;
  obfuscateAIWatermark: boolean; // Performs pixel resampling & micro-noise
  customMessage: string;
  spoofDevice: string; // Used internally to represent selected program (e.g., 'none', 'krita', 'photoshop', 'clipstudio', 'gimp', 'custom')
  customDevice?: string; // custom program text if spoofDevice === 'custom'
  preserveResolution: boolean; // Keeps original 1:1 image resolution
  exportQuality: number; // Export quality between 0.8 and 1.0
  optimizeFileSize: boolean; // Performs lossless/near-lossless size optimization (e.g., optimized quantization, progressive JPEG, smart encoding)
  exportFormat: 'original' | 'png' | 'jpeg' | 'webp'; // Target export format
  addVisualWatermark: boolean; // overlay text watermark at designated position
  visualWatermarkText: string; // custom watermark text (e.g., socials)
  visualWatermarkOpacity: number; // watermark opacity scale (0.0 to 1.0)
  visualWatermarkPosition: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'auto'; // designated corner for watermark
  visualWatermarkStyle?: 'digital-clean' | 'social-pill' | 'social-clean';
  autoEnhance?: boolean;
  aestheticNoise?: boolean;
  maxResolution?: number; // Maximum dimension in pixels (0 for unlimited/disabled)
  artisticPreprocess?: boolean;
  artisticTemperature?: number;
  artisticTint?: number;
  artisticContrast?: number;
  artisticSaturation?: number;
  artisticBrightness?: number;
  artisticPreset?: 'custom' | 'none' | 'anime-vivid' | 'warm-vintage' | 'cool-clean' | 'cinematic-shadows';
}

export type ImageStatus = 'pending' | 'processing' | 'processed' | 'failed';

export interface ProcessedImage {
  id: string;
  name: string;
  originalSize: number;
  processedSize?: number;
  originalUrl: string;
  processedUrl?: string;
  originalBlob: Blob;
  processedBlob?: Blob;
  status: ImageStatus;
  error?: string;
  metadataCleaned: string[]; // List of things cleaned
  customMessageInjected: boolean;
  width?: number; // visual dimensions
  height?: number;
  watermarkPositionOverride?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'auto';
}
