import React, { useState, useCallback, useEffect } from 'react';
import type { CampaignSettings } from '@/lib/types';

export type ImageFormat = 'png' | 'jpeg' | 'webp';

export interface ImageExportOptions {
  filename: string;
  format: ImageFormat;
  quality: number;
  includeBackground: boolean;
  backgroundOpacity: number;
  showGrid: boolean;
  gridOpacity: number;
  hexFillOpacity: number;
  showTerrainColors: boolean;
  showCoordinates: boolean;
  showFeatureMarkers: boolean;
  showLinkIndicators: boolean;
  showFactionTerritories: boolean;
  showFogOfWar: boolean;
  showMarkers: boolean;
  showTrails: boolean;
  showExploredIndicators: boolean;
  scale: number;
}

interface ExportImageDialogProps {
  isOpen: boolean;
  mapName: string;
  hasBackgroundImage: boolean;
  backgroundImageVisible?: boolean;
  backgroundImageOpacity?: number;
  mapSettings?: CampaignSettings;
  onClose: () => void;
  onExport: (options: ImageExportOptions) => void;
}

const DEFAULT_OPTIONS: ImageExportOptions = {
  filename: '',
  format: 'png',
  quality: 85,
  includeBackground: true,
  backgroundOpacity: 100,
  showGrid: true,
  gridOpacity: 30,
  hexFillOpacity: 50,
  showTerrainColors: true,
  showCoordinates: true,
  showFeatureMarkers: true,
  showLinkIndicators: true,
  showFactionTerritories: true,
  showFogOfWar: false,
  showMarkers: true,
  showTrails: true,
  showExploredIndicators: true,
  scale: 1,
};

