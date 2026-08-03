import React, { useState } from 'react';
import ImageCensorCompositor from './ImageCensorCompositor';
import MangaComposer from './MangaComposer';

interface UnifiedStudioEditorProps {
  onBackToMenu?: () => void;
  files?: any[];
  initialMode?: 'manga' | 'censor';
}

export default function UnifiedStudioEditor({ 
  onBackToMenu, 
  files = [], 
  initialMode = 'manga' 
}: UnifiedStudioEditorProps) {
  const [mode, setMode] = useState<'manga' | 'censor'>(initialMode);

  return (
    <div className="w-full h-full">
      {mode === 'manga' ? (
        <MangaComposer 
          files={files} 
          onBackToMenu={onBackToMenu} 
          onSwitchMode={(newMode) => setMode(newMode)} 
        />
      ) : (
        <ImageCensorCompositor 
          onBackToMenu={onBackToMenu} 
          onSwitchMode={(newMode) => setMode(newMode)} 
        />
      )}
    </div>
  );
}
