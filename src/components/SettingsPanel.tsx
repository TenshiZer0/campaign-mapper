import React, { useCallback, useMemo, useState } from 'react';
import type { CampaignSettings, GridConfig, TerrainType, ImageOverlay } from '@/lib/types';
import { DEFAULT_TERRAIN_TYPES } from '@/lib/types';
import { getHexSpacing, getHexDimensions } from '@/lib/hexUtils';
import { useDialogs } from './DialogProvider';
import {
  clampLabelScale,
  LABEL_SCALE_DEFAULT,
  LABEL_SCALE_MAX,
  LABEL_SCALE_MIN,
  LABEL_SCALE_SLIDER_MAX,
} from '@/lib/hexDecorations';

interface SettingsPanelProps {
  settings: CampaignSettings;
  gridConfig: GridConfig;
  imageOverlay?: ImageOverlay;
  onSettingsChange: (updates: Partial<CampaignSettings>) => void;
  onGridConfigChange: (updates: Partial<GridConfig>) => void;
  onImageOverlayChange?: (updates: Partial<ImageOverlay>) => void;
  onClose: () => void;
}

// Accordion section component
interface AccordionProps {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

const Accordion: React.FC<AccordionProps> = ({ title, defaultOpen = false, children }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  
  return (
    <div className="accordion">
      <button 
        className="accordion-header"
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className="accordion-title">{title}</span>
        <span className="accordion-icon">{isOpen ? '▼' : '▶'}</span>
      </button>
      {isOpen && (
        <div className="accordion-content">
          {children}
        </div>
      )}
    </div>
  );
};

// Increment control component for fine-tuning values
interface IncrementControlProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  fineStep?: number;
  min?: number;
  max?: number;
  decimals?: number;
}

const IncrementControl: React.FC<IncrementControlProps> = ({
  label,
  value,
  onChange,
  step = 1,
  fineStep = 0.1,
  min,
  max,
  decimals = 1,
}) => {
  const adjust = useCallback((delta: number) => {
    let newValue = value + delta;
    if (min !== undefined) newValue = Math.max(min, newValue);
    if (max !== undefined) newValue = Math.min(max, newValue);
    onChange(Number(newValue.toFixed(decimals)));
  }, [value, onChange, min, max, decimals]);

  return (
    <div className="increment-control">
      <label className="form-label">{label}</label>
      <div className="increment-control-row">
        <button 
          className="btn btn-secondary btn-sm" 
          onClick={() => adjust(-step)}
          title={`-${step}`}
        >
          ◀◀
        </button>
        <button 
          className="btn btn-secondary btn-sm" 
          onClick={() => adjust(-fineStep)}
          title={`-${fineStep}`}
        >
          ◀
        </button>
        <input
          type="number"
          className="form-input increment-input"
          value={value}
          onChange={e => {
            const v = parseFloat(e.target.value);
            if (!isNaN(v)) onChange(v);
          }}
          step={fineStep}
          min={min}
          max={max}
        />
        <button 
          className="btn btn-secondary btn-sm" 
          onClick={() => adjust(fineStep)}
          title={`+${fineStep}`}
        >
          ▶
        </button>
        <button 
          className="btn btn-secondary btn-sm" 
          onClick={() => adjust(step)}
          title={`+${step}`}
        >
          ▶▶
        </button>
      </div>
    </div>
  );
};

// Label Size: slider (25-300%, stretches for larger values) + number box + reset
interface LabelSizeControlProps {
  value: number;
  onChange: (value: number) => void;
}

