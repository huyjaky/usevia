import {FC, useEffect, useState} from 'react';
import styled from 'styled-components';
import {useTranslation} from 'react-i18next';
import {Pane} from './pane';

const DEFAULT_TYPING_PORT = '8081';

const Frame = styled.iframe`
  flex: 1;
  width: 100%;
  border: 0;
  background: var(--bg_outside-accent);
`;

// The typing app runs on its own origin (TYPING_PORT); nginx reports that port
const useTypingUrl = () => {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch('/typing-config.json')
      .then((res) => (res.ok ? res.json() : {}))
      .catch(() => ({}))
      .then((config: {port?: string}) => {
        if (cancelled) return;
        const port = /^\d+$/.test(config.port ?? '')
          ? config.port
          : DEFAULT_TYPING_PORT;
        setUrl(`${location.protocol}//${location.hostname}:${port}/`);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return url;
};

export const TypingTab: FC = () => {
  const {t} = useTranslation();
  const url = useTypingUrl();
  return (
    <Pane>
      {url && (
        <Frame
          src={url}
          title={t('Typing Test')}
          allow="clipboard-write; fullscreen"
        />
      )}
    </Pane>
  );
};
