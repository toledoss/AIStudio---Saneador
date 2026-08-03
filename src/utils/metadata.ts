import { SanitizationSettings } from '../types';

/**
 * CRC32 calculator for PNG chunks
 */
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let k = n;
    for (let i = 0; i < 8; i++) {
      if (k & 1) {
        k = 0xedb88320 ^ (k >>> 1);
      } else {
        k >>>= 1;
      }
    }
    table[n] = k;
  }
  for (let i = 0; i < data.length; i++) {
    c = table[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Creates a valid PNG tEXt Chunk which stores comments and properties
 */
function createPNGTextChunk(key: string, value: string): Uint8Array {
  const encoder = new TextEncoder();
  const keyBytes = encoder.encode(key);
  const valueBytes = encoder.encode(value);
  
  const typeBytes = encoder.encode("tEXt");
  
  // Data: key, null byte, value
  const dataBytes = new Uint8Array(keyBytes.length + 1 + valueBytes.length);
  dataBytes.set(keyBytes, 0);
  dataBytes[keyBytes.length] = 0x00;
  dataBytes.set(valueBytes, keyBytes.length + 1);
  
  const crcPayload = new Uint8Array(typeBytes.length + dataBytes.length);
  crcPayload.set(typeBytes, 0);
  crcPayload.set(dataBytes, typeBytes.length);
  
  const chunkCrc = crc32(crcPayload);
  
  const totalLength = 4 + 4 + dataBytes.length + 4;
  const chunk = new Uint8Array(totalLength);
  const view = new DataView(chunk.buffer);
  
  view.setUint32(0, dataBytes.length, false); // Length
  chunk.set(typeBytes, 8 - 4); // Type starts at 4
  chunk.set(dataBytes, 8); // Data starts at 8
  view.setUint32(8 + dataBytes.length, chunkCrc, false); // CRC
  
  return chunk;
}

/**
 * Creates a JPEG COM (Comment) chunk
 */
function createJPEGCommentChunk(message: string): Uint8Array {
  const encoder = new TextEncoder();
  const msgBytes = encoder.encode(message);
  const length = msgBytes.length + 2;
  const chunk = new Uint8Array(4 + msgBytes.length);
  chunk[0] = 0xFF;
  chunk[1] = 0xFE;
  chunk[2] = (length >> 8) & 0xFF;
  chunk[3] = length & 0xFF;
  chunk.set(msgBytes, 4);
  return chunk;
}

/**
 * Inspects a PNG or JPEG file for metadata structures
 */
export async function inspectImageMetadata(file: File | Blob): Promise<{
  software?: string;
  hasAIInfo: boolean;
  metadataCleanedList: string[];
  rawMetadata: { key: string; value: string }[];
}> {
  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const rawMetadata: { key: string; value: string }[] = [];
  let software: string | undefined;
  let hasAIInfo = false;
  const metadataCleanedList: string[] = [];

  // PNG
  if (bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71) {
    let pos = 8;
    const decoder = new TextDecoder("utf-8");
    
    while (pos < bytes.length - 12) {
      if (pos + 8 >= bytes.length) break;
      const length = (bytes[pos] << 24) | (bytes[pos+1] << 16) | (bytes[pos+2] << 8) | bytes[pos+3];
      const typeBytes = bytes.slice(pos + 4, pos + 8);
      const type = String.fromCharCode(...typeBytes);
      
      if (pos + 8 + length > bytes.length) break;

      if (type === 'tEXt' || type === 'iTXt') {
        const dataBytes = bytes.slice(pos + 8, pos + 8 + length);
        let nullPos = 0;
        while (nullPos < dataBytes.length && dataBytes[nullPos] !== 0) {
          nullPos++;
        }
        const key = decoder.decode(dataBytes.slice(0, nullPos));
        let value = "";
        
        if (type === 'tEXt') {
          value = decoder.decode(dataBytes.slice(nullPos + 1));
        } else {
          // iTXt text parsing (skipping compression flags and language tags)
          let textPos = nullPos + 3;
          while (textPos < dataBytes.length && dataBytes[textPos] !== 0) textPos++;
          textPos++;
          while (textPos < dataBytes.length && dataBytes[textPos] !== 0) textPos++;
          textPos++;
          value = decoder.decode(dataBytes.slice(textPos));
        }
        
        rawMetadata.push({ key, value });
        if (key.toLowerCase() === 'software') {
          software = value;
        }
        
        const lowerVal = value.toLowerCase();
        const lowerKey = key.toLowerCase();
        if (
          lowerVal.includes("midjourney") || 
          lowerVal.includes("stable diffusion") || 
          lowerVal.includes("dall") || 
          lowerVal.includes("sdxl") || 
          lowerVal.includes("ai generated") ||
          lowerKey.includes("parameters") || // Stable Diffusion text
          lowerKey.includes("prompt")
        ) {
          hasAIInfo = true;
        }
      } else if (type === 'zTXt') {
        const dataBytes = bytes.slice(pos + 8, pos + 8 + length);
        let nullPos = 0;
        while (nullPos < dataBytes.length && dataBytes[nullPos] !== 0) nullPos++;
        const key = decoder.decode(dataBytes.slice(0, nullPos));
        rawMetadata.push({ key, value: "[Bloque textual comprimido zTXt]" });
        if (key.toLowerCase() === 'parameters' || key.toLowerCase() === 'prompt') {
          hasAIInfo = true;
        }
      } else if (type === 'eXIf') {
        rawMetadata.push({ key: "Segmento EXIF", value: `${length} bytes de datos EXIF` });
      } else if (type === 'iCCP') {
        rawMetadata.push({ key: "Perfil de Color iCCP", value: `${length} bytes de espectro de color (potencialmente contiene firmas de software)` });
      }
      
      pos += 8 + length + 4;
    }
  } 
  // JPEG
  else if (bytes[0] === 0xFF && bytes[1] === 0xD8) {
    let pos = 2;
    const decoder = new TextDecoder("utf-8");
    
    while (pos < bytes.length - 4) {
      if (bytes[pos] !== 0xFF) {
        pos++;
        continue;
      }
      
      const marker = bytes[pos + 1];
      if (marker === 0xD9 || marker === 0xDA) {
        break; // SOS or EOI
      }
      
      const len = (bytes[pos + 2] << 8) | bytes[pos + 3];
      if (pos + 2 + len > bytes.length) break;

      if (marker >= 0xE0 && marker <= 0xEF) {
        const appNum = marker - 0xE0;
        const dataBytes = bytes.slice(pos + 4, pos + 2 + len);
        
        if (marker === 0xE1) {
          const sig = decoder.decode(dataBytes.slice(0, Math.min(60, dataBytes.length)));
          if (sig.includes("Exif")) {
            rawMetadata.push({ key: "Datos EXIF (APP1)", value: "Información técnica de cámara y fecha." });
          } else if (sig.includes("adobe") || sig.includes("ns.adobe.com")) {
            rawMetadata.push({ key: "Metadatos XMP de IA (APP1)", value: "Información de autoría digital, firmas de edición y metadatos de IA." });
            hasAIInfo = true;
          } else {
            rawMetadata.push({ key: "Datos Auxiliares (APP1)", value: `${len} bytes de parámetros de metatags.` });
          }
        } else if (marker === 0xED) {
          rawMetadata.push({ key: "Photoshop IRB (APP13)", value: "Datos de guardado e historia IPTC." });
        } else {
          rawMetadata.push({ key: `Marcador de Sistema APP${appNum}`, value: `${len} bytes de parámetros.` });
        }
        
        // Scan dataBytes for AI keywords
        const strVal = decoder.decode(dataBytes.slice(0, Math.min(2000, dataBytes.length)));
        const lowerStr = strVal.toLowerCase();
        if (
          lowerStr.includes("stable") ||
          lowerStr.includes("midjourney") ||
          lowerStr.includes("dall-e") ||
          lowerStr.includes("adobe content credentials") ||
          lowerStr.includes("synthid") ||
          lowerStr.includes("ai generated")
        ) {
          hasAIInfo = true;
        }
      } else if (marker === 0xFE) {
        const dataBytes = bytes.slice(pos + 4, pos + 2 + len);
        const text = decoder.decode(dataBytes);
        rawMetadata.push({ key: "Comentario de Imagen (COM)", value: text });
        if (text.toLowerCase().includes("ai") || text.toLowerCase().includes("diffusion") || text.toLowerCase().includes("midjourney")) {
          hasAIInfo = true;
        }
      }
      
      pos += 2 + len;
    }
  }

  // Count which types of metadata we've detected
  rawMetadata.forEach((item) => {
    if (item.key.includes("EXIF")) metadataCleanedList.push("Metadatos EXIF de Cámara");
    if (item.key.includes("XMP") || item.value.includes("XMP")) metadataCleanedList.push("Firmas Digitales XMP");
    if (item.key.includes("Photoshop") || item.key.includes("APP13")) metadataCleanedList.push("Historial de Recursos IPTC/Photoshop");
    if (item.key.includes("tEXt") || item.key.includes("iTXt") || item.key.includes("zTXt")) {
      metadataCleanedList.push(`Etiqueta PNG (${item.key})`);
    }
    if (item.key.includes("Comentario")) metadataCleanedList.push("Comentarios Ocultos COM");
  });

  // Unique elements
  const uniqueCleanedList = Array.from(new Set(metadataCleanedList));

  return {
    software,
    hasAIInfo,
    metadataCleanedList: uniqueCleanedList.length > 0 ? uniqueCleanedList : ["Marcas de agua digitales", "Logs internos de generación"],
    rawMetadata
  };
}

/**
 * Analyzes the 4 major corners of the canvas and detects the least interfering/annoying
 * corner (lowest luminance and lowest visual complexity) to place a watermark badge.
 */
function findLeastIntrusiveCorner(ctx: CanvasRenderingContext2D, width: number, height: number): 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' {
  const sizeX = Math.max(20, Math.floor(width * 0.15));
  const sizeY = Math.max(20, Math.floor(height * 0.15));

  const corners = [
    { name: 'top-left' as const, x: 0, y: 0 },
    { name: 'top-right' as const, x: width - sizeX, y: 0 },
    { name: 'bottom-left' as const, x: 0, y: height - sizeY },
    { name: 'bottom-right' as const, x: width - sizeX, y: height - sizeY },
  ];

  let bestCorner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' = 'top-left';
  let minScore = Infinity;

  for (const corner of corners) {
    try {
      const x = Math.max(0, Math.min(width - 1, corner.x));
      const y = Math.max(0, Math.min(height - 1, corner.y));
      const w = Math.min(sizeX, width - x);
      const h = Math.min(sizeY, height - y);

      if (w <= 0 || h <= 0) continue;

      const imgData = ctx.getImageData(x, y, w, h);
      const data = imgData.data;

      let sumLuminance = 0;
      let count = 0;

      // Sample every 16th pixel for high computational speed
      for (let i = 0; i < data.length; i += 16) {
        const r = data[i];
        const g = data[i+1];
        const b = data[i+2];
        const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        sumLuminance += luminance;
        count++;
      }

      const avgLuminance = sumLuminance / (count || 1);

      let sumVariance = 0;
      for (let i = 0; i < data.length; i += 16) {
        const r = data[i];
        const g = data[i+1];
        const b = data[i+2];
        const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        sumVariance += Math.pow(luminance - avgLuminance, 2);
      }
      const variance = Math.sqrt(sumVariance / (count || 1));

      // Scoring model: darker luminance (40%) and flatter/less busy background (60%) combined.
      // A lower score identifies a clean, dark backdrop which is the least visually intrusive.
      const score = (avgLuminance * 0.4) + (variance * 0.6);

      if (score < minScore) {
        minScore = score;
        bestCorner = corner.name;
      }
    } catch (e) {
      // safe fallback on error or browser context limits
    }
  }

  return bestCorner;
}

/**
 * Normalizes an image through canvas to wipe EXIF/metadata chunks,
 * and optionally applies digital watermark scramble algorithms (rescaling + noise)
 */
export async function sanitizeImageAndRebuild(
  file: File,
  settings: SanitizationSettings,
  onDimensionsObtained?: (width: number, height: number) => void
): Promise<{ blob: Blob; width: number; height: number; wipedKeys: string[] }> {
  
  // Read first for analytics/detection
  const inspectionResult = await inspectImageMetadata(file);

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const width = img.width;
        const height = img.height;
        if (onDimensionsObtained) {
          onDimensionsObtained(width, height);
        }

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error("No se pudo instanciar el canvas HTML5"));
          return;
        }

        // 1. DIGITAL WATERMARK SCRAMBLER
        // Standard digital watermarks (such as SynthID or hidden periodic visual watermarks)
        // are highly sensitive to resampling, stretching and pixel channel noise.
        // We slightly downscale (99.8%) and resample to break the high frequency coherence,
        // unless 'preserveResolution' is enabled where we keep original 1:1 dimensions.
        let targetWidth = width;
        let targetHeight = height;

        if (settings.maxResolution && settings.maxResolution > 0) {
          if (width > settings.maxResolution || height > settings.maxResolution) {
            const aspect = width / height;
            if (width > height) {
              targetWidth = settings.maxResolution;
              targetHeight = Math.round(settings.maxResolution / aspect);
            } else {
              targetHeight = settings.maxResolution;
              targetWidth = Math.round(settings.maxResolution * aspect);
            }
          }
        } else if (settings.obfuscateAIWatermark && !settings.preserveResolution) {
          targetWidth = Math.round(width * 0.998);
          targetHeight = Math.round(height * 0.998);
          // Minimum safe dimension
          if (targetWidth < 10) targetWidth = width;
          if (targetHeight < 10) targetHeight = height;
        }

        canvas.width = targetWidth;
        canvas.height = targetHeight;

        // Draw with high quality filtering/smoothing to blend pixel-stretching
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        
        if (settings.autoEnhance) {
          ctx.filter = 'contrast(1.05) saturate(1.1) brightness(1.02)';
        }
        
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        ctx.filter = 'none';

        // Apply Artistic Pre-processing (White balance and color correction)
        if (settings.artisticPreprocess) {
          try {
            const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
            const data = imgData.data;
            
            const tempVal = settings.artisticTemperature !== undefined ? settings.artisticTemperature : 0; // -50 to 50
            const tintVal = settings.artisticTint !== undefined ? settings.artisticTint : 0; // -50 to 50
            const contrastVal = settings.artisticContrast !== undefined ? settings.artisticContrast : 0; // -50 to 50
            const saturationVal = settings.artisticSaturation !== undefined ? settings.artisticSaturation : 0; // -50 to 50
            const brightnessVal = settings.artisticBrightness !== undefined ? settings.artisticBrightness : 0; // -50 to 50
            
            // Temperature coefficients (Warm = boost red/orange, Cool = boost blue/cyan)
            const tR = tempVal > 0 ? tempVal * 0.6 : tempVal * 0.2;
            const tB = tempVal > 0 ? -tempVal * 0.4 : -tempVal * 0.8;
            const tG = tempVal * 0.1; // subtle green boost with warmth
            
            // Tint coefficients (Magenta vs Green)
            const tinG = -tintVal * 0.5;
            const tinR = tintVal * 0.25;
            const tinB = tintVal * 0.25;
            
            const bOffset = brightnessVal * 2.55;
            
            const cFactor = contrastVal >= 0 
              ? 1 + contrastVal / 50 
              : 1 + contrastVal / 100;
              
            const sFactor = saturationVal >= 0
              ? 1 + saturationVal / 50
              : 1 + saturationVal / 100;
              
            for (let i = 0; i < data.length; i += 4) {
              let r = data[i];
              let g = data[i+1];
              let b = data[i+2];
              
              // 1. White Balance (Temperature & Tint)
              r += tR + tinR;
              g += tG + tinG;
              b += tB + tinB;
              
              // 2. Brightness
              r += bOffset;
              g += bOffset;
              b += bOffset;
              
              // 3. Contrast (around mid-point 128)
              r = (r - 128) * cFactor + 128;
              g = (g - 128) * cFactor + 128;
              b = (b - 128) * cFactor + 128;
              
              // 4. Saturation
              const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
              r = lum + (r - lum) * sFactor;
              g = lum + (g - lum) * sFactor;
              b = lum + (b - lum) * sFactor;
              
              // Write back clamped
              data[i] = Math.max(0, Math.min(255, r));
              data[i+1] = Math.max(0, Math.min(255, g));
              data[i+2] = Math.max(0, Math.min(255, b));
            }
            ctx.putImageData(imgData, 0, 0);
          } catch (e) {
            console.error("Error applying artistic preprocessing:", e);
          }
        }

        // 1.5 VISUAL WATERMARK OVERLAY WITH CORNER ALIGNMENT & AUTODETECT
        if (settings.addVisualWatermark && settings.visualWatermarkText) {
          ctx.save();
          
          // Calculate dynamic font size based on image width
          // 1.8% of width, with safety bounds between 13px and 120px for high-res images
          const fontSize = Math.max(13, Math.min(120, Math.round(targetWidth * 0.018)));
          ctx.font = `bold ${fontSize}px "Inter", "Segoe UI", -apple-system, sans-serif`;
          
          const lines = settings.visualWatermarkText.split('\n');
          // Responsive padding from edges (2% of width/height)
          const paddingX = Math.max(15, Math.round(targetWidth * 0.02));
          const paddingY = Math.max(15, Math.round(targetHeight * 0.02));
          const isPill = settings.visualWatermarkStyle === 'social-pill';
          const isSocialClean = settings.visualWatermarkStyle === 'social-clean';
          const lineHeight = isPill ? fontSize * 2.2 : fontSize * 1.55; // Expanded spacing for pills to prevent overlap on vertical images
          ctx.globalAlpha = settings.visualWatermarkOpacity !== undefined ? settings.visualWatermarkOpacity : 0.7;

          // Safe character tracking (letter spacing) for crisp display typography
          try {
            // @ts-ignore - letterSpacing is supported in modern browsers/environments
            if ('letterSpacing' in ctx) {
              // @ts-ignore
              ctx.letterSpacing = `${Math.max(1, Math.round(fontSize * 0.05))}px`;
            }
          } catch (e) {
            // Safe fallback back for environments without native letter spacing
          }

          // Resolve watermark corner: top-left, top-right, bottom-left, bottom-right
          let placement: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' = 'top-left';
          if (settings.visualWatermarkPosition && settings.visualWatermarkPosition !== 'auto') {
            placement = settings.visualWatermarkPosition;
          } else {
            placement = findLeastIntrusiveCorner(ctx, targetWidth, targetHeight);
          }

          // Configure typography alignment based on corner
          let xPosition = paddingX;
          let yStart = paddingY;

          if (placement === 'top-left') {
            ctx.textBaseline = "top";
            ctx.textAlign = "left";
            xPosition = paddingX;
            yStart = paddingY;
          } else if (placement === 'top-right') {
            ctx.textBaseline = "top";
            ctx.textAlign = "right";
            xPosition = targetWidth - paddingX;
            yStart = paddingY;
          } else if (placement === 'bottom-left') {
            ctx.textBaseline = "bottom";
            ctx.textAlign = "left";
            xPosition = paddingX;
            const totalTextHeight = (lines.length - 1) * lineHeight;
            yStart = targetHeight - paddingY - totalTextHeight - (fontSize * 0.2);
          } else if (placement === 'bottom-right') {
            ctx.textBaseline = "bottom";
            ctx.textAlign = "right";
            xPosition = targetWidth - paddingX;
            const totalTextHeight = (lines.length - 1) * lineHeight;
            yStart = targetHeight - paddingY - totalTextHeight - (fontSize * 0.2);
          }
          
          const drawSocials = isPill || isSocialClean;
          
          const xPath = new Path2D("M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.008 4.076H5.078z");
          const patreonPath = new Path2D("M15.38 0A8.62 8.62 0 1 0 24 8.62 8.61 8.61 0 0 0 15.38 0zM0 24h5.45V0H0v24z");
          
          const align = ctx.textAlign;
          
          lines.forEach((line, index) => {
            const yPosition = yStart + (index * lineHeight);
            
            if (drawSocials) {
              const lowerLine = line.toLowerCase();
              let iconType: 'x' | 'patreon' | 'pixiv' | null = null;
              if (lowerLine.includes('twitter') || lowerLine.includes('x.com')) iconType = 'x';
              else if (lowerLine.includes('patreon')) iconType = 'patreon';
              else if (lowerLine.includes('pixiv')) iconType = 'pixiv';
              
              let displayText = line.trim();
              if (iconType === 'x') {
                 displayText = displayText.replace(/.*(x\.com\/|twitter\.com\/|x\/twitter:\s*|twitter:\s*|x:\s*)/i, '').replace(/\/$/, '').trim();
              } else if (iconType === 'patreon') {
                 displayText = displayText.replace(/.*(patreon\.com\/|patreon:\s*)/i, '').replace(/\/$/, '').trim();
              } else if (iconType === 'pixiv') {
                 displayText = displayText.replace(/.*(pixiv\.net\/(?:en\/)?(?:users\/)?|pixiv:\s*)/i, '').replace(/\/$/, '').trim();
              }
              
              ctx.textAlign = 'left';
              const textW = ctx.measureText(displayText).width;
              const iconSize = fontSize * 0.8;
              const spacing = fontSize * 0.4;
              let totalW = textW;
              
              let pixivW = 0;
              if (iconType === 'pixiv') {
                // @ts-ignore
                try { if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'; } catch (e) {}
                ctx.font = `bold ${fontSize * 0.9}px "Inter", "Segoe UI", -apple-system, sans-serif`;
                pixivW = ctx.measureText('pixiv').width;
                totalW += pixivW + spacing * 1.2;
                ctx.font = `bold ${fontSize}px "Inter", "Segoe UI", -apple-system, sans-serif`;
                // @ts-ignore
                try { if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.max(1, Math.round(fontSize * 0.05))}px`; } catch (e) {}
              } else if (iconType) {
                totalW += iconSize + spacing;
              }
              
              let lineX = xPosition;
              if (align === 'right') lineX -= totalW;
              else if (align === 'center') lineX -= totalW / 2;
              
              if (isPill) {
                  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
                  ctx.shadowColor = 'rgba(0,0,0,0.5)';
                  ctx.shadowBlur = 10;
                  const padX = fontSize * 0.8;
                  const padY = fontSize * 0.6;
                  const radius = fontSize * 0.5;
                  
                  ctx.beginPath();
                  let rectY = yPosition;
                  if (ctx.textBaseline === 'top') rectY -= padY * 0.5;
                  else if (ctx.textBaseline === 'bottom') rectY -= fontSize + padY * 0.5;
                  else rectY -= fontSize/2 + padY * 0.8;
                  
                  ctx.roundRect(lineX - padX, rectY - padY * 0.3, totalW + padX*2, fontSize + padY*1.4, radius);
                  ctx.fill();
                  ctx.shadowBlur = 0; 
              }
              
              ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
              if (isSocialClean) {
                  ctx.shadowColor = 'rgba(0,0,0,0.8)';
                  ctx.shadowBlur = 4;
              }
              
              let cursorX = lineX;
              let iconY = yPosition;
              if (ctx.textBaseline === 'top') iconY += fontSize * 0.5;
              else if (ctx.textBaseline === 'bottom') iconY -= fontSize * 0.5;
              
              if (iconType === 'x') {
                  ctx.save();
                  ctx.translate(cursorX, iconY - iconSize / 2.2);
                  ctx.scale(iconSize / 24, iconSize / 24);
                  ctx.fill(xPath);
                  ctx.restore();
                  cursorX += iconSize + spacing;
              } else if (iconType === 'patreon') {
                  ctx.save();
                  ctx.translate(cursorX, iconY - iconSize / 2.2);
                  ctx.scale(iconSize / 24, iconSize / 24);
                  ctx.fill(patreonPath);
                  ctx.restore();
                  cursorX += iconSize + spacing;
              } else if (iconType === 'pixiv') {
                  ctx.font = `bold ${fontSize * 0.9}px "Inter", "Segoe UI", -apple-system, sans-serif`;
                  ctx.fillText('pixiv', cursorX, yPosition);
                  cursorX += pixivW + spacing * 1.2;
                  ctx.font = `bold ${fontSize}px "Inter", "Segoe UI", -apple-system, sans-serif`;
              }
              
              if (isSocialClean) {
                  ctx.strokeStyle = "rgba(0, 0, 0, 0.9)";
                  ctx.lineWidth = Math.max(2, fontSize * 0.22);
                  ctx.lineJoin = "round";
                  ctx.strokeText(displayText, cursorX, yPosition);
              }
              ctx.fillText(displayText, cursorX, yPosition);
              
              ctx.shadowBlur = 0;
              ctx.textAlign = align; // Reset for next line if needed

            } else {
              ctx.strokeStyle = "rgba(0, 0, 0, 0.9)";
              ctx.lineWidth = Math.max(2, fontSize * 0.22);
              ctx.lineJoin = "round";
              ctx.strokeText(line, xPosition, yPosition);
              
              ctx.fillStyle = "rgba(255, 255, 255, 0.98)";
              ctx.fillText(line, xPosition, yPosition);
            }
          });
          
          ctx.restore();
        }

        // Apply Micro-Noise Injection if watermark obfuscation is enabled
        if (settings.obfuscateAIWatermark) {
          const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
          const data = imgData.data;
          
          // Introduce a tiny, invisible sub-pixel level variance to dismantle frequency-domain AI watermarks (SynthID/Digimarc)
          for (let i = 0; i < data.length; i += 4) {
            // Apply +/- 1 or 2 integer modification onRGB channels
            // (very subtle, invisible to eye but breaks watermark's math phase detection)
            const rOffset = Math.floor(Math.random() * 3) - 1; // -1, 0, or 1
            const gOffset = Math.floor(Math.random() * 3) - 1;
            const bOffset = Math.floor(Math.random() * 3) - 1;

            data[i] = Math.min(255, Math.max(0, data[i] + rOffset)); // R
            data[i+1] = Math.min(255, Math.max(0, data[i+1] + gOffset)); // G
            data[i+2] = Math.min(255, Math.max(0, data[i+2] + bOffset)); // B
          }
          ctx.putImageData(imgData, 0, 0);
        }

        // Apply Aesthetic Noise if enabled (increased to 5 as requested for better visibility)
        if (settings.aestheticNoise) {
          const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
          const data = imgData.data;
          
          for (let i = 0; i < data.length; i += 4) {
            const r1 = Math.random();
            const r2 = Math.random();
            const r = Math.sqrt(-2.0 * Math.log(r1)) * Math.cos(2.0 * Math.PI * r2);
            
            const noiseAmount = r * 5; // increased to 5 for better visibility
            
            data[i] = Math.max(0, Math.min(255, data[i] + noiseAmount));     
            data[i+1] = Math.max(0, Math.min(255, data[i+1] + noiseAmount)); 
            data[i+2] = Math.max(0, Math.min(255, data[i+2] + noiseAmount)); 
          }
          ctx.putImageData(imgData, 0, 0);
        }

        // Format to produce (match chosen format, or fallback to original format or standard types)
        let format = file.type;
        if (settings.exportFormat && settings.exportFormat !== 'original') {
          if (settings.exportFormat === 'png') format = 'image/png';
          else if (settings.exportFormat === 'webp') format = 'image/webp';
          else if (settings.exportFormat === 'jpeg') format = 'image/jpeg';
        }

        // Support WebP natively if loaded, otherwise fallback
        if (format !== 'image/png' && format !== 'image/jpeg' && format !== 'image/webp') {
          format = 'image/jpeg';
        }

        // Compute optimal quality
        let quality = settings.exportQuality !== undefined ? settings.exportQuality : 0.98;
        
        // Smart size optimization without losing visual quality
        if (settings.optimizeFileSize) {
          if (format === 'image/jpeg') {
            quality = Math.min(0.93, quality);
          } else if (format === 'image/webp') {
            quality = Math.min(0.91, quality);
          }
        }

        // Asynchronous multi-pass wrapper to guarantee real compression/size optimization!
        (async () => {
          try {
            let selectedQuality = quality;
            let currentBlob: Blob | null = null;

            const makeBlob = (fmt: string, q: number): Promise<Blob | null> => {
              return new Promise((res) => {
                canvas.toBlob((b) => res(b), fmt, q);
              });
            };

            if (settings.optimizeFileSize) {
              if (format === 'image/jpeg' || format === 'image/webp') {
                // First pass with standard balanced quality
                selectedQuality = format === 'image/jpeg' ? 0.86 : 0.82;
                currentBlob = await makeBlob(format, selectedQuality);

                // Safe minimum quality boundary where image is still mathematically high-fidelity but super lightweight
                const minSafeThreshold = format === 'image/jpeg' ? 0.74 : 0.72;
                
                // Iterative reduction loop: if generated image is larger than the original source,
                // we progressively reduce quality to ensure we actually shrink the file footprint.
                while (currentBlob && currentBlob.size >= file.size && selectedQuality > minSafeThreshold) {
                  selectedQuality -= 0.04;
                  const compressedBlob = await makeBlob(format, selectedQuality);
                  if (compressedBlob && compressedBlob.size < currentBlob.size) {
                    currentBlob = compressedBlob;
                  } else {
                    break;
                  }
                }
              } else if (format === 'image/png') {
                // PNG has no quality compression settings in canvas.toBlob.
                // It is very common for standard canvas PNG exports to be 200% to 500% larger than optimized original PNGs.
                // If optimization is enabled, we first generate PNG.
                currentBlob = await makeBlob('image/png', 1.0);
                
                // If it exceeds the original size, we try a flawless, high-quality, lightweight WebP (retains alpha channel perfectly!)
                if (currentBlob && currentBlob.size > file.size) {
                  const webpAlternative = await makeBlob('image/webp', 0.90);
                  if (webpAlternative && webpAlternative.size < file.size) {
                    currentBlob = webpAlternative;
                    format = 'image/webp'; // Change export format dynamically for true optimization
                  }
                }
              } else {
                currentBlob = await makeBlob(format, selectedQuality);
              }
            } else {
              // No auto-optimization requested, standard single-pass export
              if (format === 'image/png') {
                currentBlob = await makeBlob(format, 1.0);
              } else {
                currentBlob = await makeBlob(format, selectedQuality);
              }
            }

            if (!currentBlob) {
              reject(new Error("La conversión a Blob falló"));
              return;
            }

            let finalBlob = currentBlob;

            // 2. CREATIVE PROGRAM METADATA STUFFING / SPOOFING
            // Canvas output is already stripped of EXIF, XMP, IPTC and creator cues.
            // Now we can inject custom comments or spoof tags:
            if (settings.customMessage || settings.spoofDevice !== 'none') {
              try {
                const arrayBuffer = await finalBlob.arrayBuffer();
                const payloadBytes = new Uint8Array(arrayBuffer);

                // Resolve software names cleanly and realistically
                let softwareProductName = "";
                if (settings.spoofDevice !== 'none') {
                  const softwareProductMap: Record<string, string> = {
                    'krita': "Krita (version 5.2.2)",
                    'photoshop': "Adobe Photoshop 25.4 (Windows)",
                    'clipstudio': "Clip Studio Paint Pro 3.0.4",
                    'gimp': "GIMP 2.10.38",
                    'custom': settings.customDevice || "Digital Illustration Creator v1.0"
                  };
                  softwareProductName = softwareProductMap[settings.spoofDevice] || "";
                }

                // Real natural message structure (no more artificial concatenated paragraphs)
                const customAuthorMessage = settings.customMessage || "";

                // PNG Metadata injection
                if (format === 'image/png') {
                  const chunksToInsert: Uint8Array[] = [];
                  if (softwareProductName) {
                    chunksToInsert.push(createPNGTextChunk("Software", softwareProductName));
                  }
                  if (customAuthorMessage) {
                    chunksToInsert.push(createPNGTextChunk("Author", customAuthorMessage));
                  }
                  
                  if (payloadBytes.length > 33) {
                    const ihdrEnd = 33;
                    const beforeIhdr = payloadBytes.slice(0, ihdrEnd);
                    const afterIhdr = payloadBytes.slice(ihdrEnd);
                    
                    let totalLen = beforeIhdr.length + afterIhdr.length;
                    chunksToInsert.forEach(c => totalLen += c.length);
                    
                    const combinedPNG = new Uint8Array(totalLen);
                    let writePtr = 0;
                    combinedPNG.set(beforeIhdr, writePtr);
                    writePtr += beforeIhdr.length;
                    
                    chunksToInsert.forEach(c => {
                      combinedPNG.set(c, writePtr);
                      writePtr += c.length;
                    });
                    
                    combinedPNG.set(afterIhdr, writePtr);
                    finalBlob = new Blob([combinedPNG], { type: 'image/png' });
                  }
                } 
                // JPEG Metadata Injection
                else if (format === 'image/jpeg') {
                  const chunksToInsert: Uint8Array[] = [];
                  if (softwareProductName) {
                    chunksToInsert.push(createJPEGCommentChunk(`Software: ${softwareProductName}`));
                  }
                  if (customAuthorMessage) {
                    chunksToInsert.push(createJPEGCommentChunk(customAuthorMessage));
                  }

                  if (payloadBytes[0] === 0xFF && payloadBytes[1] === 0xD8) {
                    let insertPos = 2; // Default immediately after SOI
                    
                    if (payloadBytes[2] === 0xFF && payloadBytes[3] === 0xE0) {
                      const app0Len = (payloadBytes[4] << 8) | payloadBytes[5];
                      insertPos = 2 + 2 + app0Len;
                    }
                    
                    const beforeInsert = payloadBytes.slice(0, insertPos);
                    const afterInsert = payloadBytes.slice(insertPos);
                    
                    let insLen = 0;
                    chunksToInsert.forEach(c => insLen += c.length);
                    
                    const combinedJPEG = new Uint8Array(beforeInsert.length + insLen + afterInsert.length);
                    let ptr = 0;
                    combinedJPEG.set(beforeInsert, ptr);
                    ptr += beforeInsert.length;
                    
                    chunksToInsert.forEach(c => {
                      combinedJPEG.set(c, ptr);
                      ptr += c.length;
                    });
                    
                    combinedJPEG.set(afterInsert, ptr);
                    finalBlob = new Blob([combinedJPEG], { type: 'image/jpeg' });
                  }
                }
              } catch (err) {
                console.error("No se pudo inyectar el comentario binario personalizado", err);
              }
            }

            resolve({
              blob: finalBlob,
              width: targetWidth,
              height: targetHeight,
              wipedKeys: inspectionResult.metadataCleanedList
            });
          } catch (e) {
            reject(e);
          }
        })();
      };
      img.onerror = () => {
        reject(new Error("Error al cargar la imagen en memoria para saneamiento"));
      };
      img.src = e.target?.result as string;
    };
    reader.onerror = () => {
      reject(new Error("No se pudo leer el archivo original"));
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Injects a clean censorship text comment into a PNG or JPEG blob and returns the updated blob.
 * Tailored exclusively for adding the custom censor text to composite images.
 */
export async function injectCensorTextMetadata(blob: Blob, message: string): Promise<Blob> {
  const format = blob.type;
  if (!message || !message.trim()) {
    return blob;
  }
  if (format !== 'image/png' && format !== 'image/jpeg') {
    return blob; // webp layout doesn't use the simple COM/tEXt chunks cleanly in general browser contexts
  }
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const payloadBytes = new Uint8Array(arrayBuffer);

    if (format === 'image/png') {
      const chunk = createPNGTextChunk("CensorMessage", message);
      if (payloadBytes.length > 33) {
        const ihdrEnd = 33;
        const beforeIhdr = payloadBytes.slice(0, ihdrEnd);
        const afterIhdr = payloadBytes.slice(ihdrEnd);
        const combined = new Uint8Array(beforeIhdr.length + chunk.length + afterIhdr.length);
        combined.set(beforeIhdr, 0);
        combined.set(chunk, beforeIhdr.length);
        combined.set(afterIhdr, beforeIhdr.length + chunk.length);
        return new Blob([combined], { type: 'image/png' });
      }
    } else if (format === 'image/jpeg') {
      const chunk = createJPEGCommentChunk(message);
      if (payloadBytes[0] === 0xFF && payloadBytes[1] === 0xD8) {
        let insertPos = 2; // place after SOI
        if (payloadBytes[2] === 0xFF && payloadBytes[3] === 0xE0) {
          const app0Len = (payloadBytes[4] << 8) | payloadBytes[5];
          insertPos = 2 + 2 + app0Len;
        }
        const beforeInsert = payloadBytes.slice(0, insertPos);
        const afterInsert = payloadBytes.slice(insertPos);
        const combined = new Uint8Array(beforeInsert.length + chunk.length + afterInsert.length);
        combined.set(beforeInsert, 0);
        combined.set(chunk, beforeInsert.length);
        combined.set(afterInsert, beforeInsert.length + chunk.length);
        return new Blob([combined], { type: 'image/jpeg' });
      }
    }
  } catch (err) {
    console.error("No se pudo inyectar el comentario de censura en los metadatos:", err);
  }
  return blob;
}