const LabelSizeControl: React.FC<LabelSizeControlProps> = ({ value, onChange }) => {
  const percent = Math.round(value * 100);
  const minPercent = LABEL_SCALE_MIN * 100;
  const sliderMax = Math.max(LABEL_SCALE_SLIDER_MAX * 100, percent);
  const defaultPercent = LABEL_SCALE_DEFAULT * 100;

  // Text being typed in the number box; null when not editing
  const [draft, setDraft] = useState<string | null>(null);

  const setPercent = (p: number) => onChange(clampLabelScale(p / 100));

  // Out-of-range values clamp; empty or invalid input reverts
  const commitDraft = () => {
    if (draft === null) return;
    const parsed = parseInt(draft, 10);
    if (!isNaN(parsed)) setPercent(parsed);
    setDraft(null);
  };

  return (
    <div className="form-group">
      <label className="form-label" htmlFor="label-size-slider">Tamanho do Rótulo</label>
      <div className="label-size-row">
        <input
          id="label-size-slider"
          type="range"
          className="form-range"
          min={minPercent}
          max={sliderMax}
          step={5}
          value={percent}
          onChange={e => setPercent(Number(e.target.value))}
        />
        <input
          type="number"
          className="form-input label-size-input"
          aria-label="Tamanho do rótulo em porcentagem"
          min={minPercent}
          max={LABEL_SCALE_MAX * 100}
          step={5}
          value={draft ?? percent}
          onChange={e => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={e => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') setDraft(null);
          }}
        />
        <span className="label-size-unit">%</span>
        <button
          className="btn btn-secondary btn-sm"
          onClick={() => onChange(LABEL_SCALE_DEFAULT)}
          disabled={percent === defaultPercent}
        >
          ↺ {defaultPercent}%
        </button>
      </div>
    </div>
  );
};

// Terrain Types Section
interface TerrainTypesSectionProps {
  customTerrainTypes: TerrainType[];
  onUpdate: (types: TerrainType[]) => void;
}

