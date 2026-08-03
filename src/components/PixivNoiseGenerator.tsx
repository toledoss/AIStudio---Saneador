import React, { useState, useRef, useEffect } from 'react';
import { UploadCloud, Download, Image as ImageIcon, Sparkles, RefreshCw, Layers, Square, Eraser, EyeOff, MousePointer2, Undo, Type, Scan, Wand2, Pencil } from 'lucide-react';

interface CensorBox {
  id: string;
  x: number; // percentage 0-1
  y: number; // percentage 0-1
  w: number; // percentage 0-1
  h: number; // percentage 0-1
  type: 'black' | 'white' | 'blur' | 'pixelate' | 'text' | 'pixelate-light' | 'blur-light' | 'white-trans' | 'inpaint';
  intensity?: number;
  shape?: 'rect' | 'brush';
  points?: { x: number; y: number }[];
  brushSize?: number;
}

export function PixivNoiseGenerator() {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [processedUrl, setProcessedUrl] = useState<string | null>(null);
  
  // Settings
  const [noiseIntensity, setNoiseIntensity] = useState<number>(15);
  const [targetWidth, setTargetWidth] = useState<number>(1280); 
  const [jpegQuality, setJpegQuality] = useState<number>(0.8);
  const [autoEnhance, setAutoEnhance] = useState<boolean>(false);
  const [generating, setGenerating] = useState(false);
  
  // Censor States
  const [censorBoxes, setCensorBoxes] = useState<CensorBox[]>([]);
  const [activeCensorTool, setActiveCensorTool] = useState<'none' | 'black' | 'white' | 'pixelate' | 'blur' | 'text' | 'pixelate-light' | 'blur-light' | 'white-trans' | 'inpaint'>('none');
  const [censorShapeMode, setCensorShapeMode] = useState<'rect' | 'brush'>('rect');
  const [brushSize, setBrushSize] = useState<number>(20);
  const [inpaintIntensity, setInpaintIntensity] = useState<number>(3);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState({x: 0, y: 0});
  const [currentBox, setCurrentBox] = useState<Partial<CensorBox> | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageFile(file);
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    const url = URL.createObjectURL(file);
    setOriginalUrl(url);
    setCensorBoxes([]);
    // We don't instantly generate if they might want to censor first,
    // but generating baseline is fine.
  };

  useEffect(() => {
    if (originalUrl) {
      const timeout = setTimeout(() => {
        generateImage(originalUrl, noiseIntensity, targetWidth, jpegQuality, censorBoxes, autoEnhance);
      }, 400);
      return () => clearTimeout(timeout);
    }
  }, [noiseIntensity, targetWidth, jpegQuality, originalUrl, censorBoxes, autoEnhance]);

  const generateImage = async (url: string, noise: number, width: number, quality: number, boxes: CensorBox[], enhance: boolean = false) => {
    setGenerating(true);
    try {
      const img = new Image();
      img.src = url;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const scale = width / img.width;
      const height = img.height * scale;

      canvas.width = width;
      canvas.height = height;

      // Draw original resized
      if (enhance) {
        ctx.filter = 'contrast(1.05) saturate(1.1) brightness(1.02)';
      }
      ctx.drawImage(img, 0, 0, width, height);
      ctx.filter = 'none';

      // Apply Censor Boxes first before noise
      for (const box of boxes) {
        const bx = box.x * width;
        const by = box.y * height;
        const bw = box.w * width;
        const bh = box.h * height;

        if (box.shape === 'brush') {
          if (!box.points || box.points.length === 0) continue;
          
          // 1. Create a mask canvas of size (width, height)
          const maskCanvas = document.createElement('canvas');
          maskCanvas.width = width;
          maskCanvas.height = height;
          const maskCtx = maskCanvas.getContext('2d');
          if (!maskCtx) continue;
          
          // Draw the brush strokes on maskCtx with white
          maskCtx.strokeStyle = '#ffffff';
          const scaledBrushSize = (box.brushSize || 20) * (width / 800); // scaled proportionally to width
          maskCtx.lineWidth = Math.max(2, scaledBrushSize);
          maskCtx.lineCap = 'round';
          maskCtx.lineJoin = 'round';
          
          maskCtx.beginPath();
          const startPt = box.points[0];
          maskCtx.moveTo(startPt.x * width, startPt.y * height);
          for (let i = 1; i < box.points.length; i++) {
            maskCtx.lineTo(box.points[i].x * width, box.points[i].y * height);
          }
          maskCtx.stroke();
          
          // 2. Create an effect canvas of size (width, height)
          const effectCanvas = document.createElement('canvas');
          effectCanvas.width = width;
          effectCanvas.height = height;
          const effectCtx = effectCanvas.getContext('2d');
          if (!effectCtx) continue;
          
          // Draw the full-screen effect on effectCtx based on box.type
          if (box.type === 'black') {
            effectCtx.fillStyle = '#000000';
            effectCtx.fillRect(0, 0, width, height);
          } else if (box.type === 'white') {
            effectCtx.fillStyle = '#ffffff';
            effectCtx.fillRect(0, 0, width, height);
          } else if (box.type === 'white-trans') {
            effectCtx.fillStyle = 'rgba(255, 255, 255, 0.4)';
            effectCtx.fillRect(0, 0, width, height);
          } else if (box.type === 'pixelate' || box.type === 'pixelate-light') {
            const pxSize = box.type === 'pixelate' 
              ? Math.max(4, Math.floor(width * 0.02)) 
              : Math.max(2, Math.floor(width * 0.008));
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = Math.max(1, width / pxSize);
            tempCanvas.height = Math.max(1, height / pxSize);
            const tempCtx = tempCanvas.getContext('2d');
            if (tempCtx) {
              tempCtx.imageSmoothingEnabled = false;
              tempCtx.drawImage(img, 0, 0, tempCanvas.width, tempCanvas.height);
              effectCtx.imageSmoothingEnabled = false;
              effectCtx.drawImage(tempCanvas, 0, 0, tempCanvas.width, tempCanvas.height, 0, 0, width, height);
              effectCtx.imageSmoothingEnabled = true;
            }
          } else if (box.type === 'blur' || box.type === 'blur-light') {
            const pxSize = box.type === 'blur' 
               ? Math.max(8, width * 0.05) 
               : Math.max(4, width * 0.02);
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = Math.max(1, width / pxSize);
            tempCanvas.height = Math.max(1, height / pxSize);
            const tempCtx = tempCanvas.getContext('2d');
            if (tempCtx) {
              tempCtx.imageSmoothingEnabled = true;
              try { tempCtx.filter = box.type === 'blur' ? 'blur(2px)' : 'blur(1px)'; } catch (e) {}
              tempCtx.drawImage(img, 0, 0, tempCanvas.width, tempCanvas.height);
              effectCtx.imageSmoothingEnabled = true;
              try { effectCtx.filter = box.type === 'blur' ? `blur(${Math.max(4, width * 0.015)}px)` : `blur(${Math.max(2, width * 0.005)}px)`; } catch (e) {}
              effectCtx.drawImage(tempCanvas, 0, 0, tempCanvas.width, tempCanvas.height, 0, 0, width, height);
              effectCtx.filter = 'none';
            }
          } else if (box.type === 'text') {
            effectCtx.fillStyle = '#111111';
            effectCtx.fillRect(0, 0, width, height);
            
            // Warning stripes
            effectCtx.lineWidth = Math.max(2, width * 0.015);
            effectCtx.strokeStyle = 'rgba(234, 220, 38, 0.2)';
            for (let i = -height; i < width + height; i += effectCtx.lineWidth * 3) {
              effectCtx.beginPath();
              effectCtx.moveTo(i, 0);
              effectCtx.lineTo(i - height, height);
              effectCtx.stroke();
            }
            
            // Draw centered "CENSORED" in bounding box
            const fontSize = Math.max(12, Math.min(bh * 0.35, bw * 0.18));
            effectCtx.font = `900 ${fontSize}px "Inter", sans-serif`;
            effectCtx.textAlign = 'center';
            effectCtx.textBaseline = 'middle';
            effectCtx.fillStyle = '#ffffff';
            effectCtx.fillText("CENSORED", bx + bw / 2, by + bh / 2);
          } else if (box.type === 'inpaint') {
            // Draw background first
            effectCtx.drawImage(img, 0, 0, width, height);
            
            const intensityVal = box.intensity || 3;
            const processRadius = Math.max(8, intensityVal * 4); 
            const startX = Math.max(0, Math.floor(bx - processRadius));
            const startY = Math.max(0, Math.floor(by - processRadius));
            const endX = Math.min(width, Math.ceil(bx + bw + processRadius));
            const endY = Math.min(height, Math.ceil(by + bh + processRadius));
            const tgtW = endX - startX;
            const tgtH = endY - startY;
            
            if (tgtW > 0 && tgtH > 0) {
              const imgData = effectCtx.getImageData(startX, startY, tgtW, tgtH);
              const src = imgData.data;
              const dst = new Uint8ClampedArray(src);
              
              const mStartX = Math.floor(bx - startX);
              const mStartY = Math.floor(by - startY);
              const mEndX = Math.ceil(bx + bw - startX);
              const mEndY = Math.ceil(by + bh - startY);
              
              const dynamicRadius = Math.min(64, Math.max(6, Math.floor((Math.max(bw, bh) * 0.1) * intensityVal)));
              const step = Math.max(2, Math.floor(dynamicRadius / (3 + intensityVal/3)));
              
              for (let y = mStartY; y < mEndY; y++) {
                for (let x = mStartX; x < mEndX; x++) {
                  const px = [];
                  for (let ny = Math.max(0, y - dynamicRadius); ny <= Math.min(tgtH - 1, y + dynamicRadius); ny += step) {
                    for (let nx = Math.max(0, x - dynamicRadius); nx <= Math.min(tgtW - 1, x + dynamicRadius); nx += step) {
                      if (nx >= mStartX && nx < mEndX && ny >= mStartY && ny < mEndY) continue;
                      const idx = (ny * tgtW + nx) * 4;
                      const r = src[idx], g = src[idx+1], b = src[idx+2];
                      const luma = 0.299*r + 0.587*g + 0.114*b;
                      px.push({r, g, b, luma});
                    }
                  }
                  
                  if (px.length > 0) {
                    px.sort((a,b) => a.luma - b.luma);
                    const mid = px[Math.floor(px.length / 2)];
                    const dIdx = (y * tgtW + x) * 4;
                    dst[dIdx] = mid.r;
                    dst[dIdx+1] = mid.g;
                    dst[dIdx+2] = mid.b;
                  }
                }
              }
              
              let finalDst = new Uint8ClampedArray(dst);
              const blurPasses = 1 + Math.floor(intensityVal / 3);
              
              for (let p = 0; p < blurPasses; p++) {
                const tempDst = new Uint8ClampedArray(finalDst);
                for (let y = mStartY; y < mEndY; y++) {
                  for (let x = mStartX; x < mEndX; x++) {
                    let r=0, g=0, b=0, count=0;
                    for(let ny = y-2; ny <= y+2; ny++) {
                      for(let nx = x-2; nx <= x+2; nx++) {
                        if (ny >= 0 && ny < tgtH && nx >= 0 && nx < tgtW) {
                          const idx = (ny * tgtW + nx) * 4;
                          r += finalDst[idx]; g += finalDst[idx+1]; b += finalDst[idx+2];
                          count++;
                        }
                      }
                    }
                    const dIdx = (y * tgtW + x) * 4;
                    tempDst[dIdx] = r/count;
                    tempDst[dIdx+1] = g/count;
                    tempDst[dIdx+2] = b/count;
                  }
                }
                finalDst = tempDst;
              }
              
              const blendRadius = Math.max(2, Math.floor(intensityVal));
              for (let y = mStartY - blendRadius; y < mEndY + blendRadius; y++) {
                for (let x = mStartX - blendRadius; x < mEndX + blendRadius; x++) {
                  if (y < 0 || y >= tgtH || x < 0 || x >= tgtW) continue;
                  let dX = Math.min(x - mStartX, mEndX - x);
                  let dY = Math.min(y - mStartY, mEndY - y);
                  let dist = Math.min(dX, dY);
                  let alpha = 0;
                  if (dist > blendRadius) alpha = 1.0;
                  else if (dist < -blendRadius) alpha = 0.0;
                  else alpha = (dist + blendRadius) / (blendRadius * 2); 
                  
                  const idx = (y * tgtW + x) * 4;
                  const noiseAmt = (Math.random() - 0.5) * 4 * alpha; 
                  src[idx]   = src[idx] * (1 - alpha) + finalDst[idx] * alpha + noiseAmt;
                  src[idx+1] = src[idx+1] * (1 - alpha) + finalDst[idx+1] * alpha + noiseAmt;
                  src[idx+2] = src[idx+2] * (1 - alpha) + finalDst[idx+2] * alpha + noiseAmt;
                }
              }
              effectCtx.putImageData(imgData, startX, startY);
            }
          }
          
          // 3. Clip effectCanvas to maskCanvas
          effectCtx.globalCompositeOperation = 'destination-in';
          effectCtx.drawImage(maskCanvas, 0, 0);
          
          // 4. Draw onto main canvas
          ctx.drawImage(effectCanvas, 0, 0);
        } else {
          // Standard Rect Censor Box
          if (box.type === 'black') {
            ctx.fillStyle = '#000000';
            ctx.fillRect(bx, by, bw, bh);
          } else if (box.type === 'white') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(bx, by, bw, bh);
          } else if (box.type === 'pixelate' || box.type === 'pixelate-light') {
            // Pixelate effect
            const pxSize = box.type === 'pixelate' 
              ? Math.max(4, Math.floor(width * 0.02)) // 2% pixel size
              : Math.max(2, Math.floor(width * 0.008)); // 0.8% pixel size
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = Math.max(1, bw / pxSize);
            tempCanvas.height = Math.max(1, bh / pxSize);
            const tempCtx = tempCanvas.getContext('2d');
            if (tempCtx) {
              tempCtx.imageSmoothingEnabled = false;
              // Draw region downscaled
              tempCtx.drawImage(img, box.x * img.width, box.y * img.height, box.w * img.width, box.h * img.height, 0, 0, tempCanvas.width, tempCanvas.height);
              // Draw upscaled onto main canvas
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(tempCanvas, 0, 0, tempCanvas.width, tempCanvas.height, bx, by, bw, bh);
              ctx.imageSmoothingEnabled = true;
            }
          } else if (box.type === 'blur' || box.type === 'blur-light') {
            const pxSize = box.type === 'blur' 
               ? Math.max(8, width * 0.05) // heavy blur
               : Math.max(4, width * 0.02); // light blur
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = Math.max(1, bw / pxSize);
            tempCanvas.height = Math.max(1, bh / pxSize);
            const tempCtx = tempCanvas.getContext('2d');
            if (tempCtx) {
              tempCtx.imageSmoothingEnabled = true;
              try { tempCtx.filter = box.type === 'blur' ? 'blur(2px)' : 'blur(1px)'; } catch (e) {}
              tempCtx.drawImage(img, box.x * img.width, box.y * img.height, box.w * img.width, box.h * img.height, 0, 0, tempCanvas.width, tempCanvas.height);
              ctx.imageSmoothingEnabled = true;
              try { ctx.filter = box.type === 'blur' ? `blur(${Math.max(4, width * 0.015)}px)` : `blur(${Math.max(2, width * 0.005)}px)`; } catch (e) {}
              ctx.drawImage(tempCanvas, 0, 0, tempCanvas.width, tempCanvas.height, bx, by, bw, bh);
              ctx.filter = 'none';
            }
          } else if (box.type === 'white-trans') {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
            ctx.fillRect(bx, by, bw, bh);
          } else if (box.type === 'text') {
            ctx.save();
            ctx.beginPath();
            ctx.rect(bx, by, bw, bh);
            ctx.clip();

            // Black overlay
            ctx.fillStyle = '#111111';
            ctx.fillRect(bx, by, bw, bh);
            
            // Warning stripes background
            ctx.lineWidth = Math.max(2, bw * 0.02);
            ctx.strokeStyle = 'rgba(234, 220, 38, 0.2)';
            for (let i = -bh; i < bw + bh; i += ctx.lineWidth * 3) {
               ctx.beginPath();
               ctx.moveTo(bx + i, by);
               ctx.lineTo(bx + i - bh, by + bh);
               ctx.stroke();
            }

            const fontSize = Math.max(12, Math.min(bh * 0.35, bw * 0.18));
            ctx.font = `900 ${fontSize}px "Inter", "Segoe UI", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            const text = "CENSORED";
            const metrics = ctx.measureText(text);
            const padY = fontSize * 0.3;
            const padX = fontSize * 0.6;
            
            // Outer text box background
            ctx.fillStyle = '#111111';
            ctx.fillRect(bx + bw/2 - metrics.width/2 - padX, by + bh/2 - fontSize/2 - padY, metrics.width + padX*2, fontSize + padY*2);
            
            // Label text
            ctx.fillStyle = '#ffffff';
            ctx.fillText(text, bx + bw/2, by + bh/2);
            
            ctx.restore();
          } else if (box.type === 'inpaint') {
            ctx.save();
            const intensityVal = box.intensity || 3;
            const processRadius = Math.max(8, intensityVal * 4); 
            const startX = Math.max(0, Math.floor(bx - processRadius));
            const startY = Math.max(0, Math.floor(by - processRadius));
            const endX = Math.min(width, Math.ceil(bx + bw + processRadius));
            const endY = Math.min(height, Math.ceil(by + bh + processRadius));
            const tgtW = endX - startX;
            const tgtH = endY - startY;
            
            if (tgtW > 0 && tgtH > 0) {
              const imgData = ctx.getImageData(startX, startY, tgtW, tgtH);
              const src = imgData.data;
              const dst = new Uint8ClampedArray(src);
              
              const mStartX = Math.floor(bx - startX);
              const mStartY = Math.floor(by - startY);
              const mEndX = Math.ceil(bx + bw - startX);
              const mEndY = Math.ceil(by + bh - startY);
              
              const dynamicRadius = Math.min(64, Math.max(6, Math.floor((Math.max(bw, bh) * 0.1) * intensityVal)));
              const step = Math.max(2, Math.floor(dynamicRadius / (3 + intensityVal/3)));
              
              // Fast median approximation phase
              for (let y = mStartY; y < mEndY; y++) {
                  for (let x = mStartX; x < mEndX; x++) {
                      const px = [];
                      for (let ny = Math.max(0, y - dynamicRadius); ny <= Math.min(tgtH - 1, y + dynamicRadius); ny += step) {
                          for (let nx = Math.max(0, x - dynamicRadius); nx <= Math.min(tgtW - 1, x + dynamicRadius); nx += step) {
                               // Avoid sampling from inside the box if we can
                               if (nx >= mStartX && nx < mEndX && ny >= mStartY && ny < mEndY) continue;

                               const idx = (ny * tgtW + nx) * 4;
                               const r = src[idx], g = src[idx+1], b = src[idx+2];
                               const luma = 0.299*r + 0.587*g + 0.114*b;
                               px.push({r, g, b, luma});
                          }
                      }
                      
                      if (px.length > 0) {
                         px.sort((a,b) => a.luma - b.luma);
                         const mid = px[Math.floor(px.length / 2)];
                         
                         const dIdx = (y * tgtW + x) * 4;
                         dst[dIdx] = mid.r;
                         dst[dIdx+1] = mid.g;
                         dst[dIdx+2] = mid.b;
                      }
                  }
              }
              
              // Multi-pass Diffusion (laplacian smoothing) based on intensity
              let finalDst = new Uint8ClampedArray(dst);
              const blurPasses = 1 + Math.floor(intensityVal / 3);
              
              for (let p = 0; p < blurPasses; p++) {
                  const tempDst = new Uint8ClampedArray(finalDst);
                  for (let y = mStartY; y < mEndY; y++) {
                      for (let x = mStartX; x < mEndX; x++) {
                          let r=0, g=0, b=0, count=0;
                          for(let ny = y-2; ny <= y+2; ny++) {
                             for(let nx = x-2; nx <= x+2; nx++) {
                                if (ny >= 0 && ny < tgtH && nx >= 0 && nx < tgtW) {
                                   const idx = (ny * tgtW + nx) * 4;
                                   r += finalDst[idx]; g += finalDst[idx+1]; b += finalDst[idx+2];
                                   count++;
                                }
                             }
                          }
                          const dIdx = (y * tgtW + x) * 4;
                          tempDst[dIdx] = r/count;
                          tempDst[dIdx+1] = g/count;
                          tempDst[dIdx+2] = b/count;
                      }
                  }
                  finalDst = tempDst;
              }
              
              // Alpha Blending and gradient stitching
              const blendRadius = Math.max(2, Math.floor(intensityVal));
              for (let y = mStartY - blendRadius; y < mEndY + blendRadius; y++) {
                  for (let x = mStartX - blendRadius; x < mEndX + blendRadius; x++) {
                      if (y < 0 || y >= tgtH || x < 0 || x >= tgtW) continue;
                      
                      let dX = Math.min(x - mStartX, mEndX - x);
                      let dY = Math.min(y - mStartY, mEndY - y);
                      let dist = Math.min(dX, dY);
                      
                      let alpha = 0;
                      if (dist > blendRadius) alpha = 1.0;
                      else if (dist < -blendRadius) alpha = 0.0;
                      else alpha = (dist + blendRadius) / (blendRadius * 2); 
                      
                      const idx = (y * tgtW + x) * 4;
                      const noiseAmt = (Math.random() - 0.5) * 4 * alpha; 
                      
                      src[idx]   = src[idx] * (1 - alpha) + finalDst[idx] * alpha + noiseAmt;
                      src[idx+1] = src[idx+1] * (1 - alpha) + finalDst[idx+1] * alpha + noiseAmt;
                      src[idx+2] = src[idx+2] * (1 - alpha) + finalDst[idx+2] * alpha + noiseAmt;
                  }
              }
              
              ctx.putImageData(imgData, startX, startY);
            }
            ctx.restore();
          }
        }
      }

      // Apply noise
      if (noise > 0) {
        const imgData = ctx.getImageData(0, 0, width, height);
        const data = imgData.data;
        
        for (let i = 0; i < data.length; i += 4) {
          const r1 = Math.random();
          const r2 = Math.random();
          const r = Math.sqrt(-2.0 * Math.log(r1)) * Math.cos(2.0 * Math.PI * r2);
          
          const noiseAmount = r * noise;
          
          data[i] = Math.max(0, Math.min(255, data[i] + noiseAmount));     
          data[i+1] = Math.max(0, Math.min(255, data[i+1] + noiseAmount)); 
          data[i+2] = Math.max(0, Math.min(255, data[i+2] + noiseAmount)); 
        }

        ctx.putImageData(imgData, 0, 0);
      }

      const resultUrl = canvas.toDataURL('image/jpeg', quality);
      
      if (processedUrl) URL.revokeObjectURL(processedUrl);
      setProcessedUrl(resultUrl);
    } catch (e) {
      console.error(e);
    } finally {
      setGenerating(false);
    }
  };

  // Drawing event handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (activeCensorTool === 'none' || !overlayRef.current) return;
    e.preventDefault();
    const rect = overlayRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const clampedX = Math.max(0, Math.min(1, x));
    const clampedY = Math.max(0, Math.min(1, y));
    setStartPos({x: clampedX, y: clampedY});
    setHoverPos({x: clampedX, y: clampedY});
    setIsDrawing(true);
    
    if (censorShapeMode === 'brush') {
      setCurrentBox({
        id: Math.random().toString(36).substr(2, 9),
        type: activeCensorTool as any,
        shape: 'brush',
        points: [{x: clampedX, y: clampedY}],
        brushSize: brushSize,
        x: clampedX, y: clampedY, w: 0, h: 0
      });
    } else {
      setCurrentBox({
        x: clampedX, y: clampedY, w: 0, h: 0, type: activeCensorTool as any, shape: 'rect'
      });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (overlayRef.current) {
      const rect = overlayRef.current.getBoundingClientRect();
      const hX = (e.clientX - rect.left) / rect.width;
      const hY = (e.clientY - rect.top) / rect.height;
      setHoverPos({
        x: Math.max(0, Math.min(1, hX)),
        y: Math.max(0, Math.min(1, hY))
      });
    }

    if (!isDrawing || !currentBox || !overlayRef.current) return;
    const rect = overlayRef.current.getBoundingClientRect();
    let currentX = (e.clientX - rect.left) / rect.width;
    let currentY = (e.clientY - rect.top) / rect.height;
    
    // Clamp to 0-1 bounds
    currentX = Math.max(0, Math.min(1, currentX));
    currentY = Math.max(0, Math.min(1, currentY));

    if (currentBox.shape === 'brush') {
      const updatedPoints = [...(currentBox.points || []), {x: currentX, y: currentY}];
      let minX = 1, minY = 1, maxX = 0, maxY = 0;
      for (const p of updatedPoints) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      setCurrentBox({
        ...currentBox,
        points: updatedPoints,
        x: minX,
        y: minY,
        w: maxX - minX,
        h: maxY - minY
      });
    } else {
      const newX = Math.min(startPos.x, currentX);
      const newY = Math.min(startPos.y, currentY);
      const newW = Math.abs(currentX - startPos.x);
      const newH = Math.abs(currentY - startPos.y);

      setCurrentBox({
        ...currentBox,
        x: newX,
        y: newY,
        w: newW,
        h: newH,
      });
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (activeCensorTool === 'none' || !overlayRef.current) return;
    e.preventDefault();
    const touch = e.touches[0];
    const rect = overlayRef.current.getBoundingClientRect();
    const x = (touch.clientX - rect.left) / rect.width;
    const y = (touch.clientY - rect.top) / rect.height;
    const clampedX = Math.max(0, Math.min(1, x));
    const clampedY = Math.max(0, Math.min(1, y));
    setStartPos({x: clampedX, y: clampedY});
    setHoverPos({x: clampedX, y: clampedY});
    setIsDrawing(true);
    
    if (censorShapeMode === 'brush') {
      setCurrentBox({
        id: Math.random().toString(36).substr(2, 9),
        type: activeCensorTool as any,
        shape: 'brush',
        points: [{x: clampedX, y: clampedY}],
        brushSize: brushSize,
        x: clampedX, y: clampedY, w: 0, h: 0
      });
    } else {
      setCurrentBox({
        x: clampedX, y: clampedY, w: 0, h: 0, type: activeCensorTool as any, shape: 'rect'
      });
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (overlayRef.current) {
      const rect = overlayRef.current.getBoundingClientRect();
      const hX = (touch.clientX - rect.left) / rect.width;
      const hY = (touch.clientY - rect.top) / rect.height;
      setHoverPos({
        x: Math.max(0, Math.min(1, hX)),
        y: Math.max(0, Math.min(1, hY))
      });
    }

    if (!isDrawing || !currentBox || !overlayRef.current) return;
    const rect = overlayRef.current.getBoundingClientRect();
    let currentX = (touch.clientX - rect.left) / rect.width;
    let currentY = (touch.clientY - rect.top) / rect.height;
    
    // Clamp to 0-1 bounds
    currentX = Math.max(0, Math.min(1, currentX));
    currentY = Math.max(0, Math.min(1, currentY));

    if (currentBox.shape === 'brush') {
      const updatedPoints = [...(currentBox.points || []), {x: currentX, y: currentY}];
      let minX = 1, minY = 1, maxX = 0, maxY = 0;
      for (const p of updatedPoints) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      setCurrentBox({
        ...currentBox,
        points: updatedPoints,
        x: minX,
        y: minY,
        w: maxX - minX,
        h: maxY - minY
      });
    } else {
      const newX = Math.min(startPos.x, currentX);
      const newY = Math.min(startPos.y, currentY);
      const newW = Math.abs(currentX - startPos.x);
      const newH = Math.abs(currentY - startPos.y);

      setCurrentBox({
        ...currentBox,
        x: newX,
        y: newY,
        w: newW,
        h: newH,
      });
    }
  };

  const handleMouseUp = () => {
    if (!isDrawing || !currentBox) return;
    if (currentBox.shape === 'brush') {
      if (currentBox.points && currentBox.points.length > 0) {
        setCensorBoxes([...censorBoxes, { ...currentBox, intensity: inpaintIntensity, id: Math.random().toString(36).substr(2, 9) } as CensorBox]);
      }
    } else {
      if (currentBox.w && currentBox.h && currentBox.w > 0.01 && currentBox.h > 0.01) {
        setCensorBoxes([...censorBoxes, { ...currentBox, intensity: inpaintIntensity, id: Math.random().toString(36).substr(2, 9) } as CensorBox]);
      }
    }
    setIsDrawing(false);
    setCurrentBox(null);
  };

  const handleUndo = () => {
    setCensorBoxes(prev => prev.slice(0, -1));
  };

  const removeBox = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCensorBoxes(censorBoxes.filter(b => b.id !== id));
  };

  return (
    <div className="flex flex-col gap-6 w-full max-w-5xl mx-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
        <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2 mb-2">
          <Layers className="text-violet-400" />
          Protector Anti-Scraping (Generador de Ruido)
        </h3>
        <p className="text-xs text-slate-400 leading-relaxed max-w-3xl mb-6">
          Sube una imagen y aplica ruido gaussiano y compresión JPEG. Esto degrada ligeramente la calidad visual pero altera drásticamente la estructura de píxeles, dificultando que sistemas automatizados (o IA) extraigan datos limpios. Ideal para publicar en plataformas como Pixiv mientras mantienes el original intacto.
        </p>

        {!imageFile ? (
          <div className="border-2 border-dashed border-slate-800 rounded-xl p-12 text-center hover:border-violet-500/50 hover:bg-slate-800/30 transition-all cursor-pointer relative group">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileUpload}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
            />
            <UploadCloud className="mx-auto h-12 w-12 text-slate-600 group-hover:text-violet-400 transition-colors mb-3" />
            <p className="text-sm font-semibold text-slate-300">
              Haz clic o arrastra la imagen aquí
            </p>
            <p className="text-[10px] text-slate-500 mt-2 uppercase tracking-wider">
              Solo 1 imagen (Procesado instantáneo)
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Visual Preview */}
            <div className="lg:col-span-8 flex flex-col gap-4">
               <div className="bg-slate-950 rounded-xl border border-slate-800 p-4 relative flex items-center justify-center min-h-[400px]">
                 {generating && (
                    <div className="absolute inset-0 bg-slate-950/80 z-40 flex flex-col items-center justify-center backdrop-blur-sm rounded-xl">
                      <RefreshCw className="animate-spin text-violet-500 mb-2" size={32} />
                      <span className="text-xs font-mono text-violet-400">Procesando imagen...</span>
                    </div>
                 )}
                 {processedUrl && originalUrl ? (
                   <div 
                     className="relative inline-block select-none" 
                     style={{ maxWidth: '100%', maxHeight: '600px' }}
                     onMouseLeave={handleMouseUp}
                   >
                     {/* Base image showing processed output */}
                     <img src={processedUrl} className="block w-auto h-auto max-w-full max-h-[600px] pointer-events-none" />
                     
                     {/* Overlay container for dragging and drawing */}
                     <div 
                       ref={overlayRef}
                       className={`absolute inset-0 z-20 ${activeCensorTool !== 'none' ? (censorShapeMode === 'brush' ? 'cursor-none' : 'cursor-crosshair') : ''}`}
                       onMouseDown={handleMouseDown}
                       onMouseMove={handleMouseMove}
                       onMouseUp={handleMouseUp}
                       onTouchStart={handleTouchStart}
                       onTouchMove={handleTouchMove}
                       onTouchEnd={handleMouseUp}
                     >
                         {/* SVG container for rendering brush strokes */}
                         <svg className="absolute inset-0 w-full h-full pointer-events-none z-10 overflow-visible">
                           {censorBoxes.filter(box => box.shape === 'brush').map(box => {
                             if (!box.points || box.points.length === 0) return null;
                             const pathData = box.points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x * 100}% ${p.y * 100}%`).join(' ');
                             
                             let strokeColor = 'rgba(124, 58, 237, 0.6)';
                             if (box.type === 'black') strokeColor = 'rgba(0,0,0,0.85)';
                             else if (box.type === 'white') strokeColor = 'rgba(255,255,255,0.85)';
                             else if (box.type === 'white-trans') strokeColor = 'rgba(255,255,255,0.5)';
                             else if (box.type === 'pixelate' || box.type === 'pixelate-light') strokeColor = 'rgba(236, 72, 153, 0.6)';
                             else if (box.type === 'blur' || box.type === 'blur-light') strokeColor = 'rgba(14, 165, 233, 0.6)';
                             else if (box.type === 'text') strokeColor = 'rgba(234, 220, 38, 0.6)';
                             
                             return (
                               <g key={box.id}>
                                 <path
                                   d={pathData}
                                   fill="none"
                                   stroke={strokeColor}
                                   strokeWidth={box.brushSize || 20}
                                   strokeLinecap="round"
                                   strokeLinejoin="round"
                                 />
                               </g>
                             );
                           })}
                           {/* Render active drawing brush strokes */}
                           {isDrawing && currentBox && currentBox.shape === 'brush' && currentBox.points && currentBox.points.length > 0 && (() => {
                             const pathData = currentBox.points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x * 100}% ${p.y * 100}%`).join(' ');
                             return (
                               <path
                                 d={pathData}
                                 fill="none"
                                 stroke="rgba(139, 92, 246, 0.5)"
                                 strokeWidth={currentBox.brushSize || 20}
                                 strokeLinecap="round"
                                 strokeLinejoin="round"
                               />
                             );
                           })()}
                                                     {/* Render brush size cursor preview indicator */}
                            {activeCensorTool !== 'none' && censorShapeMode === 'brush' && hoverPos && (
                              <g>
                                <circle
                                  cx={`${hoverPos.x * 100}%`}
                                  cy={`${hoverPos.y * 100}%`}
                                  r={(brushSize || 20) / 2}
                                  fill="rgba(167, 139, 250, 0.15)"
                                  stroke="rgba(167, 139, 250, 0.85)"
                                  strokeWidth="1.5"
                                  style={{ filter: "drop-shadow(0px 1px 2px rgba(0,0,0,0.5))" }}
                                />
                                <circle
                                  cx={`${hoverPos.x * 100}%`}
                                  cy={`${hoverPos.y * 100}%`}
                                  r="2.5"
                                  fill="rgba(167, 139, 250, 1)"
                                  stroke="#ffffff"
                                  strokeWidth="1"
                                />
                              </g>
                            )}
                          </svg>

                         {/* Render existing rect boxes */}
                         {censorBoxes.filter(box => box.shape !== 'brush').map(box => (
                           <div
                             key={box.id}
                             className={`absolute border group ${box.type === 'inpaint' ? 'border-dashed border-white/80' : 'border-white/50'}`}
                             style={{
                               left: `${box.x * 100}%`,
                               top: `${box.y * 100}%`,
                               width: `${box.w * 100}%`,
                               height: `${box.h * 100}%`,
                               backgroundColor: box.type === 'black' ? 'black' : box.type === 'white' ? 'white' : box.type === 'white-trans' ? 'rgba(255,255,255,0.4)' : box.type === 'pixelate' || box.type === 'pixelate-light' ? 'rgba(255,0,255,0.3)' : box.type === 'text' ? 'rgba(234, 220, 38, 0.4)' : 'transparent',
                               backdropFilter: box.type === 'blur' ? 'blur(10px)' : box.type === 'blur-light' ? 'blur(4px)' : 'none'
                             }}
                           >
                             <button
                               onClick={(e) => removeBox(box.id, e)}
                               className="absolute -top-3 -right-3 bg-red-600 border border-red-400 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity z-30 cursor-pointer"
                             >
                               <Eraser size={10} />
                             </button>
                           </div>
                         ))}

                         {/* Render brush delete buttons (drawn at the center / start point) */}
                         {censorBoxes.filter(box => box.shape === 'brush').map(box => {
                           if (!box.points || box.points.length === 0) return null;
                           const firstPt = box.points[0];
                           return (
                             <div
                               key={`del-${box.id}`}
                               className="absolute z-30"
                               style={{
                                 left: `${firstPt.x * 100}%`,
                                 top: `${firstPt.y * 100}%`,
                                 transform: 'translate(-50%, -50%)',
                               }}
                             >
                               <button
                                 onClick={(e) => removeBox(box.id, e)}
                                 className="bg-red-600 hover:bg-red-500 border border-red-400 text-white p-1 rounded-full shadow-lg transition-all flex items-center justify-center cursor-pointer"
                                 title="Eliminar trazo"
                               >
                                 <Eraser size={10} />
                               </button>
                             </div>
                           );
                         })}

                         {/* Render drawing box */}
                         {isDrawing && currentBox && currentBox.shape !== 'brush' && (
                           <div
                             className="absolute border-2 border-violet-500 bg-violet-500/20"
                             style={{
                               left: `${currentBox.x! * 100}%`,
                               top: `${currentBox.y! * 100}%`,
                               width: `${currentBox.w! * 100}%`,
                               height: `${currentBox.h! * 100}%`
                             }}
                           />
                         )}
                     </div>
                   </div>
                 ) : null}
               </div>
               
               <div className="flex gap-4">
                 <button 
                   onClick={() => {
                     setImageFile(null);
                     if (originalUrl) URL.revokeObjectURL(originalUrl);
                     if (processedUrl) URL.revokeObjectURL(processedUrl);
                     setOriginalUrl(null);
                     setProcessedUrl(null);
                     setCensorBoxes([]);
                   }}
                   className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg transition-colors border border-slate-700"
                 >
                   Cambiar Imagen
                 </button>
                 
                 {processedUrl && (
                   <a 
                     href={processedUrl}
                     download={`noisy_${imageFile.name || 'image.jpg'}`}
                     className="px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-2 ml-auto"
                   >
                     <Download size={14} />
                     Descargar Resultado
                   </a>
                 )}
               </div>
            </div>

            {/* Controls */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              <div className="space-y-6 bg-slate-900 border border-slate-800 rounded-xl p-5">
                
                {/* Censor Tools */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2 text-violet-400">
                      <EyeOff size={16} />
                      <h4 className="text-xs font-bold uppercase tracking-wider">Herramienta de Censura</h4>
                    </div>
                    <button 
                      onClick={handleUndo}
                      disabled={censorBoxes.length === 0}
                      className="text-[10px] flex items-center gap-1.5 font-semibold bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:hover:bg-slate-800 text-slate-300 px-2 py-1 rounded transition-colors"
                    >
                      <Undo size={12} /> Deshacer
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 mb-2">
                     <button
                       onClick={() => setActiveCensorTool(activeCensorTool === 'black' ? 'none' : 'black')}
                       className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded border text-[11px] font-semibold transition-all ${
                         activeCensorTool === 'black' ? 'bg-violet-600 border-violet-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                       }`}
                     >
                       <Square size={12} fill="currentColor" className="text-black stroke-slate-400" />
                       Negro
                     </button>
                     <button
                       onClick={() => setActiveCensorTool(activeCensorTool === 'white' ? 'none' : 'white')}
                       className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded border text-[11px] font-semibold transition-all ${
                         activeCensorTool === 'white' ? 'bg-violet-600 border-violet-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                       }`}
                     >
                       <Square size={12} fill="white" className="text-white" />
                       Blanco
                     </button>
                     
                     <button
                       onClick={() => setActiveCensorTool(activeCensorTool === 'white-trans' ? 'none' : 'white-trans')}
                       className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded border text-[11px] font-semibold transition-all ${
                         activeCensorTool === 'white-trans' ? 'bg-violet-600 border-violet-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                       }`}
                     >
                       <Square size={12} fill="rgba(255,255,255,0.4)" className="text-white/40" />
                       Translúcido
                     </button>
                     <button
                       onClick={() => setActiveCensorTool(activeCensorTool === 'text' ? 'none' : 'text')}
                       className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded border text-[11px] font-semibold transition-all ${
                         activeCensorTool === 'text' ? 'bg-violet-600 border-violet-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                       }`}
                     >
                       <Type size={12} />
                       Cinta
                     </button>
                     
                     <button
                       onClick={() => setActiveCensorTool(activeCensorTool === 'blur-light' ? 'none' : 'blur-light')}
                       className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded border text-[11px] font-semibold transition-all ${
                         activeCensorTool === 'blur-light' ? 'bg-violet-600 border-violet-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                       }`}
                     >
                       <Scan size={12} className="opacity-60" />
                       Blur Ligero
                     </button>
                     <button
                       onClick={() => setActiveCensorTool(activeCensorTool === 'blur' ? 'none' : 'blur')}
                       className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded border text-[11px] font-semibold transition-all ${
                         activeCensorTool === 'blur' ? 'bg-violet-600 border-violet-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                       }`}
                     >
                       <Scan size={12} />
                       Blur Intenso
                     </button>

                     <button
                       onClick={() => setActiveCensorTool(activeCensorTool === 'pixelate-light' ? 'none' : 'pixelate-light')}
                       className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded border text-[11px] font-semibold transition-all ${
                         activeCensorTool === 'pixelate-light' ? 'bg-violet-600 border-violet-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                       }`}
                     >
                       <MousePointer2 size={12} className="opacity-60" />
                       Mosaico Fino
                     </button>
                     <button
                       onClick={() => setActiveCensorTool(activeCensorTool === 'pixelate' ? 'none' : 'pixelate')}
                       className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded border text-[11px] font-semibold transition-all ${
                         activeCensorTool === 'pixelate' ? 'bg-violet-600 border-violet-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                       }`}
                     >
                       <MousePointer2 size={12} />
                       Mosaico Intenso
                     </button>
                     <button
                       onClick={() => setActiveCensorTool(activeCensorTool === 'inpaint' ? 'none' : 'inpaint')}
                       className={`flex items-center justify-center col-span-2 gap-1.5 px-2 py-2 rounded border text-[11px] font-semibold transition-all shadow-sm ${
                         activeCensorTool === 'inpaint' ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 border-fuchsia-500 text-white shadow-fuchsia-500/20' : 'bg-slate-950 border-slate-700 text-fuchsia-400 hover:text-fuchsia-300 hover:border-fuchsia-500/50'
                       }`}
                     >
                       <Wand2 size={14} className={activeCensorTool === 'inpaint' ? 'animate-pulse' : ''} />
                       ✨ Relleno Mágico (Eliminar Texto/Objetos)
                     </button>
                  </div>
                  {activeCensorTool === 'inpaint' && (
                    <div className="mt-4 mb-2 bg-slate-900/50 p-3 rounded-lg border border-fuchsia-500/20">
                      <div className="flex justify-between items-center mb-1.5">
                        <label className="text-xs font-semibold text-fuchsia-300 uppercase tracking-wider flex items-center gap-1">
                          Intensidad de Reconstrucción
                        </label>
                        <span className="text-xs font-mono text-fuchsia-400">{inpaintIntensity}</span>
                      </div>
                      <input
                        type="range"
                        min="1"
                        max="10"
                        step="1"
                        value={inpaintIntensity}
                        onChange={(e) => setInpaintIntensity(parseInt(e.target.value))}
                        className="w-full accent-fuchsia-500 bg-slate-800 h-1.5 rounded-lg appearance-none cursor-pointer"
                      />
                      <p className="text-[10px] text-slate-400 mt-2 leading-tight">
                        Ajusta cómo la IA simula el fondo. Valores altos mezclan texturas de zonas más lejanas, útil para gradientes complejos.
                      </p>
                    </div>
                  )}

                  {/* Shape Mode Selection */}
                  {activeCensorTool !== 'none' && (
                    <div className="mt-4 p-3 bg-slate-950/60 rounded-lg border border-slate-800">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                        Forma de Dibujo
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => setCensorShapeMode('rect')}
                          className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border text-[11px] font-semibold transition-all ${
                            censorShapeMode === 'rect'
                              ? 'bg-slate-800 border-violet-500/50 text-violet-400'
                              : 'bg-slate-900/40 border-slate-800 text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <Square size={12} />
                          Cuadrado (Rect)
                        </button>
                        <button
                          onClick={() => setCensorShapeMode('brush')}
                          className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border text-[11px] font-semibold transition-all ${
                            censorShapeMode === 'brush'
                              ? 'bg-slate-800 border-violet-500/50 text-violet-400'
                              : 'bg-slate-900/40 border-slate-800 text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <Pencil size={12} />
                          Lápiz (Pincel)
                        </button>
                      </div>

                      {censorShapeMode === 'brush' && (
                        <div className="mt-3">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              Grosor del Lápiz
                            </span>
                            <span className="text-[10px] font-mono text-violet-400">{brushSize}px</span>
                          </div>
                          <input
                            type="range"
                            min="5"
                            max="80"
                            step="1"
                            value={brushSize}
                            onChange={(e) => setBrushSize(parseInt(e.target.value))}
                            className="w-full accent-violet-500 bg-slate-800 h-1.5 rounded-lg appearance-none cursor-pointer"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <p className="text-[10px] text-slate-500 leading-relaxed text-center mt-2">
                    {activeCensorTool !== 'none' 
                      ? (censorShapeMode === 'brush' 
                          ? 'Mantén pulsado el clic y arrastra sobre la imagen para dibujar trazos libres con el lápiz.' 
                          : 'Dibuja rectángulos sobre la imagen arrastrando el ratón.') 
                      : 'Selecciona una herramienta arriba para cubrir zonas.'}
                  </p>
                </div>
                
                <div className="h-px bg-slate-800/80 w-full"></div>

                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Intensidad del Ruido
                    </label>
                    <span className="text-xs font-mono text-violet-400">{noiseIntensity}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={noiseIntensity}
                    onChange={(e) => setNoiseIntensity(parseInt(e.target.value))}
                    className="w-full accent-violet-600 bg-slate-800 h-1.5 rounded-lg appearance-none cursor-pointer"
                  />
                  <p className="text-[10px] text-slate-500 mt-1.5">
                    Mayor ruido distorsiona más la imagen, pero la protege mejor.
                  </p>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Calidad JPEG
                    </label>
                    <span className="text-xs font-mono text-violet-400">{Math.round(jpegQuality * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="1.0"
                    step="0.05"
                    value={jpegQuality}
                    onChange={(e) => setJpegQuality(parseFloat(e.target.value))}
                    className="w-full accent-violet-600 bg-slate-800 h-1.5 rounded-lg appearance-none cursor-pointer"
                  />
                  <p className="text-[10px] text-slate-500 mt-1.5">
                    Menor calidad destruye detalles finos y artefactos de la IA.
                  </p>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Ancho Máximo (px)
                    </label>
                    <span className="text-xs font-mono text-violet-400">{targetWidth}px</span>
                  </div>
                  <input
                    type="range"
                    min="400"
                    max="3000"
                    step="100"
                    value={targetWidth}
                    onChange={(e) => setTargetWidth(parseInt(e.target.value))}
                    className="w-full accent-violet-600 bg-slate-800 h-1.5 rounded-lg appearance-none cursor-pointer"
                  />
                  <p className="text-[10px] text-slate-500 mt-1.5 mb-6">
                    Escala la imagen si es mayor a este ancho.
                  </p>

                  <div className="mt-4 pt-4 border-t border-slate-800">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <div className="relative flex items-center justify-center">
                        <input 
                          type="checkbox" 
                          checked={autoEnhance}
                          onChange={(e) => setAutoEnhance(e.target.checked)}
                          className="peer sr-only" 
                        />
                        <div className="w-10 h-5 bg-slate-800 rounded-full peer peer-checked:bg-fuchsia-600 transition-colors"></div>
                        <div className="absolute left-1 top-1 w-3 h-3 bg-slate-400 rounded-full peer-checked:translate-x-5 peer-checked:bg-white transition-transform"></div>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-sm font-semibold text-fuchsia-100">✨ Mejora Automática</span>
                        <span className="text-[10px] text-slate-400 leading-tight mt-0.5">Incrementa la definición y el contraste cromático de los resultados.</span>
                      </div>
                    </label>
                  </div>
                </div>

              </div>

              {/* Informative block */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <div className="flex items-start gap-2 text-amber-400 mb-2 mt-1">
                  <Sparkles size={16} className="mt-0.5" />
                  <h4 className="text-xs font-bold uppercase tracking-wider">¿Por qué hacerlo?</h4>
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed mb-2">
                  Las plataformas como Pixiv analizan las imágenes en alta calidad. Al inyectar ruido de espectro completo (Gaussiano) y guardarlo en una calidad reducida de JPEG, rompemos los patrones limpios característicos del arte de IA.
                </p>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  <strong>Recomendación:</strong> Ruido entre 15-25 es imperceptible en vista miniatura pero muy destructivo a nivel de píxel.
                </p>
              </div>

            </div>
          </div>
        )}

      </div>
      
      {/* Hidden canvas for processing */}
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
