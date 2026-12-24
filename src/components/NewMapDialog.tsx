import React, { useState, useCallback } from 'react';
import type { MapMode, GridConfig, HexOrientation, OffsetType } from '@/lib/types';
import { DEFAULT_TERRAIN_TYPES } from '@/lib/types';
import { loadImageAsDataUrl } from '@/lib/storage';
import type { BiomeType } from '@/lib/generator/types';

export interface GenerationOptions {
  generateTerrain: boolean;
  generateFeatures: boolean;
  featureChance: number;
  includeLandmarks: boolean;
  includeSettlements: boolean;
  includeLairs: boolean;
  includeDungeons: boolean;
  generateFactions: boolean;
  startingBiome?: BiomeType;
}

interface NewMapDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (options: {
    name: string;
    mode: MapMode;
    gridConfig: Partial<GridConfig>;
    imageData?: { src: string; width: number; height: number; fileName: string };
    defaultTerrain?: string;
    generation?: GenerationOptions;
  }) => void;
}

const NewMapDialog: React.FC<NewMapDialogProps> = ({
  isOpen,
  onClose,
  onCreate,
}) => {
  const [mode, setMode] = useState<MapMode>('blank');
  const [name, setName] = useState('');
  const [cols, setCols] = useState(10);
  const [rows, setRows] = useState(10);
  const [hexSize, setHexSize] = useState(32);
  const [orientation, setOrientation] = useState<HexOrientation>('pointy-top');
  const [rowOffset, setRowOffset] = useState<OffsetType>('odd');
  const [colOffset, setColOffset] = useState<OffsetType>('odd');
  
  // Image overlay options
  const [imageData, setImageData] = useState<{
    src: string;
    width: number;
    height: number;
    fileName: string;
  } | null>(null);
  const [originX, setOriginX] = useState(50);
  const [originY, setOriginY] = useState(50);
  const [colSpacing, setColSpacing] = useState<number | undefined>(undefined);
  const [rowSpacing, setRowSpacing] = useState<number | undefined>(undefined);
  const [defaultTerrain, setDefaultTerrain] = useState('unknown');
  
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Generation options
  const [generateTerrain, setGenerateTerrain] = useState(false);
  const [generateFeatures, setGenerateFeatures] = useState(false);
  const [featureChance, setFeatureChance] = useState(15);
  const [includeLandmarks, setIncludeLandmarks] = useState(true);
  const [includeSettlements, setIncludeSettlements] = useState(true);
  const [includeLairs, setIncludeLairs] = useState(true);
  const [includeDungeons, setIncludeDungeons] = useState(true);
  const [generateFactions, setGenerateFactions] = useState(true);
  const [startingBiome, setStartingBiome] = useState<BiomeType | ''>('');
  
  const handleImageSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      const result = await loadImageAsDataUrl(file);
      setImageData({
        src: result.dataUrl,
        width: result.width,
        height: result.height,
        fileName: file.name,
      });
      
      // Auto-set name from file if not set
      if (!name) {
        const baseName = file.name.replace(/\.[^/.]+$/, '');
        setName(baseName);
      }
    } catch (err) {
      setError('Falha ao carregar a imagem');
    } finally {
      setIsLoading(false);
    }
  }, [name]);
  
  const handleCreate = useCallback(() => {
    if (!name.trim()) {
      setError('Digite um nome para o mapa');
      return;
    }
    
    if (mode === 'overlay' && !imageData) {
      setError('Selecione uma imagem para o modo sobreposição');
      return;
    }
    
    const generation = generateTerrain ? {
      generateTerrain,
      generateFeatures,
      featureChance,
      includeLandmarks,
      includeSettlements,
      includeLairs,
      includeDungeons,
      generateFactions,
      startingBiome: startingBiome || undefined,
    } : undefined;
    
    onCreate({
      name: name.trim(),
      mode,
      gridConfig: {
        cols,
        rows,
        hexSize,
        orientation,
        rowOffset,
        colOffset,
        originX,
        originY,
        colSpacing,
        rowSpacing,
        startCol: 1,
        startRow: 1,
      },
      imageData: imageData || undefined,
      defaultTerrain: generateTerrain ? undefined : defaultTerrain,
      generation,
    });
    
    // Reset form
    setName('');
    setImageData(null);
    setDefaultTerrain('unknown');
    setGenerateTerrain(false);
    setGenerateFeatures(false);
    setError(null);
  }, [name, mode, cols, rows, hexSize, orientation, rowOffset, colOffset, originX, originY, colSpacing, rowSpacing, imageData, defaultTerrain, generateTerrain, generateFeatures, featureChance, includeLandmarks, includeSettlements, includeLairs, includeDungeons, generateFactions, startingBiome, onCreate]);
  
  if (!isOpen) return null;
  
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Criar Novo Mapa</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        
        <div className="modal-content">
          {error && (
            <div className="mb-3" style={{ 
              padding: 'var(--spacing-sm)', 
              background: 'var(--danger)', 
              borderRadius: 'var(--radius-sm)',
              color: 'white',
            }}>
              {error}
            </div>
          )}
          
          {/* Mode Selection */}
          <div className="form-group">
            <label className="form-label">Tipo de Mapa</label>
            <div className="flex gap-2">
              <button
                className={`btn flex-1 ${mode === 'blank' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setMode('blank')}
              >
                Mapa em Branco
              </button>
              <button
                className={`btn flex-1 ${mode === 'overlay' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setMode('overlay')}
              >
                Sobreposição de Imagem
              </button>
            </div>
            <p className="text-muted text-sm mt-1">
              {mode === 'blank' 
                ? 'Crie uma grade hexagonal vazia para montar do zero'
                : 'Sobreponha uma grade hexagonal a uma imagem de mapa existente'}
            </p>
          </div>
          
          {/* Image Upload (overlay mode) */}
          {mode === 'overlay' && (
            <div className="form-group">
              <label className="form-label">Imagem do Mapa</label>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageSelect}
                style={{ display: 'none' }}
                id="image-upload"
              />
              <label 
                htmlFor="image-upload" 
                className="btn btn-secondary"
                style={{ cursor: 'pointer', display: 'block', textAlign: 'center' }}
              >
                {isLoading ? 'Carregando...' : imageData ? `✓ ${imageData.fileName}` : 'Selecionar Imagem...'}
              </label>
              {imageData && (
                <p className="text-muted text-sm mt-1">
                  {imageData.width} × {imageData.height} pixels
                </p>
              )}
            </div>
          )}
          
          {/* Map Name */}
          <div className="form-group">
            <label className="form-label">Nome do Mapa</label>
            <input
              type="text"
              className="form-input"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Mapa da Minha Campanha"
            />
          </div>
          
          {/* Generation Options (blank mode only) */}
          {mode === 'blank' && (
            <div className="form-group">
              <label className="form-label">Geração de Terreno</label>
              <div className="flex gap-2 mb-2">
                <button
                  className={`btn flex-1 ${!generateTerrain ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setGenerateTerrain(false)}
                >
                  Manual
                </button>
                <button
                  className={`btn flex-1 ${generateTerrain ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setGenerateTerrain(true)}
                >
                  Gerar Automaticamente
                </button>
              </div>
              <p className="text-muted text-sm">
                {generateTerrain 
                  ? 'Gera terreno aleatório usando o algoritmo do Gerador de Sandbox'
                  : 'Começa com um tipo de terreno uniforme'}
              </p>
            </div>
          )}
          
          {/* Default Terrain (manual mode) */}
          {(!generateTerrain || mode === 'overlay') && (
            <div className="form-group">
              <label className="form-label">Terreno Padrão</label>
              <select
                className="form-select"
                value={defaultTerrain}
                onChange={e => setDefaultTerrain(e.target.value)}
              >
                {DEFAULT_TERRAIN_TYPES.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <p className="text-muted text-sm mt-1">
                Todos os hexágonos começarão com este tipo de terreno
              </p>
            </div>
          )}
          
          {/* Auto-Generation Options */}
          {mode === 'blank' && generateTerrain && (
            <>
              <div className="form-group">
                <label className="form-label">Bioma Inicial (opcional)</label>
                <select
                  className="form-select"
                  value={startingBiome}
                  onChange={e => setStartingBiome(e.target.value as BiomeType | '')}
                >
                  <option value="">Aleatório</option>
                  <option value="grassland">Campo</option>
                  <option value="forest">Floresta</option>
                  <option value="hills">Colinas</option>
                  <option value="marsh">Pântano</option>
                  <option value="mountains">Montanhas</option>
                </select>
              </div>
              
              <div className="form-group">
                <div className="panel-row mb-2">
                  <span className="panel-row-label">Gerar Recursos</span>
                  <button
                    className={`btn btn-sm ${generateFeatures ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setGenerateFeatures(!generateFeatures)}
                  >
                    {generateFeatures ? 'Ativado' : 'Desativado'}
                  </button>
                </div>
                
                {generateFeatures && (
                  <div style={{ marginLeft: 'var(--spacing-md)' }}>
                    <div className="form-group">
                      <label className="form-label">
                        Chance de Recurso: {featureChance}%
                      </label>
                      <input
                        type="range"
                        className="form-range"
                        min="5"
                        max="50"
                        step="5"
                        value={featureChance}
                        onChange={e => setFeatureChance(parseInt(e.target.value))}
                      />
                    </div>
                    
                    <div className="flex flex-col gap-1">
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={includeLandmarks}
                          onChange={e => setIncludeLandmarks(e.target.checked)}
                        />
                        <span className="text-sm">Marcos</span>
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={includeSettlements}
                          onChange={e => setIncludeSettlements(e.target.checked)}
                        />
                        <span className="text-sm">Assentamentos</span>
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={includeLairs}
                          onChange={e => setIncludeLairs(e.target.checked)}
                        />
                        <span className="text-sm">Covis</span>
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={includeDungeons}
                          onChange={e => setIncludeDungeons(e.target.checked)}
                        />
                        <span className="text-sm">Masmorras</span>
                      </label>
                    </div>
                    
                    <div className="mt-3">
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={generateFactions}
                          onChange={e => setGenerateFactions(e.target.checked)}
                        />
                        <span className="text-sm">Gerar Facções</span>
                      </label>
                      <p className="text-xs text-muted mt-1" style={{ marginLeft: '1.5rem' }}>
                        Cria facções para cidades, castelos, torres e mosteiros
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
          
          {/* Grid Size */}
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Colunas</label>
              <input
                type="number"
                className="form-input"
                value={cols}
                onChange={e => setCols(Math.max(1, parseInt(e.target.value) || 1))}
                min={1}
                max={100}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Linhas</label>
              <input
                type="number"
                className="form-input"
                value={rows}
                onChange={e => setRows(Math.max(1, parseInt(e.target.value) || 1))}
                min={1}
                max={100}
              />
            </div>
          </div>
          
          {/* Hex Options */}
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Tamanho do Hex (px)</label>
              <input
                type="number"
                className="form-input"
                value={hexSize}
                onChange={e => setHexSize(Math.max(10, parseInt(e.target.value) || 32))}
                min={10}
                max={100}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Orientação</label>
              <select
                className="form-select"
                value={orientation}
                onChange={e => setOrientation(e.target.value as HexOrientation)}
              >
                <option value="pointy-top">Ponta no Topo</option>
                <option value="flat-top">Topo Plano</option>
              </select>
            </div>
          </div>
          
          {/* Offset Options */}
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">
                {orientation === 'pointy-top' ? 'Deslocamento de Linha' : 'Deslocamento de Coluna'}
              </label>
              <select
                className="form-select"
                value={orientation === 'pointy-top' ? rowOffset : colOffset}
                onChange={e => {
                  const value = e.target.value as OffsetType;
                  if (orientation === 'pointy-top') {
                    setRowOffset(value);
                  } else {
                    setColOffset(value);
                  }
                }}
              >
                <option value="odd">Ímpar (1, 3, 5...)</option>
                <option value="even">Par (2, 4, 6...)</option>
              </select>
            </div>
          </div>
          
          {/* Origin Position (overlay mode) */}
          {mode === 'overlay' && (
            <>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Origem X</label>
                  <input
                    type="number"
                    className="form-input"
                    value={originX}
                    onChange={e => setOriginX(parseInt(e.target.value) || 0)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Origem Y</label>
                  <input
                    type="number"
                    className="form-input"
                    value={originY}
                    onChange={e => setOriginY(parseInt(e.target.value) || 0)}
                  />
                </div>
              </div>
              
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Espaçamento de Colunas (opcional)</label>
                  <input
                    type="number"
                    className="form-input"
                    value={colSpacing ?? ''}
                    onChange={e => setColSpacing(e.target.value ? parseFloat(e.target.value) : undefined)}
                    placeholder="Auto"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Espaçamento de Linhas (opcional)</label>
                  <input
                    type="number"
                    className="form-input"
                    value={rowSpacing ?? ''}
                    onChange={e => setRowSpacing(e.target.value ? parseFloat(e.target.value) : undefined)}
                    placeholder="Auto"
                  />
                </div>
              </div>
            </>
          )}
        </div>
        
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button 
            className="btn btn-primary" 
            onClick={handleCreate}
            disabled={isLoading}
          >
            Criar Mapa
          </button>
        </div>
      </div>
    </div>
  );
};

export default NewMapDialog;