const TerrainTypesSection: React.FC<TerrainTypesSectionProps> = ({
  customTerrainTypes,
  onUpdate,
}) => {
  const { confirm } = useDialogs();
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  // Shown under the name field (e.g. duplicate name)
  const [nameError, setNameError] = useState<string | null>(null);
  const [newTerrain, setNewTerrain] = useState<TerrainType>({
    id: '',
    name: '',
    color: '#808080',
    symbol: '',
  });

  const handleAddTerrain = useCallback(() => {
    if (!newTerrain.name.trim()) return;
    
    // Generate id from name
    const id = newTerrain.name.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
    
    // Check for duplicate id
    const allIds = [...DEFAULT_TERRAIN_TYPES, ...customTerrainTypes].map(t => t.id);
    if (allIds.includes(id)) {
      setNameError('Já existe um tipo de terreno com este nome.');
      return;
    }
    
    const terrain: TerrainType = {
      id,
      name: newTerrain.name.trim(),
      color: newTerrain.color,
      symbol: newTerrain.symbol?.trim() || undefined,
    };
    
    onUpdate([...customTerrainTypes, terrain]);
    setNewTerrain({ id: '', name: '', color: '#808080', symbol: '' });
    setIsAdding(false);
  }, [newTerrain, customTerrainTypes, onUpdate]);

  const handleUpdateTerrain = useCallback((id: string, updates: Partial<TerrainType>) => {
    onUpdate(customTerrainTypes.map(t => 
      t.id === id ? { ...t, ...updates } : t
    ));
  }, [customTerrainTypes, onUpdate]);

  const handleDeleteTerrain = useCallback(async (id: string) => {
    const ok = await confirm({
      title: 'Excluir tipo de terreno',
      message: 'Excluir este tipo de terreno? Os hexágonos que o usam passarão a aparecer como "desconhecido".',
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (ok) {
      onUpdate(customTerrainTypes.filter(t => t.id !== id));
    }
  }, [confirm, customTerrainTypes, onUpdate]);

  return (
    <Accordion title={`Tipos de Terreno (${DEFAULT_TERRAIN_TYPES.length} + ${customTerrainTypes.length} personalizados)`} defaultOpen={false}>
      {/* Default terrain types (read-only) */}
      <div className="mb-3">
        <div className="text-sm mb-2" style={{ fontWeight: 500 }}>Tipos Padrão</div>
        <div className="terrain-type-list">
          {DEFAULT_TERRAIN_TYPES.map(terrain => (
            <div key={terrain.id} className="terrain-type-item readonly">
              <span 
                className="terrain-color-swatch"
                style={{ backgroundColor: terrain.color }}
              />
              <span className="terrain-name">{terrain.name}</span>
              {terrain.symbol && (
                <span className="terrain-symbol">{terrain.symbol}</span>
              )}
            </div>
          ))}
        </div>
      </div>
      
      {/* Custom terrain types */}
      <div className="mb-3">
        <div className="text-sm mb-2" style={{ fontWeight: 500 }}>Tipos Personalizados</div>
        {customTerrainTypes.length === 0 && !isAdding ? (
          <p className="text-muted text-sm">Nenhum tipo de terreno personalizado ainda.</p>
        ) : (
          <div className="terrain-type-list">
            {customTerrainTypes.map(terrain => (
              <div key={terrain.id} className="terrain-type-item editable">
                {editingId === terrain.id ? (
                  <>
                    <input
                      type="color"
                      className="terrain-color-input"
                      value={terrain.color}
                      onChange={e => handleUpdateTerrain(terrain.id, { color: e.target.value })}
                    />
                    <input
                      type="text"
                      className="form-input terrain-name-input"
                      value={terrain.name}
                      onChange={e => handleUpdateTerrain(terrain.id, { name: e.target.value })}
                      placeholder="Nome"
                    />
                    <input
                      type="text"
                      className="form-input terrain-symbol-input"
                      value={terrain.symbol || ''}
                      onChange={e => handleUpdateTerrain(terrain.id, { symbol: e.target.value || undefined })}
                      placeholder="Símbolo"
                      maxLength={2}
                    />
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => setEditingId(null)}
                      title="Concluir edição"
                    >
                      ✓
                    </button>
                  </>
                ) : (
                  <>
                    <span 
                      className="terrain-color-swatch"
                      style={{ backgroundColor: terrain.color }}
                    />
                    <span className="terrain-name">{terrain.name}</span>
                    {terrain.symbol && (
                      <span className="terrain-symbol">{terrain.symbol}</span>
                    )}
                    <div className="terrain-actions">
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => setEditingId(terrain.id)}
                        title="Editar"
                      >
                        ✎
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleDeleteTerrain(terrain.id)}
                        title="Excluir"
                      >
                        ×
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      
      {/* Add new terrain type */}
      {isAdding ? (
        <div className="terrain-add-form">
          <div className="terrain-add-row">
            <input
              type="color"
              className="terrain-color-input"
              value={newTerrain.color}
              onChange={e => setNewTerrain(prev => ({ ...prev, color: e.target.value }))}
            />
            <input
              type="text"
              className="form-input terrain-name-input"
              value={newTerrain.name}
              onChange={e => {
                setNewTerrain(prev => ({ ...prev, name: e.target.value }));
                setNameError(null);
              }}
              placeholder="Nome do terreno"
              aria-invalid={!!nameError}
              aria-describedby={nameError ? 'terrain-name-error' : undefined}
              autoFocus
              onKeyDown={e => {
                if (e.key === 'Enter') handleAddTerrain();
                if (e.key === 'Escape') {
                  setIsAdding(false);
                  setNameError(null);
                  setNewTerrain({ id: '', name: '', color: '#808080', symbol: '' });
                }
              }}
            />
            <input
              type="text"
              className="form-input terrain-symbol-input"
              value={newTerrain.symbol || ''}
              onChange={e => setNewTerrain(prev => ({ ...prev, symbol: e.target.value }))}
              placeholder="Sym"
              maxLength={2}
            />
          </div>
          {nameError && (
            <div className="form-error" id="terrain-name-error" role="alert">{nameError}</div>
          )}
          <div className="flex gap-2 mt-2">
            <button
              className="btn btn-primary btn-sm flex-1"
              onClick={handleAddTerrain}
              disabled={!newTerrain.name.trim()}
            >
              Adicionar
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setIsAdding(false);
                setNameError(null);
                setNewTerrain({ id: '', name: '', color: '#808080', symbol: '' });
              }}
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button
          className="btn btn-secondary"
          onClick={() => setIsAdding(true)}
          style={{ width: '100%' }}
        >
          + Adicionar Tipo de Terreno
        </button>
      )}
    </Accordion>
  );
};

const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  gridConfig,
  imageOverlay,
  onSettingsChange,
  onGridConfigChange,
  onImageOverlayChange,
  onClose,
}) => {
  // Get current spacing (either custom or calculated)
  const currentSpacing = getHexSpacing(gridConfig);
  const effectiveColSpacing = gridConfig.colSpacing ?? currentSpacing.horizSpacing;
  const effectiveRowSpacing = gridConfig.rowSpacing ?? currentSpacing.vertSpacing;
  
  // Calculate actual hex dimensions for display
  const hexDimensions = useMemo(() => {
    const { width, height } = getHexDimensions(gridConfig);
    return { width: Math.round(width * 10) / 10, height: Math.round(height * 10) / 10 };
  }, [gridConfig]);

  return (
    <div>
      {/* Header */}
      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Configurações</span>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>×</button>
        </div>
      </div>
      
      {/* Grid Alignment Accordion */}
      <Accordion title="Alinhamento da Grade" defaultOpen={false}>
        <p className="text-muted text-sm mb-3">
          Ajuste fino da posição e do espaçamento da grade hexagonal
        </p>
        
        {/* Origin Position */}
        <div className="mb-3">
          <div className="text-sm mb-2" style={{ fontWeight: 500 }}>Posição</div>
          <IncrementControl
            label="Origem X"
            value={gridConfig.originX}
            onChange={v => onGridConfigChange({ originX: v })}
            step={10}
            fineStep={1}
            decimals={0}
          />
          <IncrementControl
            label="Origem Y"
            value={gridConfig.originY}
            onChange={v => onGridConfigChange({ originY: v })}
            step={10}
            fineStep={1}
            decimals={0}
          />
        </div>
        
        {/* Hex Size */}
        <div className="mb-3">
          <div className="text-sm mb-2" style={{ fontWeight: 500 }}>Tamanho</div>
          <IncrementControl
            label="Raio do Hex (centro ao vértice)"
            value={gridConfig.hexSize}
            onChange={v => onGridConfigChange({ hexSize: v })}
            step={5}
            fineStep={1}
            min={10}
            max={200}
            decimals={0}
          />
          <div className="text-muted text-sm mt-1 mb-2" style={{ marginLeft: 4 }}>
            Tamanho resultante: {hexDimensions.width}px de largura x {hexDimensions.height}px de altura
          </div>
          
          {/* Quick size helpers */}
          <div className="form-row" style={{ alignItems: 'flex-end' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Definir pela {gridConfig.orientation === 'flat-top' ? 'altura' : 'largura'} (px)</label>
              <input
                type="number"
                className="form-input"
                placeholder={gridConfig.orientation === 'flat-top' ? 'e.g. 152' : 'e.g. 100'}
                style={{ width: 100 }}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    const target = e.target as HTMLInputElement;
                    const px = parseFloat(target.value);
                    if (!isNaN(px) && px > 0) {
                      const newSize = Math.round(px / Math.sqrt(3));
                      onGridConfigChange({ hexSize: newSize });
                      target.value = '';
                    }
                  }
                }}
              />
            </div>
            <span className="text-muted text-sm" style={{ marginBottom: 8 }}>Pressione Enter</span>
          </div>
        </div>
        
        {/* Spacing */}
        <div className="mb-3">
          <div className="text-sm mb-2" style={{ fontWeight: 500 }}>Espaçamento (px entre centros dos hexágonos)</div>
          <IncrementControl
            label="Espaçamento de Colunas (horizontal)"
            value={effectiveColSpacing}
            onChange={v => onGridConfigChange({ colSpacing: v })}
            step={5}
            fineStep={0.5}
            min={1}
            decimals={1}
          />
          <IncrementControl
            label="Espaçamento de Linhas (vertical)"
            value={effectiveRowSpacing}
            onChange={v => onGridConfigChange({ rowSpacing: v })}
            step={5}
            fineStep={0.5}
            min={1}
            decimals={1}
          />
          <div className="text-muted text-sm mt-1" style={{ marginLeft: 4 }}>
            Valores automáticos: {Math.round(currentSpacing.horizSpacing * 10) / 10}px x {Math.round(currentSpacing.vertSpacing * 10) / 10}px
          </div>
          <button
            className="btn btn-secondary btn-sm mt-2"
            onClick={() => onGridConfigChange({ 
              colSpacing: undefined, 
              rowSpacing: undefined 
            })}
          >
            Restaurar Automático
          </button>
        </div>
        
        {/* Orientation & Offset */}
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Orientação</label>
            <select
              className="form-select"
              value={gridConfig.orientation}
              onChange={e => onGridConfigChange({ 
                orientation: e.target.value as 'pointy-top' | 'flat-top' 
              })}
            >
              <option value="pointy-top">Ponta no Topo</option>
              <option value="flat-top">Topo Plano</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">
              {gridConfig.orientation === 'pointy-top' ? 'Deslocamento de Linha' : 'Deslocamento de Coluna'}
            </label>
            <select
              className="form-select"
              value={gridConfig.orientation === 'pointy-top' ? gridConfig.rowOffset : gridConfig.colOffset}
              onChange={e => {
                const value = e.target.value as 'odd' | 'even';
                if (gridConfig.orientation === 'pointy-top') {
                  onGridConfigChange({ rowOffset: value });
                } else {
                  onGridConfigChange({ colOffset: value });
                }
              }}
            >
              <option value="odd">Ímpar (1, 3, 5...)</option>
              <option value="even">Par (2, 4, 6...)</option>
            </select>
          </div>
        </div>
      </Accordion>
      
      {/* Display Settings Accordion */}
      <Accordion title="Exibição" defaultOpen={false}>
        {/* Background (only for overlay maps) */}
        {imageOverlay && onImageOverlayChange && (
          <>
            <div className="panel-row mb-2">
              <span className="panel-row-label">Mostrar Fundo</span>
              <button
                className={`btn btn-sm ${imageOverlay.visible ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => onImageOverlayChange({ visible: !imageOverlay.visible })}
              >
                {imageOverlay.visible ? 'Ativado' : 'Desativado'}
              </button>
            </div>

            {imageOverlay.visible && (
              <div className="form-group">
                <label className="form-label">
                  Opacidade do Fundo: {Math.round((imageOverlay.opacity ?? 1) * 100)}%
                </label>
                <input
                  type="range"
                  className="form-range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={imageOverlay.opacity ?? 1}
                  onChange={e => onImageOverlayChange({ opacity: parseFloat(e.target.value) })}
                />
              </div>
            )}
          </>
        )}

        {/* Grid */}
        <div className="panel-row mb-2">
          <span className="panel-row-label">Mostrar Grade</span>
          <button
            className={`btn btn-sm ${settings?.showGrid ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onSettingsChange({ showGrid: !settings?.showGrid })}
          >
            {settings?.showGrid ? 'Ativado' : 'Desativado'}
          </button>
        </div>

        {settings?.showGrid && (
          <div className="form-group">
            <label className="form-label">
              Opacidade da Grade: {Math.round((settings?.gridOpacity ?? 0.3) * 100)}%
            </label>
            <input
              type="range"
              className="form-range"
              min="0"
              max="1"
              step="0.05"
              value={settings?.gridOpacity ?? 0.3}
              onChange={e => onSettingsChange({ gridOpacity: parseFloat(e.target.value) })}
            />
          </div>
        )}

        {/* Terrain & Labels */}
        <div className="panel-row mb-2">
          <span className="panel-row-label">Mostrar Cores de Terreno</span>
          <button
            className={`btn btn-sm ${settings?.showTerrainColors ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onSettingsChange({ showTerrainColors: !settings?.showTerrainColors })}
          >
            {settings?.showTerrainColors ? 'Ativado' : 'Desativado'}
          </button>
        </div>

        {settings?.showTerrainColors && (
          <div className="form-group">
            <label className="form-label">
              Opacidade do Preenchimento dos Hexágonos: {Math.round((settings?.hexFillOpacity ?? 0.5) * 100)}%
            </label>
            <input
              type="range"
              className="form-range"
              min="0"
              max="1"
              step="0.05"
              value={settings?.hexFillOpacity ?? 0.5}
              onChange={e => onSettingsChange({ hexFillOpacity: parseFloat(e.target.value) })}
            />
          </div>
        )}

        <div className="panel-row mb-2">
          <span className="panel-row-label">Mostrar Coordenadas</span>
          <button
            className={`btn btn-sm ${settings?.showCoordinates ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onSettingsChange({ showCoordinates: !settings?.showCoordinates })}
          >
            {settings?.showCoordinates ? 'Ativado' : 'Desativado'}
          </button>
        </div>

        <LabelSizeControl
          value={settings?.labelScale ?? LABEL_SCALE_DEFAULT}
          onChange={labelScale => onSettingsChange({ labelScale })}
        />

        <div className="panel-row mb-2">
          <span className="panel-row-label">Marcadores de Recursos</span>
          <button
            className={`btn btn-sm ${settings?.showDataIndicators ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onSettingsChange({ showDataIndicators: !settings?.showDataIndicators })}
          >
            {settings?.showDataIndicators ? 'Ativado' : 'Desativado'}
          </button>
        </div>

        <div className="panel-row mb-2">
          <span className="panel-row-label">Indicadores de Ligação</span>
          <button
            className={`btn btn-sm ${settings?.showLinkIndicators ?? true ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onSettingsChange({ showLinkIndicators: !(settings?.showLinkIndicators ?? true) })}
          >
            {(settings?.showLinkIndicators ?? true) ? 'Ativado' : 'Desativado'}
          </button>
        </div>

        <div className="panel-row mb-2">
          <span className="panel-row-label">Marcadores</span>
          <button
            className={`btn btn-sm ${(settings?.showMarkers ?? true) ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onSettingsChange({ showMarkers: !(settings?.showMarkers ?? true) })}
          >
            {(settings?.showMarkers ?? true) ? 'Ativado' : 'Desativado'}
          </button>
        </div>

        <div className="panel-row mb-2">
          <span className="panel-row-label">Trilhas</span>
          <button
            className={`btn btn-sm ${(settings?.showTrails ?? true) ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onSettingsChange({ showTrails: !(settings?.showTrails ?? true) })}
          >
            {(settings?.showTrails ?? true) ? 'Ativado' : 'Desativado'}
          </button>
        </div>

        <div className="panel-row mb-2">
          <span className="panel-row-label">Territórios de Facções</span>
          <button
            className={`btn btn-sm ${settings?.showFactionTerritories ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onSettingsChange({ showFactionTerritories: !settings?.showFactionTerritories })}
          >
            {settings?.showFactionTerritories ? 'Ativado' : 'Desativado'}
          </button>
        </div>

        <div className="panel-row mb-2">
          <span className="panel-row-label">Indicadores de Explorados</span>
          <button
            className={`btn btn-sm ${(settings?.showExploredIndicators ?? true) ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onSettingsChange({ showExploredIndicators: !(settings?.showExploredIndicators ?? true) })}
          >
            {(settings?.showExploredIndicators ?? true) ? 'Ativado' : 'Desativado'}
          </button>
        </div>

        <div className="panel-row mb-2">
          <span className="panel-row-label">Névoa de Guerra</span>
          <button
            className={`btn btn-sm ${settings?.showExploredStatus ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onSettingsChange({ showExploredStatus: !settings?.showExploredStatus })}
          >
            {settings?.showExploredStatus ? 'Ativado' : 'Desativado'}
          </button>
        </div>
      </Accordion>
      
      {/* Terrain Types Accordion */}
      <TerrainTypesSection 
        customTerrainTypes={settings?.customTerrainTypes || []}
        onUpdate={(types) => onSettingsChange({ customTerrainTypes: types })}
      />
    </div>
  );
};

export default SettingsPanel;
