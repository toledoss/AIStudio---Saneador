import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, 
  Search, 
  FileUp, 
  Eye, 
  Maximize2, 
  Terminal, 
  Layers, 
  FileCode, 
  Info,
  ChevronRight,
  ShieldAlert,
  CheckCircle2,
  Copy,
  ChevronDown,
  Sparkles,
  HelpCircle,
  FileImage,
  ListFilter
} from 'lucide-react';
import { ProcessedImage } from '../types';
import { inspectImageMetadata } from '../utils/metadata';

interface ImageNotepadInspectorProps {
  files: ProcessedImage[];
}

export default function ImageNotepadInspector({ files }: ImageNotepadInspectorProps) {
  const [selectedFile, setSelectedFile] = useState<ProcessedImage | null>(null);
  const [viewMode, setViewMode] = useState<'ascii' | 'hex' | 'strings'>('ascii');
  const [activeVersion, setActiveVersion] = useState<'original' | 'processed'>('original');
  const [loading, setLoading] = useState(false);
  const [metadataTags, setMetadataTags] = useState<{ key: string; value: string }[]>([]);
  const [hasAIInfo, setHasAIInfo] = useState(false);
  
  // Custom file upload within the inspector (not bound to the batch output, for quick check of any file)
  const [inspectorFile, setInspectorFile] = useState<File | null>(null);
  const [inspectorProcessedImage, setInspectorProcessedImage] = useState<ProcessedImage | null>(null);

  // Binary stream representation
  const [rawText, setRawText] = useState<string>('');
  const [hexRows, setHexRows] = useState<{ offset: string; hex: string; ascii: string }[]>([]);
  const [extractedStrings, setExtractedStrings] = useState<{ offset: number; text: string; category?: string }[]>([]);
  const [binarySize, setBinarySize] = useState<number>(0);
  
  // Search state inside notepad
  const [searchQuery, setSearchQuery] = useState('');
  const [searchIndex, setSearchIndex] = useState(-1);
  const [searchResults, setSearchResults] = useState<number[]>([]);
  const notepadRef = useRef<HTMLDivElement>(null);
  
  // Copy feedback
  const [copied, setCopied] = useState(false);

  // Initialize with the most recent file if available
  useEffect(() => {
    if (files.length > 0 && !selectedFile && !inspectorFile) {
      setSelectedFile(files[files.length - 1]);
      if (files[files.length - 1].status === 'processed') {
        setActiveVersion('processed');
      } else {
        setActiveVersion('original');
      }
    }
  }, [files, selectedFile, inspectorFile]);

  // Handle local inspector file upload
  const handleLocalUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setInspectorFile(file);
      setSelectedFile(null); // Deselect gallery items
      
      const localItem: ProcessedImage = {
        id: 'inspector_' + Date.now(),
        name: file.name,
        originalSize: file.size,
        originalUrl: URL.createObjectURL(file),
        originalBlob: file,
        status: 'pending',
        metadataCleaned: [],
        customMessageInjected: false
      };
      
      setInspectorProcessedImage(localItem);
      setActiveVersion('original');
    }
  };

  const currentImageItem = selectedFile || inspectorProcessedImage;

  // Process the binary contents when file changes
  useEffect(() => {
    if (!currentImageItem) return;

    const fileToAnalyze = activeVersion === 'original' 
      ? currentImageItem.originalBlob 
      : (currentImageItem.processedBlob || currentImageItem.originalBlob);

    setLoading(true);
    setBinarySize(fileToAnalyze.size);

    // 1. Decoded EXIF Metadata analysis
    inspectImageMetadata(fileToAnalyze).then(result => {
      setMetadataTags(result.rawMetadata);
      setHasAIInfo(result.hasAIInfo);
    }).catch(err => {
      console.error(err);
      setMetadataTags([]);
      setHasAIInfo(false);
    });

    // 2. Binary analysis (load first 16KB of file to simulate notepad view)
    const previewChunkSize = 16 * 1024; // 16KB chunk is plenty for a notepad preview
    const reader = new FileReader();
    reader.onload = (e) => {
      const buffer = e.target?.result as ArrayBuffer;
      const bytes = new Uint8Array(buffer);

      // ASCII mode: convert each byte to readable ASCII representation
      let asciiString = '';
      const hexRowsTemp: { offset: string; hex: string; ascii: string }[] = [];
      const extractedStringsTemp: { offset: number; text: string; category?: string }[] = [];

      // Loop for ASCII/Hex
      for (let i = 0; i < bytes.length; i++) {
        const b = bytes[i];
        
        // ASCII mapping: standard printable chars are 32-126.
        // Tabs, carriage returns and line feeds are preserved but handled safely.
        if (b === 10) {
          asciiString += '\n';
        } else if (b === 13) {
          asciiString += '\r';
        } else if (b >= 32 && b <= 126) {
          asciiString += String.fromCharCode(b);
        } else {
          asciiString += '·'; // Dot placeholder in Notepad
        }

        // Hex formatting (rows of 16 bytes)
        if (i % 16 === 0) {
          const offsetStr = i.toString(16).toUpperCase().padStart(8, '0');
          let rowHex = '';
          let rowAscii = '';
          
          for (let j = 0; j < 16; j++) {
            if (i + j < bytes.length) {
              const val = bytes[i + j];
              rowHex += val.toString(16).toUpperCase().padStart(2, '0') + ' ';
              rowAscii += (val >= 32 && val <= 126) ? String.fromCharCode(val) : '.';
            } else {
              rowHex += '   ';
            }
          }
          hexRowsTemp.push({
            offset: offsetStr,
            hex: rowHex.trim(),
            ascii: rowAscii
          });
        }
      }

      // Unix strings style extraction (words of length >= 4)
      let currentWord = '';
      let wordStartOffset = 0;
      for (let i = 0; i < bytes.length; i++) {
        const b = bytes[i];
        if (b >= 32 && b <= 126) {
          if (currentWord === '') wordStartOffset = i;
          currentWord += String.fromCharCode(b);
        } else {
          if (currentWord.length >= 4) {
            // Categorize text strings if they contain known tags
            const lowerWord = currentWord.toLowerCase();
            let category: string | undefined;
            if (lowerWord.includes('midjourney') || lowerWord.includes('stable') || lowerWord.includes('dall') || lowerWord.includes('sdxl') || lowerWord.includes('novelai') || lowerWord.includes('generative')) {
              category = 'IA Forense / Firma';
            } else if (lowerWord.includes('exif') || lowerWord.includes('camera') || lowerWord.includes('canon') || lowerWord.includes('sony') || lowerWord.includes('apple') || lowerWord.includes('fujifilm') || lowerWord.includes('gopro')) {
              category = 'Fabricante / Cámara';
            } else if (lowerWord.includes('photoshop') || lowerWord.includes('gimp') || lowerWord.includes('adobe') || lowerWord.includes('xmp')) {
              category = 'Software / XML';
            } else if (lowerWord.includes('icc') || lowerWord.includes('profile')) {
              category = 'Color / ICC';
            }
            
            extractedStringsTemp.push({
              offset: wordStartOffset,
              text: currentWord,
              category
            });
          }
          currentWord = '';
        }
      }
      if (currentWord.length >= 4) {
        extractedStringsTemp.push({
          offset: wordStartOffset,
          text: currentWord
        });
      }

      setRawText(asciiString);
      setHexRows(hexRowsTemp);
      setExtractedStrings(extractedStringsTemp);
      setLoading(false);
    };
    reader.readAsArrayBuffer(fileToAnalyze.slice(0, previewChunkSize));

    // Reset search
    setSearchQuery('');
    setSearchIndex(-1);
    setSearchResults([]);

  }, [currentImageItem, activeVersion]);

  // Handle Search Inside Notepad (ASCII View)
  useEffect(() => {
    if (!searchQuery || viewMode !== 'ascii') {
      setSearchResults([]);
      setSearchIndex(-1);
      return;
    }

    const indices: number[] = [];
    const query = searchQuery.toLowerCase();
    let pos = rawText.toLowerCase().indexOf(query);

    while (pos !== -1) {
      indices.push(pos);
      pos = rawText.toLowerCase().indexOf(query, pos + 1);
    }

    setSearchResults(indices);
    if (indices.length > 0) {
      setSearchIndex(0);
    } else {
      setSearchIndex(-1);
    }
  }, [searchQuery, rawText, viewMode]);

  const handleNextSearch = () => {
    if (searchResults.length === 0) return;
    const nextIdx = (searchIndex + 1) % searchResults.length;
    setSearchIndex(nextIdx);
    scrollToSearchResult(searchResults[nextIdx]);
  };

  const handlePrevSearch = () => {
    if (searchResults.length === 0) return;
    const prevIdx = (searchIndex - 1 + searchResults.length) % searchResults.length;
    setSearchIndex(prevIdx);
    scrollToSearchResult(searchResults[prevIdx]);
  };

  const scrollToSearchResult = (charIndex: number) => {
    const notepad = notepadRef.current;
    if (!notepad) return;

    // Estimate scroll position based on charIndex ratio to avoid complex DOM parsing in pre text
    const textLength = rawText.length;
    if (textLength === 0) return;

    const ratio = charIndex / textLength;
    const maxScroll = notepad.scrollHeight - notepad.clientHeight;
    notepad.scrollTop = maxScroll * ratio;
  };

  const copyToClipboard = () => {
    let textToCopy = '';
    if (viewMode === 'ascii') {
      textToCopy = rawText;
    } else if (viewMode === 'hex') {
      textToCopy = hexRows.map(r => `${r.offset} : ${r.hex} | ${r.ascii}`).join('\n');
    } else {
      textToCopy = extractedStrings.map(s => `[${s.offset.toString(16).toUpperCase()}] ${s.text} ${s.category ? `(${s.category})` : ''}`).join('\n');
    }

    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Identify image format
  const imageFormat = () => {
    if (!currentImageItem) return 'Desconocido';
    const type = currentImageItem.originalBlob.type;
    if (type.includes('png')) return 'PNG (Portable Network Graphics)';
    if (type.includes('jpeg') || type.includes('jpg')) return 'JPEG (Joint Photographic Experts Group)';
    if (type.includes('webp')) return 'WEBP (Google Image Format)';
    return type.toUpperCase() || 'Formato Desconocido';
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col gap-6" id="notepad-inspector-container">
      
      {/* Tab Header description */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800 pb-5">
        <div>
          <h3 className="font-bold text-slate-100 text-base flex items-center gap-2">
            <Terminal size={18} className="text-violet-400 animate-pulse" />
            Visor Binario e Inspector de Metadatos (Estilo Bloc de Notas)
          </h3>
          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
            Examina los píxeles de cualquier imagen a nivel de bytes en bruto y visualiza metadatos EXIF / XML. Descubre firmas secretas de IA y verifica cómo el Saneador purga y reescribe completamente el archivo como un lienzo estéril de base.
          </p>
        </div>

        {/* Quick select dropdown if there are system files */}
        <div className="flex items-center gap-3 w-full md:w-auto">
          {files.length > 0 && (
            <div className="flex-1 md:flex-initial">
              <label className="block text-[10px] uppercase font-bold text-slate-500 tracking-wider mb-1">Elegir de la lista</label>
              <select
                id="select-inspector-image"
                value={selectedFile ? selectedFile.id : ''}
                onChange={(e) => {
                  const found = files.find(f => f.id === e.target.value);
                  if (found) {
                    setSelectedFile(found);
                    setInspectorFile(null);
                    setInspectorProcessedImage(null);
                    if (found.status === 'processed') {
                      setActiveVersion('processed');
                    } else {
                      setActiveVersion('original');
                    }
                  }
                }}
                className="w-full md:w-60 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-violet-500"
              >
                <option value="" disabled>Selecciona una imagen...</option>
                {files.map(f => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.status === 'processed' ? 'Saneada' : 'Pendiente'})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Quick upload local file within the inspector */}
          <div className="flex-shrink-0">
            <label className="block text-[10px] uppercase font-bold text-slate-500 tracking-wider mb-1">Cargar otra imagen</label>
            <label className="flex items-center gap-2 px-3 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer text-xs text-slate-300 hover:text-white transition group">
              <FileUp size={13} className="text-violet-400 group-hover:scale-110 transition-transform" />
              <span>Cargar Archivo</span>
              <input 
                type="file" 
                accept="image/*" 
                onChange={handleLocalUpload} 
                className="hidden" 
              />
            </label>
          </div>
        </div>
      </div>

      {!currentImageItem ? (
        /* Empty State */
        <div className="flex flex-col items-center justify-center p-12 text-center bg-slate-950/60 rounded-xl border border-slate-850 py-16">
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-full text-slate-500 mb-4 shadow-inner">
            <FileText size={32} />
          </div>
          <h4 className="text-slate-300 font-semibold mb-1.5 text-sm uppercase tracking-wider">No hay imágenes en cola</h4>
          <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
            Sube un archivo en las pestañas anteriores o haz clic en "Cargar Archivo" para abrir su estructura de bytes binarios en nuestro emulador y verificar la presencia de registros ocultos u EXIF.
          </p>
        </div>
      ) : (
        /* Main Workspace layout split */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* LEFT COLUMN: Large Preview Panels & Control Cards (4 cols) */}
          <div className="lg:col-span-4 flex flex-col gap-5">
            
            {/* 1. Large Screen Box */}
            <div className="bg-slate-950 rounded-xl border border-slate-850 overflow-hidden shadow-inner flex flex-col">
              <div className="bg-slate-900/80 px-4 py-2.5 border-b border-slate-850 flex items-center justify-between">
                <span className="text-[10px] font-extrabold text-violet-400 uppercase tracking-widest flex items-center gap-1.5">
                  <FileImage size={11} />
                  Previsualización de Imagen
                </span>
                
                {/* Version Toggle */}
                {currentImageItem.processedBlob && (
                  <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded border border-slate-800">
                    <button
                      id="inspector-original-btn"
                      onClick={() => setActiveVersion('original')}
                      className={`text-[9.5px] px-2 py-0.5 rounded font-semibold transition ${
                        activeVersion === 'original' 
                          ? 'bg-violet-600 text-white' 
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Original
                    </button>
                    <button
                      id="inspector-cleaned-btn"
                      onClick={() => setActiveVersion('processed')}
                      className={`text-[9.5px] px-2 py-0.5 rounded font-semibold transition ${
                        activeVersion === 'processed' 
                          ? 'bg-violet-600 text-white' 
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Saneada
                    </button>
                  </div>
                )}
              </div>

              {/* Dynamic Image Placement Container */}
              <div className="p-4 bg-[linear-gradient(45deg,#0e1520_25%,transparent_25%),linear-gradient(-45deg,#0e1520_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#0e1520_75%),linear-gradient(-45deg,transparent_75%,#0e1520_75%)] bg-[size:16px_16px] bg-[#020617] h-64 flex items-center justify-center relative group">
                <img
                  src={activeVersion === 'original' ? currentImageItem.originalUrl : currentImageItem.processedUrl}
                  alt={currentImageItem.name}
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full object-contain rounded shadow-lg border border-slate-900"
                />
                <div className="absolute bottom-2 left-2 bg-slate-950/90 text-[10px] font-mono text-slate-400 px-2.5 py-1 rounded border border-slate-800 flex items-center gap-1">
                  <span>Dimensions:</span>
                  <span className="text-violet-300 font-bold">
                    {currentImageItem.width && currentImageItem.height 
                      ? `${currentImageItem.width} × ${currentImageItem.height} px` 
                      : 'Cargando...'}
                  </span>
                </div>
              </div>

              {/* Technical description details list */}
              <div className="bg-slate-900/40 p-4 border-t border-slate-850 flex flex-col gap-2.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-400 font-medium">Nombre de archivo:</span>
                  <span className="text-slate-200 font-mono text-[11px] truncate max-w-[160px]" title={currentImageItem.name}>
                    {currentImageItem.name}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-400 font-medium">Formato de imagen:</span>
                  <span className="text-slate-300 font-mono text-[10px]">
                    {imageFormat()}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-400 font-medium">Tamaño del archivo:</span>
                  <span className="text-slate-200 font-mono font-semibold">
                    {activeVersion === 'original' 
                      ? `${(currentImageItem.originalSize / 1024).toFixed(1)} KB`
                      : `${((currentImageItem.processedSize || currentImageItem.originalSize) / 1024).toFixed(1)} KB`
                    }
                  </span>
                </div>
              </div>
            </div>

            {/* 2. Decoded XML/EXIF Structural Metadata Pane */}
            <div className="bg-slate-950 rounded-xl border border-slate-850 p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-900">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                  <Layers size={13} className="text-violet-400" />
                  Metadatos Decodificados
                </div>
                <div>
                  {loading ? (
                    <span className="text-[10px] text-slate-500 animate-pulse">Escaneando...</span>
                  ) : hasAIInfo ? (
                    <span className="text-[9px] bg-rose-500/10 text-rose-400 border border-rose-500/20 px-2 py-0.5 rounded-full font-bold flex items-center gap-0.5">
                      <ShieldAlert size={10} />
                      Con Rastro de IA
                    </span>
                  ) : (
                    <span className="text-[9px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full font-bold flex items-center gap-0.5">
                      <CheckCircle2 size={10} />
                      Esterilizado
                    </span>
                  )}
                </div>
              </div>

              {/* Decoded tags scroll collection display */}
              <div className="h-44 overflow-y-auto custom-scrollbar text-[10px] flex flex-col gap-1.5 pr-1">
                {metadataTags.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-slate-500 text-center p-4">
                    <Info size={18} className="mb-1 text-slate-600" />
                    <p className="leading-relaxed">Ningún registro de metadatos o comentarios textuales estructurados fue encontrado en la exploración directa de la imagen.</p>
                  </div>
                ) : (
                  metadataTags.map((tag, idx) => {
                    const isAIFound = 
                      tag.value.toLowerCase().includes('midjourney') || 
                      tag.value.toLowerCase().includes('stable') || 
                      tag.value.toLowerCase().includes('dall') || 
                      tag.key.toLowerCase().includes('parameters') ||
                      tag.key.toLowerCase().includes('prompt');
                    return (
                      <div 
                        key={idx} 
                        className={`p-2 rounded border border-slate-850 flex flex-col gap-1 transition-all ${
                          isAIFound ? 'bg-rose-950/20 border-rose-900/20 text-rose-200' : 'bg-slate-900/40 text-slate-300'
                        }`}
                      >
                        <dt className="font-mono text-slate-400 uppercase font-extrabold text-[9px] tracking-wider truncate">
                          {tag.key}
                        </dt>
                        <dd className="font-mono break-all leading-normal text-slate-200 text-[10.5px]">
                          {tag.value}
                        </dd>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN: Interactive Classic Windows Notepad Emulator (8 cols) */}
          <div className="lg:col-span-8 bg-slate-950 rounded-xl border border-slate-850 overflow-hidden flex flex-col shadow-lg">
            
            {/* Windows Style Notepad Title Bar */}
            <div className="bg-gradient-to-r from-slate-900 to-slate-950 px-4 py-2 border-b border-slate-850 flex items-center justify-between select-none">
              <div className="flex items-center gap-2">
                <FileText size={14} className="text-amber-500 animate-pulse" />
                <span className="text-xs font-mono font-medium text-slate-300">
                  {currentImageItem.name} - Bloc de Notas de Bytes
                </span>
              </div>
              <div className="flex gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full bg-slate-800 border border-slate-700"></div>
                <div className="w-2.5 h-2.5 rounded-full bg-slate-800 border border-slate-700"></div>
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-600 border border-emerald-500/20 shadow"></div>
              </div>
            </div>

            {/* Classic Notepad Dropdown Menus */}
            <div className="bg-slate-900/50 px-3 py-1 border-b border-slate-850 flex items-center gap-4 text-[11px] font-mono text-slate-400 select-none">
              <span className="hover:text-slate-200 cursor-pointer">Archivo</span>
              <span className="hover:text-slate-200 cursor-pointer">Edición</span>
              <span className="hover:text-slate-200 cursor-pointer">Formato</span>
              <span className="hover:text-slate-200 cursor-pointer">Ver</span>
              <span className="hover:text-slate-200 cursor-pointer">Ayuda</span>
              
              <div className="ml-auto flex items-center gap-1.5 bg-slate-950 border border-slate-800 px-1 py-0.5 rounded">
                <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider px-1">Ver:</span>
                <button
                  id="btn-notepad-ascii"
                  onClick={() => setViewMode('ascii')}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    viewMode === 'ascii' 
                      ? 'bg-violet-600 text-white' 
                      : 'hover:text-slate-300 text-slate-405'
                  }`}
                >
                  Texto ASCII
                </button>
                <button
                  id="btn-notepad-hex"
                  onClick={() => setViewMode('hex')}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    viewMode === 'hex' 
                      ? 'bg-violet-600 text-white' 
                      : 'hover:text-slate-300 text-slate-405'
                  }`}
                >
                  Hex Grid
                </button>
                <button
                  id="btn-notepad-strings"
                  onClick={() => setViewMode('strings')}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    viewMode === 'strings' 
                      ? 'bg-violet-600 text-white' 
                      : 'hover:text-slate-300 text-slate-405'
                  }`}
                >
                  Extracción Texto
                </button>
              </div>
            </div>

            {/* Control Bar inside the pad: Search & Copy */}
            <div className="p-3 bg-slate-900/30 border-b border-slate-850 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-slate-500 uppercase font-bold tracking-wider">
                  Bandeja de bytes:
                </span>
                <div className="text-[10.5px] font-mono text-slate-300 bg-slate-950 px-2 py-0.5 rounded border border-slate-800/80">
                  Lectura parcial: <span className="text-violet-400 font-bold">16,384 bytes</span> de {binarySize ? `${(binarySize / 1024).toFixed(1)} KB` : '...'}
                </div>
              </div>

              {/* Custom Search Box if ascii view */}
              {viewMode === 'ascii' && (
                <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-xs">
                  <Search size={12} className="text-slate-500" />
                  <input
                    id="search-notepad-input"
                    type="text"
                    placeholder="Buscar rastro de IA or metadata..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="bg-transparent border-none text-slate-200 placeholder:text-slate-650 focus:outline-none focus:ring-0 text-xs w-48 font-mono"
                  />
                  {searchResults.length > 0 && (
                    <div className="flex items-center gap-1 ml-1 pl-1 border-l border-slate-800">
                      <span className="text-[10px] font-mono text-slate-400">
                        {searchIndex + 1}/{searchResults.length}
                      </span>
                      <button 
                        id="btn-notepad-search-prev"
                        onClick={handlePrevSearch} 
                        className="text-slate-500 hover:text-slate-200 font-bold px-1"
                        title="Anterior"
                      >
                        ▲
                      </button>
                      <button 
                        id="btn-notepad-search-next"
                        onClick={handleNextSearch} 
                        className="text-slate-500 hover:text-slate-200 font-bold px-1"
                        title="Siguiente"
                      >
                        ▼
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Utility actions inside notepad */}
              <div className="flex items-center gap-1">
                <button
                  id="btn-notepad-copy"
                  onClick={copyToClipboard}
                  className="px-2.5 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-850 hover:border-slate-700 rounded-lg transition text-slate-300 hover:text-white text-[11px] flex items-center gap-1 font-semibold"
                >
                  <Copy size={11} className={copied ? "text-emerald-400" : "text-violet-400"} />
                  {copied ? '¡Copiado!' : 'Copiar Texto'}
                </button>
              </div>
            </div>

            {/* Core Notepads contents body wrapper */}
            <div 
              ref={notepadRef}
              id="notepad-scroll-body"
              className="bg-slate-950 p-4 font-mono text-[11.5px] leading-relaxed overflow-y-auto h-[400px] select-text select-all custom-scrollbar flex flex-col relative"
            >
              {loading ? (
                /* Loading Overlay state */
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 backdrop-blur-sm z-30">
                  <div className="w-5 h-5 rounded-full border-2 border-violet-500 border-t-transparent animate-spin mb-2"></div>
                  <span className="text-xs text-slate-450 font-mono tracking-wider">Cargando bytes binarios...</span>
                </div>
              ) : null}

              {/* View 1: ASCII Notepad (Raw mapped text with dots) */}
              {viewMode === 'ascii' && (
                <div className="whitespace-pre-wrap break-all text-slate-400" style={{ wordBreak: 'break-all' }}>
                  {rawText ? (
                    rawText.split('\n').map((line, lIdx) => {
                      // Check if line contains known AI strings to highlight them directly in the note
                      const isAILine = line.includes('Stable') || line.includes('Midjourney') || line.includes('parameters') || line.includes('XML');
                      return (
                        <div 
                          key={lIdx} 
                          className={`font-mono leading-normal select-text ${
                            isAILine ? 'bg-violet-950/20 text-violet-300 font-semibold' : ''
                          }`}
                        >
                          {line}
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-slate-600 italic">No hay datos binarios legibles.</div>
                  )}
                </div>
              )}

              {/* View 2: Detailed Hex Grid Table Representation */}
              {viewMode === 'hex' && (
                <div className="flex flex-col gap-0.5 select-text">
                  <div className="text-slate-500 font-bold border-b border-slate-900 pb-1.5 mb-1.5 flex select-none">
                    <span className="w-16 flex-shrink-0 text-slate-500">OFFSET</span>
                    <span className="flex-1 text-slate-400">VALORES HEXADECIMALES EN BYTES</span>
                    <span className="w-36 flex-shrink-0 text-slate-500 text-right">MAPPING ASCII</span>
                  </div>
                  {hexRows.map((row, rIdx) => (
                    <div key={rIdx} className="flex font-mono hover:bg-slate-900/30 py-0.5 transition-colors group">
                      <span className="w-16 flex-shrink-0 text-violet-500/80 font-semibold select-none">
                        {row.offset}
                      </span>
                      <span className="flex-1 text-slate-300 font-mono tracking-wider break-all text-[11px]">
                        {row.hex}
                      </span>
                      <span className="w-36 flex-shrink-0 text-amber-300 font-mono text-right truncate bg-slate-900/10 group-hover:bg-slate-900/40 px-1 rounded transition-colors select-all">
                        {row.ascii}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* View 3: Structured Strings Finder Extraction */}
              {viewMode === 'strings' && (
                <div className="flex flex-col gap-1 select-text">
                  <div className="bg-slate-900 px-3 py-2 rounded-lg border border-slate-800 text-[10px] text-slate-400 mb-3 select-none flex items-center justify-between leading-relaxed">
                    <span>
                      Se extrajeron cadenas continuas con caracteres legibles de tamaño ≥ 4 bytes. Ideal para encontrar marcas ocultas, XMLs o metadatos perdidos.
                    </span>
                    <span className="text-violet-400 font-mono font-bold">
                      {extractedStrings.length} cadenas halladas
                    </span>
                  </div>

                  <table className="w-full text-left">
                    <thead>
                      <tr className="text-slate-500 border-b border-slate-900 pb-1 text-[11px] select-none">
                        <th className="pb-2 font-semibold">Desplazamiento</th>
                        <th className="pb-2 font-semibold font-mono pl-3">Cadena Legible Hallada</th>
                        <th className="pb-2 font-semibold pl-3 text-right">Categoría Rastro</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900">
                      {extractedStrings.map((str, sIdx) => (
                        <tr 
                          key={sIdx} 
                          className={`hover:bg-slate-900/40 transition-colors ${
                            str.category ? 'bg-violet-950/10 font-medium' : ''
                          }`}
                        >
                          <td className="py-2.5 font-mono text-slate-500 text-[10.5px]">
                            0x{str.offset.toString(16).toUpperCase().padStart(6, '0')}
                          </td>
                          <td className="py-2.5 pl-3 font-mono text-slate-200 select-all font-semibold break-all max-w-[340px] leading-relaxed">
                            {str.text}
                          </td>
                          <td className="py-2.5 pl-3 text-right">
                            {str.category ? (
                              <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold border ${
                                str.category.includes('IA') 
                                  ? 'bg-rose-500/10 text-rose-350 border-rose-500/20' 
                                  : str.category.includes('Cámara')
                                  ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                                  : 'bg-violet-500/10 text-violet-300 border-violet-500/20'
                              }`}>
                                {str.category}
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-600 font-mono">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Notepad status bar at very bottom */}
            <div className="bg-slate-900 px-4 py-2 border-t border-slate-850 flex items-center justify-between text-[10.5px] font-mono text-slate-500 select-none">
              <span>Codificación: UTF-8</span>
              <span>Línea: {rawText.split('\n').length} • Caracteres: {rawText.length}</span>
              <span className="text-[11px] text-violet-400/80 font-bold">✓ Visor en Tiempo Real</span>
            </div>

          </div>

        </div>
      )}

      {/* Explanatory Info Card on Binary Forensics / SynthID at the very bottom */}
      <div className="bg-slate-950/40 border border-slate-850 p-5 rounded-2xl flex flex-col md:flex-row gap-5 items-center">
        <div className="bg-violet-600/10 text-violet-400 p-3.5 rounded-xl border border-violet-500/10 self-start md:self-auto flex-shrink-0">
          <Terminal size={22} />
        </div>
        <div>
          <h4 className="font-semibold text-slate-200 text-xs tracking-wider uppercase mb-1">
            ¿Cómo funciona el análisis a nivel de bloc de notas?
          </h4>
          <p className="text-xs text-slate-400 leading-relaxed">
            Las imágenes digitales no son solo píxeles visuales; son archivos binarios estructurados en bloques (chunks). Las inteligencias artificiales generativas (como Midjourney o DALL-E) y las plataformas de redes sociales inyectan bloques especiales invisibles (XMP, tEXt, comentarios persistentes u hashes de rastreo) que revelan de dónde proviene el archivo. Al abrir la imagen con un canónico "bloc de notas", puedes ver estas firmas ocultas grabadas en texto plano. Nuestro <strong>Saneador</strong> borra estas firmas de raíz reconstruyendo la matriz de la imagen píxel por píxel sobre un lienzo vacío y esterilizado de metatags.
          </p>
        </div>
      </div>

    </div>
  );
}
