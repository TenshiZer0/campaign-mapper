import React, { useState, useCallback, useMemo } from 'react';
import type { HexCoord, TerrainType, GridConfig, CampaignMap, Faction } from '@/lib/types';
import { DEFAULT_TERRAIN_TYPES } from '@/lib/types';
import { axialToOffset } from '@/lib/hexUtils';

interface MultiSelectPanelProps {
  selectedCoords: HexCoord[];
  gridConfig: GridConfig;
  map: CampaignMap;
  customTerrainTypes: TerrainType[];
  factions: Faction[];
  onBulkSetTerrain: (terrainId: string) => void;
  onBulkAddTags: (tags: string[]) => void;
  onBulkSetStatus: (field: 'explored' | 'visible', value: boolean) => void;
  onBulkAddToFaction: (factionId: string) => void;
  onClearSelection: () => void;
}

const MultiSelectPanel: React.FC<MultiSelectPanelProps> = ({
  selectedCoords,
  gridConfig,
  map,
  customTerrainTypes,
  factions,
  onBulkSetTerrain,
  onBulkAddTags,
  onBulkSetStatus,
  onBulkAddToFaction,
  onClearSelection,
}) => {
  const [selectedTerrain, setSelectedTerrain] = useState('');
  const [selectedTag, setSelectedTag] = useState('');

  // Separate factions and regions
  const actualFactions = useMemo(() => factions.filter(f => f.type !== 'region'), [factions]);
  const regions = useMemo(() => factions.filter(f => f.type === 'region'), [factions]);

  const allTerrains = [...DEFAULT_TERRAIN_TYPES, ...customTerrainTypes];

  // Collect all unique tags used across all hexes in the map (for autocomplete)
  const allUsedTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const h of map.hexes) {
      if (h.campaignData?.tags) {
        for (const tag of h.campaignData.tags) {
          tagSet.add(tag);
        }
      }
    }
    return Array.from(tagSet).sort();
  }, [map.hexes]);
  
  const handleApplyTerrain = useCallback(() => {
    if (selectedTerrain) {
      onBulkSetTerrain(selectedTerrain);
      setSelectedTerrain('');
    }
  }, [selectedTerrain, onBulkSetTerrain]);
  
  const handleAddTag = useCallback(() => {
    const tag = selectedTag.trim();
    if (tag) {
      onBulkAddTags([tag]);
      setSelectedTag('');
    }
  }, [selectedTag, onBulkAddTags]);
  
  return (
    <div>
      {/* Header */}
      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Multisseleção</span>
          <button className="btn btn-ghost btn-sm" onClick={onClearSelection}>
            Limpar
          </button>
        </div>
        <div className="panel-content">
          <p className="text-sm mb-2">
            {selectedCoords.length} hex{selectedCoords.length !== 1 ? 'es' : ''} selecionado{selectedCoords.length !== 1 ? 's' : ''}
          </p>
          
          {/* Show selected coords (limited) */}
          <div className="tags-container">
            {selectedCoords.slice(0, 12).map(coord => {
              const { col, row } = axialToOffset(coord, gridConfig);
              const displayCoord = `${String(col).padStart(2, '0')}${String(row).padStart(2, '0')}`;
              return (
                <span key={`${coord.q},${coord.r}`} className="tag" style={{ fontFamily: 'monospace' }}>
                  {displayCoord}
                </span>
              );
            })}
            {selectedCoords.length > 12 && (
              <span className="tag text-muted">
                +{selectedCoords.length - 12} mais
              </span>
            )}
          </div>
        </div>
      </div>
      
      {/* Bulk Actions */}
      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Ações em Massa</span>
        </div>
        <div className="panel-content">
          {/* Set Terrain */}
          <div className="form-group">
            <label className="form-label">Definir Terreno</label>
            <div className="flex gap-2">
              <select
                className="form-select"
                value={selectedTerrain}
                onChange={e => setSelectedTerrain(e.target.value)}
              >
                <option value="">Selecione o terreno...</option>
                {allTerrains.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <button
                className="btn btn-secondary btn-sm"
                onClick={handleApplyTerrain}
                disabled={!selectedTerrain}
              >
                Aplicar
              </button>
            </div>
          </div>
          
          {/* Add Tag */}
          <div className="form-group">
            <label className="form-label">Adicionar Tag</label>
            <div className="flex gap-2">
              <input
                type="text"
                className="form-input flex-1"
                value={selectedTag}
                onChange={e => setSelectedTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && selectedTag.trim()) {
                    handleAddTag();
                  }
                }}
                placeholder="Digite uma tag..."
                list="bulk-tag-suggestions"
              />
              <datalist id="bulk-tag-suggestions">
                {allUsedTags.map(tag => (
                  <option key={tag} value={tag} />
                ))}
              </datalist>
              <button
                className="btn btn-secondary btn-sm"
                onClick={handleAddTag}
                disabled={!selectedTag.trim()}
              >
                Adicionar
              </button>
            </div>
          </div>
          
          <div className="form-group">
            <label className="form-label">Visível através da névoa</label>
            <div className="flex gap-2">
              <button
                className="btn btn-secondary btn-sm flex-1"
                onClick={() => onBulkSetStatus('visible', true)}
              >
                Marcar como Visível
              </button>
              <button
                className="btn btn-secondary btn-sm flex-1"
                onClick={() => onBulkSetStatus('visible', false)}
              >
                Limpar Visível
              </button>
            </div>
            <p className="text-sm text-muted">
              Visível mostra apenas os hexágonos selecionados. Explorados também revela seus vizinhos.
            </p>
          </div>

          {/* Explored Status */}
          <div className="form-group">
            <label className="form-label">Status de Explorados</label>
            <div className="flex gap-2">
              <button
                className="btn btn-secondary btn-sm flex-1"
                onClick={() => onBulkSetStatus('explored', true)}
              >
                Marcar como Explorados
              </button>
              <button
                className="btn btn-secondary btn-sm flex-1"
                onClick={() => onBulkSetStatus('explored', false)}
              >
                Marcar como Não Explorados
              </button>
            </div>
          </div>

          {/* Add to Faction */}
          {actualFactions.length > 0 && (
            <div className="form-group">
              <label className="form-label">Adicionar à Facção</label>
              <select
                className="form-select"
                value=""
                onChange={(e) => {
                  if (e.target.value) {
                    onBulkAddToFaction(e.target.value);
                  }
                }}
              >
                <option value="">Selecione a facção...</option>
                {actualFactions.map(f => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Add to Region */}
          {regions.length > 0 && (
            <div className="form-group">
              <label className="form-label">Adicionar à Região</label>
              <select
                className="form-select"
                value=""
                onChange={(e) => {
                  if (e.target.value) {
                    onBulkAddToFaction(e.target.value);
                  }
                }}
              >
                <option value="">Selecione a região...</option>
                {regions.map(r => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>
      
      {/* Terrain Palette */}
      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Terreno Rápido</span>
        </div>
        <div className="panel-content">
          <div className="terrain-palette">
            {allTerrains.slice(0, 12).map(terrain => (
              <button
                key={terrain.id}
                className={`terrain-swatch ${selectedTerrain === terrain.id ? 'selected' : ''}`}
                onClick={() => {
                  onBulkSetTerrain(terrain.id);
                }}
                title={terrain.name}
              >
                <div 
                  className="terrain-color" 
                  style={{ backgroundColor: terrain.color }}
                />
                <span className="terrain-name">{terrain.name}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MultiSelectPanel;
