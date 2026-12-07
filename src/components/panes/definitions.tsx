import {FC, useState, DragEvent} from 'react';
import styled from 'styled-components';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faList, faStar, faXmark} from '@fortawesome/free-solid-svg-icons';
import type {DefinitionVersion} from '@the-via/reader';
import {useDispatch} from 'react-redux';
import {useTranslation} from 'react-i18next';
import {useLocation} from 'wouter';
import {Pane} from './pane';
import {
  ControlRow,
  Label,
  Detail,
  IndentedControlRow,
  Grid,
  SpanOverflowCell,
  MenuCell,
  Row,
  IconContainer,
} from './grid';
import {ErrorMessage} from '../styled';
import {AccentUploadButton} from '../inputs/accent-upload-button';
import {IconButtonUnfilledContainer} from '../inputs/icon-button';
import {MenuTooltip} from '../inputs/tooltip';
import {MenuContainer} from './configure-panes/custom/menu-generator';
import {useAppSelector} from 'src/store/hooks';
import {
  getCustomDefinitions,
  getDefaultDefinitionId,
  setDefaultDefinitionId,
  unloadCustomDefinition,
} from 'src/store/definitionsSlice';
import {
  updateSelectedDefinitionIndex,
  updateSelectedOptionKeys,
} from 'src/store/designSlice';
import {
  getDesignDefinitionVersion,
  updateDesignDefinitionVersion,
} from 'src/store/settingsSlice';
import {resolveDefinitionName} from 'src/utils/definition-name';
import {formatNumberAsHex} from 'src/utils/format';
import {importDefinitions} from './design';

const Container = styled.div`
  display: flex;
  align-items: center;
  flex-direction: column;
  padding: 0 12px;
`;

const NameButton = styled.button`
  all: unset;
  cursor: pointer;
  color: var(--color_label);
  font-size: 18px;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  &:hover,
  &:focus-visible {
    color: var(--color_accent);
    text-decoration: underline;
  }
`;

const DefaultTag = styled.span`
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color_accent);
  border: 1px solid var(--color_accent);
  border-radius: 4px;
  padding: 3px 6px;
  margin-left: 10px;
  line-height: 1;
  height: fit-content;
`;

const Hint = styled.p`
  color: var(--color_label);
  font-size: 16px;
  opacity: 0.8;
  width: 100%;
  max-width: 960px;
`;

const preventDefault = (evt: DragEvent) => {
  evt.preventDefault();
  evt.stopPropagation();
};

export const DefinitionsTab: FC = () => {
  const {t} = useTranslation();
  const dispatch = useDispatch();
  const [, setLocation] = useLocation();
  const customDefinitions = useAppSelector(getCustomDefinitions);
  const defaultId = useAppSelector(getDefaultDefinitionId);
  const designVersion = useAppSelector(getDesignDefinitionVersion);
  const [errors, setErrors] = useState<string[]>([]);

  const entries = Object.entries(customDefinitions).map(([id, map]) => {
    const version: DefinitionVersion = map[designVersion]
      ? designVersion
      : map.v3
        ? 'v3'
        : 'v2';
    return {id: Number(id), version, definition: map[version]!};
  });

  const openInDesign = (id: number, version: DefinitionVersion) => {
    // Design indexes into the custom definitions that have the chosen version
    const index = Object.values(customDefinitions)
      .filter((map) => map[version])
      .findIndex((map) => map[version]!.vendorProductId === id);
    if (version !== designVersion) {
      dispatch(updateDesignDefinitionVersion(version));
    }
    dispatch(updateSelectedOptionKeys([]));
    dispatch(updateSelectedDefinitionIndex(Math.max(index, 0)));
    setLocation('/design');
  };

  const toggleDefault = (id: number) => {
    dispatch(setDefaultDefinitionId(defaultId === id ? null : id));
    // shortcut: reload so device matching is rebuilt from only the new default; replace with a supportedIds reset if reload feels heavy
    window.location.reload();
  };

  const onDrop = (evt: DragEvent<HTMLElement>) => {
    evt.preventDefault();
    const files = Array.from(evt.dataTransfer?.files ?? []).filter(
      (file) => file.type === 'application/json' || file.name.endsWith('.json'),
    );
    if (files.length) {
      importDefinitions(files, designVersion, dispatch, setErrors);
    }
  };

  return (
    <Pane onDragOver={preventDefault} onDrop={onDrop}>
      <Grid style={{overflow: 'hidden'}}>
        <MenuCell style={{pointerEvents: 'all'}}>
          <MenuContainer>
            <Row $selected={true}>
              <IconContainer>
                <FontAwesomeIcon icon={faList} />
                <MenuTooltip>{t('Definitions')}</MenuTooltip>
              </IconContainer>
            </Row>
          </MenuContainer>
        </MenuCell>
        <SpanOverflowCell>
          <Container>
            <ControlRow>
              <Label>{t('Add Definition JSON')}</Label>
              <Detail>
                <AccentUploadButton
                  multiple
                  onLoad={(files) =>
                    importDefinitions(
                      Array.from(files),
                      designVersion,
                      dispatch,
                      setErrors,
                    )
                  }
                >
                  {t('Load')}
                </AccentUploadButton>
              </Detail>
            </ControlRow>
            <Hint>
              {t(
                'Drop JSON files anywhere on this page. Click a definition to open it in Design. Only the starred (default) definition is loaded for your keyboard.',
              )}
            </Hint>
            {errors.map((error) => (
              <IndentedControlRow key={error}>
                <ErrorMessage style={{margin: 0}}>{error}</ErrorMessage>
              </IndentedControlRow>
            ))}
            <ControlRow>
              <Label>{t('Saved Definitions')}</Label>
              <Detail>
                {entries.length} {t('Definitions')}
              </Detail>
            </ControlRow>
            {entries.map(({id, version, definition}) => {
              const isDefault = id === defaultId;
              const starLabel = isDefault
                ? t('Unset default')
                : t('Set as default');
              return (
                <IndentedControlRow key={id}>
                  <NameButton
                    onClick={() => openInDesign(id, version)}
                    title={t('Open in Design')}
                  >
                    {resolveDefinitionName(definition.name)}
                  </NameButton>
                  <Detail>
                    {isDefault && <DefaultTag>{t('Default')}</DefaultTag>}
                    <span style={{marginLeft: 10}}>
                      {formatNumberAsHex(id, 8)} · {version}
                    </span>
                    <IconButtonUnfilledContainer
                      onClick={() => toggleDefault(id)}
                      aria-label={starLabel}
                      aria-pressed={isDefault}
                      title={starLabel}
                      style={{marginLeft: 10, borderRadius: 4}}
                    >
                      <FontAwesomeIcon
                        icon={faStar}
                        size={'lg'}
                        style={{opacity: isDefault ? 1 : 0.3}}
                      />
                    </IconButtonUnfilledContainer>
                    <IconButtonUnfilledContainer
                      onClick={() =>
                        dispatch(unloadCustomDefinition({id, version}))
                      }
                      aria-label={t('Delete')}
                      title={t('Delete')}
                      style={{marginLeft: 10, borderRadius: 4}}
                    >
                      <FontAwesomeIcon icon={faXmark} size={'lg'} />
                    </IconButtonUnfilledContainer>
                  </Detail>
                </IndentedControlRow>
              );
            })}
          </Container>
        </SpanOverflowCell>
      </Grid>
    </Pane>
  );
};