const ExportImageDialog: React.FC<ExportImageDialogProps> = ({
  isOpen,
  mapName,
  hasBackgroundImage,
  backgroundImageVisible,
  backgroundImageOpacity,
  mapSettings,
  onClose,
  onExport,
}) => {
  const [options, setOptions] = useState<ImageExportOptions>({
    ...DEFAULT_OPTIONS,
    filename: mapName,
  });

  // Reset filename when map name changes or dialog opens. Explored
  // Indicators starts from the map's setting each time.
  const mapShowsExploredIndicators = mapSettings?.showExploredIndicators ?? true;
  useEffect(() => {
    if (isOpen) {
      setOptions(prev => ({
        ...prev,
        filename: mapName,
        showExploredIndicators: mapShowsExploredIndicators,
      }));
    }
  }, [isOpen, mapName, mapShowsExploredIndicators]);

  const handleChange = useCallback(<K extends keyof ImageExportOptions>(
    key: K,
    value: ImageExportOptions[K]
  ) => {
    setOptions(prev => ({ ...prev, [key]: value }));
  }, []);

  const handleUseMapSettings = useCallback(() => {
    if (!mapSettings) return;
    setOptions(prev => ({
      ...prev,
      includeBackground: backgroundImageVisible ?? true,
      backgroundOpacity: Math.round((backgroundImageOpacity ?? 1) * 100),
      showGrid: mapSettings.showGrid,
      gridOpacity: Math.round((mapSettings.gridOpacity ?? 0.3) * 100),
      hexFillOpacity: Math.round(mapSettings.hexFillOpacity * 100),
      showTerrainColors: mapSettings.showTerrainColors,
      showCoordinates: mapSettings.showCoordinates,
      showFeatureMarkers: mapSettings.showDataIndicators,
      showLinkIndicators: mapSettings.showLinkIndicators ?? true,
      showFactionTerritories: mapSettings.showFactionTerritories,
      showFogOfWar: mapSettings.showExploredStatus,
      showMarkers: mapSettings.showMarkers ?? true,
      showTrails: mapSettings.showTrails ?? true,
      showExploredIndicators: mapSettings.showExploredIndicators ?? true,
    }));
  }, [mapSettings, backgroundImageVisible, backgroundImageOpacity]);

  const handleExport = useCallback(() => {
    onExport(options);
  }, [options, onExport]);

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Exportar como Imagem</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div className="modal-content">
          {/* Quick settings */}
          {mapSettings && (
            <div className="form-group">
              <button
                className="btn btn-secondary btn-sm"
                onClick={handleUseMapSettings}
              >
                Usar Configurações de Exibição do Mapa
              </button>
              <p className="text-muted text-sm mt-1">
                Copia as configurações de visibilidade atuais do mapa
              </p>
            </div>
          )}

          {/* Filename */}
          <div className="form-group">
            <label className="form-label">Nome do Arquivo</label>
            <div className="flex gap-2 items-center">
              <input
                type="text"
                className="form-input"
                value={options.filename}
                onChange={e => handleChange('filename', e.target.value)}
                placeholder="map_export"
              />
              <span className="text-muted">.{options.format === 'jpeg' ? 'jpg' : options.format}</span>
            </div>
          </div>

          {/* Format & Quality */}
          <div className="form-group">
            <label className="form-label">Formato</label>
            <div className="flex gap-2 mb-2">
              {(['jpeg', 'png', 'webp'] as const).map(fmt => (
                <button
                  key={fmt}
                  className={`btn btn-sm ${options.format === fmt ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => handleChange('format', fmt)}
                >
                  {fmt.toUpperCase()}
                </button>
              ))}
            </div>
            {options.format !== 'png' && (
              <div className="panel-row">
                <span className="text-sm">Qualidade: {options.quality}%</span>
                <input
                  type="range"
                  className="form-range"
                  min="10"
                  max="100"
                  value={options.quality}
                  onChange={e => handleChange('quality', parseInt(e.target.value))}
                  style={{ width: '120px' }}
                />
              </div>
            )}
            <p className="text-muted text-sm mt-1">
              {options.format === 'png' && 'Sem perda, tamanho de arquivo maior'}
              {options.format === 'jpeg' && 'Arquivo menor, bom para fotos'}
              {options.format === 'webp' && 'Formato moderno, menor tamanho'}
            </p>
          </div>

          {/* Background Image Section */}
          {hasBackgroundImage && (
            <>
              <div className="form-group">
                <label className="form-label">Imagem de Fundo</label>
                <div className="panel-row mb-2">
                  <span className="text-sm">Incluir Imagem de Fundo</span>
                  <button
                    className={`btn btn-sm ${options.includeBackground ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => handleChange('includeBackground', !options.includeBackground)}
                  >
                    {options.includeBackground ? 'Sim' : 'Não'}
                  </button>
                </div>
                {options.includeBackground && (
                  <div className="panel-row">
                    <span className="text-sm">Opacidade: {options.backgroundOpacity}%</span>
                    <input
                      type="range"
                      className="form-range"
                      min="0"
                      max="100"
                      value={options.backgroundOpacity}
                      onChange={e => handleChange('backgroundOpacity', parseInt(e.target.value))}
                      style={{ width: '120px' }}
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {/* Hex Rendering Section */}
          <div className="form-group">
            <label className="form-label">Renderização dos Hexágonos</label>

            <div className="panel-row mb-2">
              <span className="text-sm">Mostrar Grade</span>
              <button
                className={`btn btn-sm ${options.showGrid ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleChange('showGrid', !options.showGrid)}
              >
                {options.showGrid ? 'Ativado' : 'Desativado'}
              </button>
            </div>

            {options.showGrid && (
              <div className="panel-row">
                <span className="text-sm">Opacidade da Grade: {options.gridOpacity}%</span>
                <input
                  type="range"
                  className="form-range"
                  min="0"
                  max="100"
                  value={options.gridOpacity}
                  onChange={e => handleChange('gridOpacity', parseInt(e.target.value))}
                  style={{ width: '120px' }}
                />
              </div>
            )}
          </div>

          {/* Labels & Markers Section */}
          <div className="form-group">
            <label className="form-label">Rótulos e Marcadores</label>

            <div className="panel-row mb-2">
              <span className="text-sm">Mostrar Cores de Terreno</span>
              <button
                className={`btn btn-sm ${options.showTerrainColors ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleChange('showTerrainColors', !options.showTerrainColors)}
              >
                {options.showTerrainColors ? 'Ativado' : 'Desativado'}
              </button>
            </div>

            {options.showTerrainColors && (
              <div className="panel-row mb-2">
                <span className="text-sm">Opacidade do Preenchimento: {options.hexFillOpacity}%</span>
                <input
                  type="range"
                  className="form-range"
                  min="0"
                  max="100"
                  value={options.hexFillOpacity}
                  onChange={e => handleChange('hexFillOpacity', parseInt(e.target.value))}
                  style={{ width: '120px' }}
                />
              </div>
            )}

            <div className="panel-row mb-2">
              <span className="text-sm">Mostrar Coordenadas</span>
              <button
                className={`btn btn-sm ${options.showCoordinates ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleChange('showCoordinates', !options.showCoordinates)}
              >
                {options.showCoordinates ? 'Ativado' : 'Desativado'}
              </button>
            </div>

            <div className="panel-row mb-2">
              <span className="text-sm">Marcadores de Recursos</span>
              <button
                className={`btn btn-sm ${options.showFeatureMarkers ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleChange('showFeatureMarkers', !options.showFeatureMarkers)}
              >
                {options.showFeatureMarkers ? 'Ativado' : 'Desativado'}
              </button>
            </div>

            <div className="panel-row mb-2">
              <span className="text-sm">Indicadores de Ligação</span>
              <button
                className={`btn btn-sm ${options.showLinkIndicators ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleChange('showLinkIndicators', !options.showLinkIndicators)}
              >
                {options.showLinkIndicators ? 'Ativado' : 'Desativado'}
              </button>
            </div>

            <div className="panel-row mb-2">
              <span className="text-sm">Marcadores</span>
              <button
                className={`btn btn-sm ${options.showMarkers ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleChange('showMarkers', !options.showMarkers)}
              >
                {options.showMarkers ? 'Ativado' : 'Desativado'}
              </button>
            </div>

            <div className="panel-row mb-2">
              <span className="text-sm">Trilhas</span>
              <button
                className={`btn btn-sm ${options.showTrails ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleChange('showTrails', !options.showTrails)}
              >
                {options.showTrails ? 'Ativado' : 'Desativado'}
              </button>
            </div>

            <div className="panel-row mb-2">
              <span className="text-sm">Territórios de Facções</span>
              <button
                className={`btn btn-sm ${options.showFactionTerritories ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleChange('showFactionTerritories', !options.showFactionTerritories)}
              >
                {options.showFactionTerritories ? 'Ativado' : 'Desativado'}
              </button>
            </div>

            <div className="panel-row mb-2">
              <span className="text-sm">Indicadores de Explorados</span>
              <button
                className={`btn btn-sm ${options.showExploredIndicators ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleChange('showExploredIndicators', !options.showExploredIndicators)}
              >
                {options.showExploredIndicators ? 'Ativado' : 'Desativado'}
              </button>
            </div>

            <div className="panel-row">
              <span className="text-sm">Névoa de Guerra</span>
              <button
                className={`btn btn-sm ${options.showFogOfWar ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleChange('showFogOfWar', !options.showFogOfWar)}
              >
                {options.showFogOfWar ? 'Ativado' : 'Desativado'}
              </button>
            </div>
          </div>

          {/* Resolution Section */}
          <div className="form-group">
            <label className="form-label">Resolução</label>
            <div className="flex gap-2 flex-wrap">
              {[0.25, 0.5, 1, 2, 3].map(scale => (
                <button
                  key={scale}
                  className={`btn btn-sm ${options.scale === scale ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => handleChange('scale', scale)}
                >
                  {scale}x
                </button>
              ))}
            </div>
            <p className="text-muted text-sm mt-1">
              Resolução maior = arquivo maior
            </p>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" onClick={handleExport}>
            Exportar {options.format.toUpperCase()}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ExportImageDialog;
